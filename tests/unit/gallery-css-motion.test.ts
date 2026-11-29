import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

const CSS_PATH = resolve(__dirname, '../../src/frontend/styles/gallery.css');
const raw = readFileSync(CSS_PATH, 'utf8');
const css = raw.replace(/\/\*[\s\S]*?\*\//g, '');

/** Flat rule list: { selector, body }. @media wrappers are flattened (their inner rules are kept). */
function rules(source: string): { selector: string; body: string }[] {
  const out: { selector: string; body: string }[] = [];
  const re = /([^{}]+)\{([^{}]*)\}/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(source)) !== null) {
    out.push({ selector: m[1].trim(), body: m[2] });
  }
  return out;
}

/** Parse "a: b; c: d" into a map (last declaration wins). */
function parseDecls(body: string): Record<string, string> {
  const result: Record<string, string> = {};
  for (const decl of body.split(';')) {
    const i = decl.indexOf(':');
    if (i < 0) continue;
    result[decl.slice(0, i).trim()] = decl.slice(i + 1).trim();
  }
  return result;
}

/** Declarations of every rule (outside any @media) whose selector list contains `selector` exactly. */
function declsFor(selector: string, source = css): Record<string, string> {
  const result: Record<string, string> = {};
  for (const r of rules(stripMedia(source))) {
    const selectors = r.selector.split(',').map((s) => s.trim());
    if (!selectors.includes(selector)) continue;
    Object.assign(result, parseDecls(r.body));
  }
  return result;
}

/** Removes every @media block (balanced braces) from the source. */
function stripMedia(source: string): string {
  return mediaBlocks(source, () => true).reduce((acc, b) => acc.replace(b.full, ''), source);
}

/** Every @media block whose query text satisfies `pick`. */
function mediaBlocks(source: string, pick: (query: string) => boolean): { query: string; body: string; full: string }[] {
  const out: { query: string; body: string; full: string }[] = [];
  const re = /@media\s*([^{]+)\{/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(source)) !== null) {
    const start = m.index;
    let depth = 1;
    let i = re.lastIndex;
    while (i < source.length && depth > 0) {
      if (source[i] === '{') depth++;
      else if (source[i] === '}') depth--;
      i++;
    }
    const query = m[1].trim();
    const body = source.slice(re.lastIndex, i - 1);
    if (pick(query)) out.push({ query, body, full: source.slice(start, i) });
    re.lastIndex = i;
  }
  return out;
}

const REDUCED = /prefers-reduced-motion:\s*reduce/;
const NARROW = /max-width:\s*760px/;

/** Declarations inside the reduced-motion block for `selector`; the block must exist. */
function reducedDecls(selector: string): Record<string, string> {
  const blocks = mediaBlocks(css, (q) => REDUCED.test(q));
  expect(blocks.length).toBe(1);
  return declsFor(selector, blocks[0].body);
}

function reducedBody(): string {
  const blocks = mediaBlocks(css, (q) => REDUCED.test(q));
  expect(blocks.length).toBe(1);
  return blocks[0].body;
}

function narrowDecls(selector: string): Record<string, string> {
  const blocks = mediaBlocks(css, (q) => NARROW.test(q));
  expect(blocks.length).toBeGreaterThan(0);
  return declsFor(selector, blocks.map((b) => b.body).join('\n'));
}

/** Every transition / transition-property declaration in the source (for the given scope). */
function transitionDecls(source: string): string[] {
  const values: string[] = [];
  for (const r of rules(source)) {
    for (const [prop, value] of Object.entries(parseDecls(r.body))) {
      if (/^transition(-property)?$/.test(prop)) values.push(value);
    }
  }
  return values;
}

/** Splits a transition shorthand list "a 1s x, b 2s y" into its entries. */
function entries(value: string): string[] {
  return value.split(/,(?![^(]*\))/).map((s) => s.trim());
}

