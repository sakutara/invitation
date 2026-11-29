// @vitest-environment jsdom
import { describe, it, expect, afterEach, vi } from 'vitest';
import { gallerySlideshow } from '../../src/frontend/templates/gallery.partials';
import { initGallery } from '../../src/frontend/scripts/gallery';
import type { PhotoRecord } from '../../src/shared/types';

const photo = (id: string, caption: string): PhotoRecord => ({
  id,
  caption,
  placement: 'gallery',
  sortOrder: 0,
  focalPoint: null,
  variants: (['sm', 'md', 'lg', 'fhd'] as const).flatMap((tier) =>
    (['webp', 'jpg'] as const).map((format) => {
      const width = { sm: 640, md: 1024, lg: 1440, fhd: 1920 }[tier];
      const height = Math.round(width / 1.5);
      return { tier, format, width, height, src: `assets/images/${id}/${id}-${tier}.${format}` };
    }),
  ),
});

const make = (n: number) =>
  Array.from({ length: n }, (_, i) => photo(`p${i + 1}`, i === 2 ? 'Lễ ăn hỏi' : ''));

interface FakeWin {
  win: Window;
  setWide: (matches: boolean) => void;
  listeners: Set<() => void>;
}

/** Stub of window.matchMedia for the '(min-width: 761px)' query. */
function fakeWin(matches: boolean): FakeWin {
  const listeners = new Set<() => void>();
  const mql = {
    matches,
    addEventListener: (_type: string, f: () => void) => listeners.add(f),
    removeEventListener: (_type: string, f: () => void) => listeners.delete(f),
  };
  const win = {
    matchMedia: (q: string) => {
      if (q !== '(min-width: 761px)') throw new Error(`unexpected query ${q}`);
      return mql;
    },
  } as unknown as Window;
  return {
    win,
    listeners,
    setWide(m: boolean) {
      mql.matches = m;
      listeners.forEach((f) => f());
    },
  };
}

function mount(n: number, wide = false): { fw: FakeWin; cleanup: (() => void) | undefined } {
  document.body.innerHTML = gallerySlideshow(make(n));
  const fw = fakeWin(wide);
  const cleanup = initGallery(document, fw.win);
  return { fw, cleanup };
}

const slides = () => Array.from(document.querySelectorAll<HTMLElement>('.gallery__item'));
const links = () => Array.from(document.querySelectorAll<HTMLElement>('.gallery__open'));
const current = () => slides().findIndex((s) => s.getAttribute('aria-hidden') === null);
const btn = (sel: string) => document.querySelector<HTMLButtonElement>(sel)!;
const press = (el: Element, key: string) =>
  el.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true }));

let cleanupFn: (() => void) | undefined;
afterEach(() => {
  cleanupFn?.();
  cleanupFn = undefined;
  document.body.innerHTML = '';
});

describe('gallery.layout.single: one photo', () => {
  it('gallery.layout.single: controls stay hidden with one photo', () => {
    const { cleanup } = mount(1);
    cleanupFn = cleanup;
    expect(document.querySelector('.gallery__controls')!.hasAttribute('hidden')).toBe(true);
  });

  it('gallery.layout.single: controls are shown when count > 1', () => {
    const { cleanup } = mount(7);
    cleanupFn = cleanup;
    expect(document.querySelector('.gallery__controls')!.hasAttribute('hidden')).toBe(false);
  });
});

