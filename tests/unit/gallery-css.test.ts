import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

const CSS_PATH = resolve(__dirname, '../../src/frontend/styles/gallery.css');
const css = readFileSync(CSS_PATH, 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');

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

/** All declarations (property -> value) of rules whose selector list contains `selector` exactly. */
function declsFor(selector: string): Record<string, string> {
  const result: Record<string, string> = {};
  for (const r of rules(css)) {
    const selectors = r.selector.split(',').map((s) => s.trim());
    if (!selectors.includes(selector)) continue;
    for (const decl of r.body.split(';')) {
      const i = decl.indexOf(':');
      if (i < 0) continue;
      result[decl.slice(0, i).trim()] = decl.slice(i + 1).trim();
    }
  }
  return result;
}

/** Every declaration in the file that starts with `prop` (e.g. transition, transition-property). */
function allDecls(prop: RegExp): string[] {
  const values: string[] = [];
  for (const r of rules(css)) {
    for (const decl of r.body.split(';')) {
      const i = decl.indexOf(':');
      if (i < 0) continue;
      if (prop.test(decl.slice(0, i).trim())) values.push(decl.slice(i + 1).trim());
    }
  }
  return values;
}

describe('gallery.css', () => {
  describe('motion tokens', () => {
    it('gallery.layout.coverflow: :root declares the motion tokens with the ui.md values', () => {
      const root = declsFor(':root');
      expect(root['--dur-instant']).toBe('100ms');
      expect(root['--dur-fast']).toBe('150ms');
      expect(root['--dur-base']).toBe('200ms');
      expect(root['--dur-slow']).toBe('300ms');
      expect(root['--dur-gallery']).toBe('600ms');
      expect(root['--ease-in']).toBe('cubic-bezier(0.4, 0, 1, 1)');
      expect(root['--ease-in-out']).toBe('cubic-bezier(0.4, 0, 0.2, 1)');
      expect(root['--stagger']).toBe('40ms');
    });

    it('gallery.layout.coverflow: --ease-out is reused from main.css, not redefined', () => {
      expect(declsFor(':root')['--ease-out']).toBeUndefined();
    });

    it('gallery.layout.coverflow: transitions use only tokens (no literal durations or easings)', () => {
      const transitions = allDecls(/^transition(-duration|-timing-function)?$/);
      expect(transitions.length).toBeGreaterThan(0);
      for (const v of transitions) {
        expect(v).not.toMatch(/\d(ms|s)\b/);
        expect(v).not.toMatch(/cubic-bezier\(/);
      }
    });
  });

  describe('coverflow layout', () => {
    it('gallery.layout.coverflow: stage has perspective and section clips overflow', () => {
      expect(declsFor('.gallery__stage').perspective).toBeDefined();
      expect(declsFor('.gallery')['overflow-x']).toBe('clip');
    });

    it('gallery.layout.coverflow: slide transform is driven by --o, --a, --s and --z', () => {
      const item = declsFor('.gallery__item');
      expect(item.transform).toMatch(/var\(--o\)/);
      expect(item.transform).toMatch(/var\(--a\)/);
      expect(item.transform).toMatch(/var\(--s\)/);
      expect(item.transform).toMatch(/translate3d\(/);
      expect(item.transform).toMatch(/rotateY\(/);
      expect(item['z-index']).toBe('var(--z)');
    });

    it('gallery.layout.coverflow: slides outside the visible range are hidden by opacity', () => {
      expect(declsFor('.gallery__item[data-shown="false"]').opacity).toBe('0');
    });

    it('gallery.layout.coverflow: only transform and opacity (or colour on hover/press) are transitioned', () => {
      const allowed = new Set(['transform', 'opacity', 'none', 'color', 'background-color', 'border-color', 'scale', 'translate', 'rotate']);
      const layoutProps = ['width', 'height', 'top', 'left', 'right', 'bottom', 'margin', 'padding', 'inset', 'gap', 'flex', 'all', 'min-width', 'max-width', 'min-height', 'max-height', 'font-size', 'line-height', 'aspect-ratio'];
      const transitions = allDecls(/^transition(-property)?$/);
      expect(transitions.length).toBeGreaterThan(0);
      for (const v of transitions) {
        for (const item of v.split(',')) {
          const prop = item.trim().split(/\s+/)[0];
          expect(allowed.has(prop), `transition of "${prop}" is not allowed`).toBe(true);
          expect(layoutProps.includes(prop)).toBe(false);
        }
      }
    });
  });

  describe('no-JS strip', () => {
    it('gallery.layout.nojs: .no-js stage is a horizontal scroll-snap strip', () => {
      const strip = declsFor('.no-js .gallery__stage');
      expect(strip.display).toBe('flex');
      expect(strip['overflow-x']).toBe('auto');
      expect(strip['scroll-snap-type']).toMatch(/^x mandatory$/);
    });

    it('gallery.layout.nojs: slides keep their width in the strip and snap', () => {
      expect(declsFor('.no-js .gallery__item').flex).toMatch(/var\(--g-w\)/);
      expect(declsFor('.no-js .gallery__item').transform).toBe('none');
      expect(declsFor('.no-js .gallery__item').opacity).toBe('1');
      expect(declsFor('.no-js .gallery__item')['scroll-snap-align']).toBe('start');
    });

    it('gallery.layout.nojs: controls stay hidden without JavaScript', () => {
      expect(declsFor('.no-js .gallery__controls').display).toBe('none');
    });
  });

  describe('single photo and controls', () => {
    it('gallery.layout.single: .gallery__controls sets no display, so the hidden attribute keeps it hidden', () => {
      expect(declsFor('.gallery__controls').display).toBeUndefined();
    });
  });
});