describe('gallery.css motion and controls', () => {
  describe('gallery.a11y.targets', () => {
    it('gallery.a11y.targets: .gallery__btn is at least 44x44 px', () => {
      const d = declsFor('.gallery__btn');
      expect(d.width).toBe('44px');
      expect(d.height).toBe('44px');
    });

    it('gallery.a11y.targets: lightbox buttons are at least 44x44 px', () => {
      const d = declsFor('.gallery__lb-btn');
      expect(parseInt(d.width, 10)).toBeGreaterThanOrEqual(44);
      expect(parseInt(d.height, 10)).toBeGreaterThanOrEqual(44);
      expect(declsFor('.gallery__lb-close').width).toBe('44px');
      expect(declsFor('.gallery__lb-close').height).toBe('44px');
    });

    it('gallery.a11y.targets: .gallery__btn shows a 3px outline on :focus-visible', () => {
      expect(declsFor('.gallery__btn:focus-visible').outline).toMatch(/^3px solid /);
    });

    it('gallery.a11y.targets: lightbox buttons show a 3px outline on :focus-visible', () => {
      expect(declsFor('.gallery__lb-btn:focus-visible').outline).toMatch(/^3px solid /);
    });
  });

  describe('gallery.nav.narrow-buttons', () => {
    it('gallery.nav.narrow-buttons: below 761px the arrows are clipped, not display:none', () => {
      const d = narrowDecls('.gallery__btn');
      expect(d['clip-path']).toBe('inset(50%)');
      expect(d.width).toBe('1px');
      expect(d.height).toBe('1px');
      for (const r of mediaBlocks(css, (q) => NARROW.test(q))) {
        expect(r.body).not.toMatch(/display\s*:\s*none/);
        expect(r.body).not.toMatch(/visibility\s*:\s*hidden/);
      }
      expect(declsFor('.gallery__btn').display).not.toBe('none');
    });

    it('gallery.nav.narrow-buttons: on focus the arrow is revealed at 48px (>= 44px) and unclipped', () => {
      const d = narrowDecls('.gallery__btn:focus-visible');
      expect(d.width).toBe('48px');
      expect(d.height).toBe('48px');
      expect(d['clip-path']).toBe('none');
    });
  });

  describe('gallery.reduced', () => {
    it('gallery.reduced: a single prefers-reduced-motion block exists', () => {
      expect(mediaBlocks(css, (q) => REDUCED.test(q)).length).toBe(1);
    });

    it('gallery.reduced: no 3D transform on slides and the veil is hidden', () => {
      expect(reducedDecls('.gallery__stage > .gallery__item').transform).toBe('none');
      expect(reducedDecls('.gallery__print::after').display).toBe('none');
    });

    it('gallery.reduced: slides cross-fade by opacity only at most --dur-fast', () => {
      const t = reducedDecls('.gallery__stage > .gallery__item').transition;
      expect(t).toBeDefined();
      const list = entries(t);
      expect(list.length).toBe(1);
      expect(list[0]).toMatch(/^opacity var\(--dur-fast\) /);
      expect(t).not.toMatch(/transform|\d(ms|s)\b/);
    });

    it('gallery.reduced: every transition in the file has a reduced-motion override (items, caption, buttons)', () => {
      const body = reducedBody();
      expect(reducedDecls('.gallery__item figcaption').transition).toMatch(/^opacity var\(--dur-fast\)/);
      expect(reducedDecls('.gallery__btn').transition).toBe('none');
      expect(body).toMatch(/\.gallery__item\[data-wrap\]/);
      expect(body).toMatch(/\.gallery__stage/);
    });

    it('gallery.reduced: no transition in the reduced block is longer than --dur-fast or moves transform', () => {
      for (const v of transitionDecls(reducedBody())) {
        for (const item of entries(v)) {
          expect(item).not.toMatch(/transform/);
          expect(item).not.toMatch(/var\(--dur-(base|slow|gallery)\)/);
          expect(item).not.toMatch(/\d(ms|s)\b/);
        }
      }
    });

    it('gallery.reduced: the stage fades in without translate', () => {
      expect(reducedDecls('.gallery__stage').transform).toBe('none');
      expect(reducedDecls('.gallery__stage').transition).toMatch(/^opacity var\(--dur-fast\)/);
    });
  });

  describe('ui.gallery.motion.m1 entrance', () => {
    it('ui.gallery.motion.m1: stage transitions opacity and transform for --dur-slow with --ease-out', () => {
      const t = declsFor('.gallery__stage').transition;
      expect(t).toMatch(/opacity var\(--dur-slow\) var\(--ease-out\)/);
      expect(t).toMatch(/transform var\(--dur-slow\) var\(--ease-out\)/);
    });
  });

  describe('ui.gallery.motion.m2 photo change', () => {
    it('ui.gallery.motion.m2: each slide transitions only transform and opacity for --dur-gallery with --ease-in-out', () => {
      expect(declsFor('.gallery__item').transition.replace(/\s+/g, ' ')).toBe(
        'transform var(--dur-gallery) var(--ease-in-out), opacity var(--dur-gallery) var(--ease-in-out)',
      );
    });

    it('ui.gallery.motion.m2.3: a wrapping slide (data-wrap) transitions only opacity for --dur-base', () => {
      expect(declsFor('.gallery__item[data-wrap]').transition).toBe('opacity var(--dur-base) var(--ease-in-out)');
    });

    it('ui.gallery.motion.m2.1: the veil fades with the move (--dur-gallery, --ease-in-out)', () => {
      expect(declsFor('.gallery__print::after').transition).toBe('opacity var(--dur-gallery) var(--ease-in-out)');
    });

    it('ui.gallery.motion.m2.2: the caption fades for --dur-slow with --ease-in-out', () => {
      expect(declsFor('.gallery__item figcaption').transition).toBe('opacity var(--dur-slow) var(--ease-in-out)');
    });
  });

  describe('ui.gallery.motion.m3 drag', () => {
    it('ui.gallery.motion.m3: slide transform follows the drag variable --drag', () => {
      expect(declsFor('.gallery__item').transform).toMatch(/var\(--drag, 0px\)/);
    });
  });

  describe('ui.gallery.motion.m4 press and hover', () => {
    it('ui.gallery.motion.m4: press scales the button to .94 for --dur-instant', () => {
      expect(declsFor('.gallery__btn:active').transform).toBe('scale(0.94)');
      expect(declsFor('.gallery__btn').transition).toMatch(/transform var\(--dur-instant\)/);
    });

    it('ui.gallery.motion.m4: hover changes colours only', () => {
      const d = declsFor('.gallery__btn:hover');
      expect(Object.keys(d).sort()).toEqual(['background-color', 'border-color']);
    });

    it('ui.gallery.motion.m4: reduced motion removes the press scale and the colour transition', () => {
      expect(reducedDecls('.gallery__btn:active').transform).toBe('none');
      expect(reducedDecls('.gallery__lb-btn:active').transform).toBe('none');
      expect(reducedDecls('.gallery__lb-btn').transition).toBe('none');
    });
  });

  describe('ui.gallery.motion.m5-m6 lightbox open and close', () => {
    it('ui.gallery.motion.m5-m6: open and close timings, eases and scales come from tokens', () => {
      const d = declsFor('.gallery__lightbox');
      expect(d['--lb-in-dur']).toBe('var(--dur-slow)');
      expect(d['--lb-in-ease']).toBe('var(--ease-out)');
      expect(d['--lb-in-scale']).toBe('0.94');
      expect(d['--lb-out-dur']).toBe('var(--dur-base)');
      expect(d['--lb-out-ease']).toBe('var(--ease-in)');
      expect(d['--lb-out-scale']).toBe('0.97');
    });

    it('ui.gallery.motion.m5-m6: the backdrop is the navy veil rgba(9, 19, 38, .92)', () => {
      expect(declsFor('.gallery__lightbox::backdrop').background).toMatch(/rgba\(9,\s*19,\s*38,\s*0\.92\)/);
    });

    it('ui.gallery.motion.m5-m6: reduced motion uses --dur-fast and no scale', () => {
      const d = reducedDecls('.gallery__lightbox');
      expect(d['--lb-in-dur']).toBe('var(--dur-fast)');
      expect(d['--lb-out-dur']).toBe('var(--dur-fast)');
      expect(d['--lb-in-scale']).toBe('1');
      expect(d['--lb-out-scale']).toBe('1');
    });
  });

  describe('ui.gallery.motion.m7 lightbox photo change', () => {
    it('ui.gallery.motion.m7: step moves 16px in the direction of travel for --dur-base with --ease-out', () => {
      const d = declsFor('.gallery__lightbox');
      expect(d['--lb-step-dist']).toBe('16px');
      expect(d['--lb-step-dur']).toBe('var(--dur-base)');
      expect(d['--lb-step-ease']).toBe('var(--ease-out)');
    });

    it('ui.gallery.motion.m7: reduced motion is opacity only (no translate) at --dur-fast', () => {
      const d = reducedDecls('.gallery__lightbox');
      expect(d['--lb-step-dist']).toBe('0px');
      expect(d['--lb-step-dur']).toBe('var(--dur-fast)');
    });
  });

  describe('scroll lock', () => {
    it('ui.gallery.motion.m5-m6: html.gallery-lock hides page overflow while the lightbox is open (W2 scroll lock)', () => {
      expect(declsFor('html.gallery-lock').overflow).toBe('hidden');
    });
  });
});