describe('gallery.nav.buttons: prev/next wrap', () => {
  it('gallery.nav.buttons: next from the last photo goes to the first, prev goes back', () => {
    const { cleanup } = mount(7);
    cleanupFn = cleanup;
    btn('[data-gallery-prev]').click(); // 1 -> 7 (wrap backwards)
    expect(current()).toBe(6);
    btn('[data-gallery-next]').click(); // 7 -> 1
    expect(current()).toBe(0);
    btn('[data-gallery-next]').click();
    expect(current()).toBe(1);
  });

  it('gallery.nav.buttons: buttons are named in Vietnamese and in the DOM', () => {
    const { cleanup } = mount(7);
    cleanupFn = cleanup;
    expect(btn('[data-gallery-prev]').getAttribute('aria-label')).toBe('Ảnh trước');
    expect(btn('[data-gallery-next]').getAttribute('aria-label')).toBe('Ảnh tiếp theo');
  });

  it('gallery.nav.narrow-buttons: buttons stay in the DOM and focusable (not hidden or disabled)', () => {
    const { cleanup } = mount(7);
    cleanupFn = cleanup;
    for (const b of [btn('[data-gallery-prev]'), btn('[data-gallery-next]')]) {
      expect(b.disabled).toBe(false);
      expect(b.hasAttribute('hidden')).toBe(false);
      b.focus();
      expect(document.activeElement).toBe(b);
    }
  });
});

describe('gallery.nav.keys: arrow, Home and End keys', () => {
  it('gallery.nav.keys: ArrowRight, End, Home move and focus follows', () => {
    const { cleanup } = mount(7);
    cleanupFn = cleanup;
    links()[0].focus();
    press(links()[0], 'ArrowRight');
    expect(current()).toBe(1);
    expect(document.activeElement).toBe(links()[1]);
    press(links()[1], 'End');
    expect(current()).toBe(6);
    expect(document.activeElement).toBe(links()[6]);
    press(links()[6], 'Home');
    expect(current()).toBe(0);
    expect(document.activeElement).toBe(links()[0]);
  });

  it('gallery.nav.keys: ArrowLeft moves back and wraps', () => {
    const { cleanup } = mount(7);
    cleanupFn = cleanup;
    links()[0].focus();
    press(links()[0], 'ArrowLeft');
    expect(current()).toBe(6);
    expect(document.activeElement).toBe(links()[6]);
  });

  it('gallery.nav.keys: button clicks do not move focus to the link', () => {
    const { cleanup } = mount(7);
    cleanupFn = cleanup;
    btn('[data-gallery-next]').focus();
    btn('[data-gallery-next]').click();
    expect(current()).toBe(1);
    expect(document.activeElement).toBe(btn('[data-gallery-next]'));
  });

  it('gallery.nav.keys: keys inside the lightbox do not move the carousel', () => {
    const { cleanup } = mount(7);
    cleanupFn = cleanup;
    const inLb = document.querySelector<HTMLElement>('.gallery__lb-close')!;
    press(inLb, 'ArrowRight');
    expect(current()).toBe(0);
  });
});

describe('gallery.a11y.roving: one tab stop for the photos', () => {
  it('gallery.a11y.roving: only the current link has tabindex 0 and non-current slides are aria-hidden', () => {
    const { cleanup } = mount(7);
    cleanupFn = cleanup;
    const tabs = links().map((l) => l.getAttribute('tabindex'));
    expect(tabs).toEqual(['0', '-1', '-1', '-1', '-1', '-1', '-1']);
    expect(slides()[0].hasAttribute('aria-hidden')).toBe(false);
    for (const s of slides().slice(1)) expect(s.getAttribute('aria-hidden')).toBe('true');
  });

  it('gallery.a11y.roving: roving moves with the current photo', () => {
    const { cleanup } = mount(7);
    cleanupFn = cleanup;
    btn('[data-gallery-next]').click();
    btn('[data-gallery-next]').click();
    expect(links().map((l) => l.getAttribute('tabindex'))).toEqual(['-1', '-1', '0', '-1', '-1', '-1', '-1']);
    expect(slides()[2].hasAttribute('aria-hidden')).toBe(false);
    expect(slides()[0].getAttribute('aria-hidden')).toBe('true');
  });
});

describe('gallery.a11y.live: current photo is announced', () => {
  it('gallery.a11y.live: moving to photo 3 of 7 announces the caption politely', () => {
    const { cleanup } = mount(7);
    cleanupFn = cleanup;
    const status = document.querySelector<HTMLElement>('.gallery__status')!;
    expect(status.textContent).toBe('');
    btn('[data-gallery-next]').click();
    btn('[data-gallery-next]').click();
    expect(status.textContent).toBe('Ảnh 3 / 7: Lễ ăn hỏi');
    expect(status.getAttribute('aria-live')).toBe('polite');
  });

  it('gallery.a11y.live: a photo without caption announces the counter only', () => {
    const { cleanup } = mount(7);
    cleanupFn = cleanup;
    btn('[data-gallery-next]').click();
    expect(document.querySelector('.gallery__status')!.textContent).toBe('Ảnh 2 / 7');
  });
});

