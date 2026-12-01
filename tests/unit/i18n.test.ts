import { describe, it, expect } from 'vitest';
import { mkdtempSync, readFileSync, readdirSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { JSDOM } from 'jsdom';
import { currentLang, normalizeLang, tr, withLang, TARGET_LANGS } from '../../src/shared/i18n/index';
import { UI } from '../../src/shared/i18n/ui';
import { localizeData, missingStrings, type TranslationMemory } from '../../src/shared/i18n/content';
import { parseReply, translateContent } from '../../src/backend/translator';
import { renderIndexPage } from '../../src/frontend/templates/index.template';
import { renderWishPage } from '../../src/frontend/templates/wish.template';
import { renderRsvpPage } from '../../src/frontend/templates/rsvp.template';
import { renderInvitePage } from '../../src/frontend/templates/invite.template';
import { formatViDateTime } from '../../src/shared/date-format';
import { lunarLine } from '../../src/shared/lunar-calendar';
import { renderCardSvg, wrapText } from '../../src/shared/card-svg-template';
import { DEFAULT_CONFIG } from '../../src/shared/default-config';
import { RELATIONSHIP_GROUPS, SEATING_ZONES, type WeddingData } from '../../src/shared/types';

const data: WeddingData = { config: DEFAULT_CONFIG, photos: [], seatingZones: SEATING_ZONES, guests: [] };
const memory: TranslationMemory = { [DEFAULT_CONFIG.story]: { en: 'Our English story' } };

function files(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? files(join(dir, e.name)) : [join(dir, e.name)]));
}

/** Opens a built page and runs its inline language scripts. */
function open(html: string, url: string, stored?: string) {
  return new JSDOM(html, {
    url,
    runScripts: 'dangerously',
    beforeParse: (w) => { if (stored) w.localStorage.setItem('wedding-lang', stored); },
  });
}

describe('UI dictionary', () => {
  it('has an English text for every literal tr() string', () => {
    const missing = new Set<string>();
    for (const f of files('src').filter((f) => f.endsWith('.ts'))) {
      for (const m of readFileSync(f, 'utf8').matchAll(/\btr\('((?:[^'\\]|\\.)*)'/g)) if (m[1] !== '<Vietnamese>' && !UI[m[1]]) missing.add(m[1]);
    }
    for (const g of Object.values(RELATIONSHIP_GROUPS)) if (!UI[g.displayVi]) missing.add(g.displayVi);
    expect([...missing]).toEqual([]);
  });

  it('keeps the placeholders of the source string', () => {
    // month names / numbers replace each other between languages
    const norm = (s: string) => (s.match(/\{\w+\}/g) ?? []).map((p) => p.replace(/month(Name|Number)/, 'month')).sort();
    for (const [vi, t] of Object.entries(UI)) {
      if (vi.includes('{salutation}')) continue;
      for (const lang of TARGET_LANGS) expect(norm(t[lang]), vi).toEqual(norm(vi));
    }
  });
});

describe('language selection', () => {
  it('normalizes codes and defaults to Vietnamese', () => {
    expect(normalizeLang('zh-CN')).toBeNull();
    expect(normalizeLang('EN')).toBe('en');
    expect(normalizeLang('fr')).toBeNull();
    expect(currentLang()).toBe('vi');
    expect(withLang('en', () => tr('Đóng'))).toBe('Close');
    expect(tr('Đóng')).toBe('Đóng');
  });

  const html = renderIndexPage(data, memory);
  const state = (dom: JSDOM) => {
    const d = dom.window.document;
    return { lang: d.documentElement.lang, story: d.querySelector('.story')!.textContent!.replace(/\u00a0/g, ' '), stored: dom.window.localStorage.getItem('wedding-lang'), pressed: d.querySelector('[data-set-lang][aria-pressed="true"]')!.getAttribute('data-set-lang') };
  };

  it('shows Vietnamese by default, even with an English browser', () => {
    const s = state(open(html, 'https://x.test/'));
    expect(s).toMatchObject({ lang: 'vi', stored: null, pressed: 'vi' });
    expect(s.story).toBe(DEFAULT_CONFIG.story);
  });

  it('?lang=en wins and is remembered', () => {
    const dom = open(html, 'https://x.test/?lang=en', 'vi');
    expect(state(dom)).toEqual({ lang: 'en', story: 'Our English story', stored: 'en', pressed: 'en' });
    expect(dom.window.document.title).toContain('Wedding announcement');
    expect(dom.window.document.body.hasAttribute('data-lang-pending')).toBe(false);
    expect(dom.window.document.querySelectorAll('#envelope')).toHaveLength(1);
  });

  it('uses the stored language; an unknown ?lang is ignored', () => {
    expect(state(open(html, 'https://x.test/?lang=fr', 'en'))).toMatchObject({ lang: 'en', story: 'Our English story', pressed: 'en' });
  });

  it('renders every page with a switcher in each language', () => {
    for (const page of [html, renderRsvpPage(data, memory), renderWishPage(data, memory), renderInvitePage(data, memory)]) {
      const dom = open(page, 'https://x.test/?lang=en');
      expect(dom.window.document.querySelectorAll('.lang-switch [data-set-lang]')).toHaveLength(2);
      expect(dom.window.document.documentElement.hasAttribute('data-lang-pending')).toBe(false);
    }
  });
});

describe('localized formatting', () => {
  const iso = '2027-01-17T16:30:00+07:00';
  it('formats dates and the lunar line per language', () => {
    expect(withLang('en', () => formatViDateTime(iso).weekday)).toBe('Sunday');
    expect(withLang('en', () => lunarLine(iso))).toBe('Lunar calendar: day 10 of month 12, year Bính Ngọ');
  });
  it('renders the English card wording and wraps long lines', () => {
    expect(wrapText('a b c d e f', 3)).toEqual(['a b', 'c d', 'e f']);
    const svg = withLang('en', () => renderCardSvg({ config: DEFAULT_CONFIG, zones: SEATING_ZONES, guest: null, inviteUrl: 'https://x.test/' }));
    expect(svg).toContain('Scan the QR code to open the invitation');
  });
});

describe('CMS content translation', () => {
  it('keeps names and falls back to Vietnamese', () => {
    const en = localizeData(data, 'en', memory);
    expect(en.config.story).toBe('Our English story');
    expect(en.config.groomName).toBe(DEFAULT_CONFIG.groomName);
    expect(en.config.headline).toBe(DEFAULT_CONFIG.headline);
  });

  it('translates only missing strings and never overwrites the file', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'wedding-i18n-'));
    const path = join(dir, 'content.json');
    const asked: string[][] = [];
    const fake = async (texts: string[]) => { asked.push(texts); return texts.map((t) => ({ en: `en:${t}` })); };
    const first = await translateContent(data, path, fake);
    expect(first.missing).toEqual([]);
    expect(asked[0]).not.toContain(DEFAULT_CONFIG.groomName);
    expect(await translateContent(data, path, fake)).toEqual({ added: 0, missing: [] });
    expect(asked).toHaveLength(1);
    expect(missingStrings(data, JSON.parse(readFileSync(path, 'utf8')), TARGET_LANGS)).toEqual([]);
    rmSync(dir, { recursive: true, force: true });
  });

  it('drops a translation that lost a placeholder', () => {
    expect(parseReply('```json\n[{"en":"Hi"}]\n```', ['Chào {khach}'])).toEqual([{}]);
  });
});