describe('gallery.layout.render: slide vars and data attributes', () => {
  it('gallery.layout.render: writes --o/--a/--z/data-shown for each slide at init (visible 1)', () => {
    const { cleanup } = mount(7, false);
    cleanupFn = cleanup;
    const s = slides();
    expect(s[0].style.getPropertyValue('--o')).toBe('0');
    expect(s[0].style.getPropertyValue('--z')).toBe('10');
    expect(s[1].style.getPropertyValue('--o')).toBe('1');
    expect(s[1].style.getPropertyValue('--a')).toBe('1');
    expect(s[1].style.getPropertyValue('--z')).toBe('9');
    expect(s[0].style.getPropertyValue('--s')).toBe('0');
    expect(s[1].style.getPropertyValue('--s')).toBe('1');
    expect(s[6].style.getPropertyValue('--s')).toBe('-1');
    expect(s[6].style.getPropertyValue('--o')).toBe('-1');
    expect(s[1].dataset.shown).toBe('true');
    expect(s[2].dataset.shown).toBe('false');
  });

  it('gallery.layout.coverflow: visible is 2 when the wide query matches', () => {
    const { cleanup } = mount(7, true);
    cleanupFn = cleanup;
    expect(slides()[2].dataset.shown).toBe('true');
    expect(slides()[3].dataset.shown).toBe('false');
  });

  it('gallery.layout.coverflow: a matchMedia change updates data-shown', () => {
    const { fw, cleanup } = mount(7, true);
    cleanupFn = cleanup;
    expect(slides()[2].dataset.shown).toBe('true');
    fw.setWide(false);
    expect(slides()[2].dataset.shown).toBe('false');
    expect(slides()[1].dataset.shown).toBe('true');
  });

  it('gallery.layout.render: data-wrap is set only for the change in which the offset wraps, then cleared', () => {
    const { cleanup } = mount(6, false);
    cleanupFn = cleanup;
    btn('[data-gallery-next]').click(); // slide 4 offset -2 -> 3 (wraps); slide 1 offset 1 -> 0
    expect(slides()[4].hasAttribute('data-wrap')).toBe(true);
    expect(slides()[1].hasAttribute('data-wrap')).toBe(false);
    btn('[data-gallery-next]').click(); // slide 4 offset 3 -> 2, no wrap
    expect(slides()[4].hasAttribute('data-wrap')).toBe(false);
  });

  it('gallery.layout.render: vars and attributes are written only on change', () => {
    const { cleanup } = mount(7, false);
    cleanupFn = cleanup;
    const spies = [...slides(), ...links()].flatMap((el) => [
      vi.spyOn(el, 'setAttribute'),
      vi.spyOn(el.style, 'setProperty'),
      vi.spyOn(el, 'removeAttribute'),
    ]);
    press(links()[0], 'Home'); // already at 0: no change
    expect(spies.flatMap((s) => s.mock.calls)).toHaveLength(0);
  });
});

describe('gallery.layout.render: lifecycle', () => {
  it('gallery.layout.render: returns undefined when there is no gallery root', () => {
    document.body.innerHTML = '<p>no gallery here</p>';
    expect(initGallery(document, fakeWin(false).win)).toBeUndefined();
  });

  it('gallery.layout.render: cleanup removes the listeners and the matchMedia listener', () => {
    const { fw, cleanup } = mount(7, true);
    expect(typeof cleanup).toBe('function');
    expect(fw.listeners.size).toBe(1);
    cleanup!();
    expect(fw.listeners.size).toBe(0);
    btn('[data-gallery-next]').click();
    expect(current()).toBe(0);
  });
});
