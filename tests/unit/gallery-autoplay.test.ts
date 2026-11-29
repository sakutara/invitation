// @vitest-environment jsdom
import { describe, it, expect, afterEach, beforeEach, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { gallerySlideshow } from '../../src/frontend/templates/gallery.partials';
import { initGallery, AUTOPLAY_MS, RESUME_MS, ENTER_MS, type GalleryCleanup } from '../../src/frontend/scripts/gallery';
import type { PhotoRecord } from '../../src/shared/types';

const REDUCE = '(prefers-reduced-motion: reduce)';
const WIDE = '(min-width: 761px)';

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

type Listener = () => void;
interface MediaFake {
  matches: boolean;
  listeners: Set<Listener>;
}

/** Stand-in for IntersectionObserver: the test feeds the intersection ratio of the observed section. */
let observers: FakeIO[] = [];
class FakeIO {
  observed: Element[] = [];
  disconnected = false;
  constructor(
    readonly cb: (entries: IntersectionObserverEntry[]) => void,
    readonly opts: IntersectionObserverInit,
  ) {
    observers.push(this);
  }
  observe(el: Element): void {
    this.observed.push(el);
  }
  unobserve(): void {}
  disconnect(): void {
    this.disconnected = true;
  }
  takeRecords(): IntersectionObserverEntry[] {
    return [];
  }
  feed(ratio: number): void {
    this.cb(this.observed.map((target) => ({ target, intersectionRatio: ratio }) as IntersectionObserverEntry));
  }
}

function makeWin(opts: { io: boolean; reduced: boolean }) {
  const media = new Map<string, MediaFake>([
    [WIDE, { matches: false, listeners: new Set() }],
    [REDUCE, { matches: opts.reduced, listeners: new Set() }],
  ]);
  const get = (q: string): MediaFake => {
    const m = media.get(q);
    if (!m) throw new Error(`unexpected query ${q}`);
    return m;
  };
  const win = {
    matchMedia: (q: string) => {
      const m = get(q);
      return {
        get matches() {
          return m.matches;
        },
        addEventListener: (_t: string, f: Listener) => m.listeners.add(f),
        removeEventListener: (_t: string, f: Listener) => m.listeners.delete(f),
      };
    },
    ...(opts.io ? { IntersectionObserver: FakeIO as unknown as typeof IntersectionObserver } : {}),
  } as unknown as Window;
  return {
    win,
    setMedia(q: string, matches: boolean) {
      const m = get(q);
      m.matches = matches;
      m.listeners.forEach((f) => f());
    },
  };
}

let cleanupFn: GalleryCleanup | undefined;
function mount(n = 7, opts: { io?: boolean; reduced?: boolean } = {}) {
  document.body.innerHTML = gallerySlideshow(make(n));
  const env = makeWin({ io: opts.io ?? true, reduced: opts.reduced ?? false });
  cleanupFn = initGallery(document, env.win);
  return { env, cleanup: cleanupFn };
}

const section = () => document.querySelector<HTMLElement>('.gallery')!;
const status = () => document.querySelector<HTMLElement>('.gallery__status')!;
const btn = (sel: string) => document.querySelector<HTMLButtonElement>(sel)!;
const current = () =>
  Array.from(document.querySelectorAll<HTMLElement>('.gallery__item')).findIndex(
    (s) => s.getAttribute('aria-hidden') === null,
  );
const lastIO = () => observers[observers.length - 1];
const feed = (ratio: number) => lastIO().feed(ratio);

function pointer(type: 'pointerenter' | 'pointerleave', pointerType: string): void {
  const e = new Event(type);
  Object.defineProperty(e, 'pointerType', { value: pointerType });
  section().dispatchEvent(e);
}

function setVisibility(state: 'visible' | 'hidden'): void {
  Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => state });
  document.dispatchEvent(new Event('visibilitychange'));
}

beforeEach(() => {
  vi.useFakeTimers();
  observers = [];
});

afterEach(() => {
  cleanupFn?.();
  cleanupFn = undefined;
  vi.useRealTimers();
  Reflect.deleteProperty(document, 'visibilityState');
  document.body.innerHTML = '';
});

describe('gallery.autoplay.advance: advances every 4 s in view', () => {
  it('gallery.autoplay.advance: photo 2 becomes current after 4000 ms in view', () => {
    mount();
    feed(0.6);
    vi.advanceTimersByTime(AUTOPLAY_MS - 1);
    expect(current()).toBe(0);
    vi.advanceTimersByTime(1);
    expect(current()).toBe(1);
  });

  it('gallery.autoplay.advance: keeps advancing every 4000 ms while in view', () => {
    mount();
    feed(0.6);
    vi.advanceTimersByTime(3 * AUTOPLAY_MS);
    expect(current()).toBe(3);
  });

  it('gallery.autoplay.advance: nothing moves before the section has been seen', () => {
    mount();
    vi.advanceTimersByTime(3 * AUTOPLAY_MS);
    expect(current()).toBe(0);
  });

  it('gallery.autoplay.advance: a ratio of 0.34 does not count, 0.35 does', () => {
    mount();
    feed(0.34);
    vi.advanceTimersByTime(AUTOPLAY_MS);
    expect(current()).toBe(0);
    feed(0.35);
    vi.advanceTimersByTime(AUTOPLAY_MS);
    expect(current()).toBe(1);
  });
});

describe('gallery.autoplay.offscreen: never advances unseen', () => {
  it('gallery.autoplay.offscreen: falling below 35 % in view stops the advance', () => {
    mount();
    feed(0.6);
    vi.advanceTimersByTime(AUTOPLAY_MS);
    expect(current()).toBe(1);
    feed(0.2);
    vi.advanceTimersByTime(2 * AUTOPLAY_MS);
    expect(current()).toBe(1);
  });

  it('gallery.autoplay.offscreen: a hidden tab does not advance and resumes when visible', () => {
    mount();
    feed(0.6);
    setVisibility('hidden');
    vi.advanceTimersByTime(2 * AUTOPLAY_MS);
    expect(current()).toBe(0);
    setVisibility('visible');
    vi.advanceTimersByTime(AUTOPLAY_MS);
    expect(current()).toBe(1);
  });

  it('gallery.autoplay.offscreen: no IntersectionObserver means no autoplay', () => {
    mount(7, { io: false });
    vi.advanceTimersByTime(3 * AUTOPLAY_MS);
    expect(current()).toBe(0);
    expect(status().getAttribute('aria-live')).toBe('polite');
  });
});

describe('gallery.autoplay.pause-interaction: hover, focus and manual moves', () => {
  it('gallery.autoplay.pause-interaction: a mouse hover pauses and leaving resumes', () => {
    mount();
    feed(0.6);
    pointer('pointerenter', 'mouse');
    vi.advanceTimersByTime(2 * AUTOPLAY_MS);
    expect(current()).toBe(0);
    pointer('pointerleave', 'mouse');
    vi.advanceTimersByTime(AUTOPLAY_MS);
    expect(current()).toBe(1);
  });

  it('gallery.autoplay.pause-interaction: touch enter does not count as hover', () => {
    mount();
    feed(0.6);
    pointer('pointerenter', 'touch');
    vi.advanceTimersByTime(AUTOPLAY_MS);
    expect(current()).toBe(1);
  });

  it('gallery.autoplay.pause-interaction: focus inside pauses and leaving the carousel resumes', () => {
    mount();
    feed(0.6);
    btn('[data-gallery-next]').focus();
    section().dispatchEvent(new FocusEvent('focusin', { bubbles: true }));
    vi.advanceTimersByTime(2 * AUTOPLAY_MS);
    expect(current()).toBe(0);
    section().dispatchEvent(new FocusEvent('focusout', { bubbles: true, relatedTarget: null }));
    vi.advanceTimersByTime(AUTOPLAY_MS);
    expect(current()).toBe(1);
  });

  it('gallery.autoplay.pause-interaction: a manual move resumes autoplay only after 8000 ms idle', () => {
    mount();
    feed(0.6);
    vi.advanceTimersByTime(1000);
    btn('[data-gallery-next]').click(); // t = 1000 -> photo 2
    expect(current()).toBe(1);
    vi.advanceTimersByTime(RESUME_MS - 1);
    expect(current()).toBe(1);
    vi.advanceTimersByTime(1);
    expect(current()).toBe(2);
  });

  it('gallery.autoplay.pause-interaction: an open lightbox pauses and closing resumes', () => {
    const { cleanup } = mount();
    feed(0.6);
    cleanup!.setLightboxOpen(true);
    vi.advanceTimersByTime(2 * AUTOPLAY_MS);
    expect(current()).toBe(0);
    cleanup!.setLightboxOpen(false);
    vi.advanceTimersByTime(AUTOPLAY_MS);
    expect(current()).toBe(1);
  });
});

describe('gallery.autoplay.no-toggle: no Pause/Play control', () => {
  it('gallery.autoplay.no-toggle: only the previous and next buttons are rendered', () => {
    mount(7);
    const controls = Array.from(section().querySelectorAll('.gallery__controls button'));
    expect(controls.map((b) => b.getAttribute('aria-label'))).toEqual(['Ảnh trước', 'Ảnh tiếp theo']);
    expect(section().querySelector('[aria-pressed]')).toBeNull();
  });
});

describe('gallery.reduced: no autoplay under reduced motion', () => {
  it('gallery.reduced: reduced motion never autoplays', () => {
    mount(7, { reduced: true });
    feed(0.6);
    vi.advanceTimersByTime(3 * AUTOPLAY_MS);
    expect(current()).toBe(0);
    expect(status().getAttribute('aria-live')).toBe('polite');
  });

  it('gallery.reduced: turning reduced motion on stops autoplay and off resumes it', () => {
    const { env } = mount();
    feed(0.6);
    vi.advanceTimersByTime(AUTOPLAY_MS);
    expect(current()).toBe(1);
    env.setMedia(REDUCE, true);
    vi.advanceTimersByTime(2 * AUTOPLAY_MS);
    expect(current()).toBe(1);
    env.setMedia(REDUCE, false);
    vi.advanceTimersByTime(AUTOPLAY_MS);
    expect(current()).toBe(2);
  });
});

describe('gallery.a11y.live: autoplay silences the live region', () => {
  it('gallery.a11y.live: aria-live is off while autoplay runs and polite otherwise', () => {
    mount();
    expect(status().getAttribute('aria-live')).toBe('polite');
    feed(0.6);
    expect(status().getAttribute('aria-live')).toBe('off');
    pointer('pointerenter', 'mouse');
    expect(status().getAttribute('aria-live')).toBe('polite');
    pointer('pointerleave', 'mouse');
    expect(status().getAttribute('aria-live')).toBe('off');
    btn('[data-gallery-next]').click();
    expect(status().getAttribute('aria-live')).toBe('polite');
  });
});

describe('gallery.autoplay: entrance start state (ui.md M1)', () => {
  it('gallery.autoplay: data-js marks the section once initialised', () => {
    mount();
    expect(section().hasAttribute('data-js')).toBe(true);
  });

  it('gallery.autoplay: data-entered is set at 35 % in view and never removed', () => {
    mount();
    expect(section().hasAttribute('data-entered')).toBe(false);
    feed(0.2);
    expect(section().hasAttribute('data-entered')).toBe(false);
    feed(0.5);
    expect(section().hasAttribute('data-entered')).toBe(true);
    feed(0);
    expect(section().hasAttribute('data-entered')).toBe(true);
  });

  it('gallery.autoplay: data-entering (stagger window) is removed after ENTER_MS', () => {
    mount();
    feed(0.5);
    expect(section().hasAttribute('data-entering')).toBe(true);
    vi.advanceTimersByTime(ENTER_MS);
    expect(section().hasAttribute('data-entering')).toBe(false);
    expect(section().hasAttribute('data-entered')).toBe(true);
  });

  it('gallery.autoplay: without IntersectionObserver the section is entered at once', () => {
    mount(7, { io: false });
    expect(section().hasAttribute('data-entered')).toBe(true);
  });
});

describe('gallery.autoplay: cleanup', () => {
  it('gallery.autoplay: cleanup stops the timer and disconnects the observer', () => {
    const { cleanup } = mount();
    feed(0.6);
    cleanup!();
    vi.advanceTimersByTime(3 * AUTOPLAY_MS);
    expect(current()).toBe(0);
    expect(lastIO().disconnected).toBe(true);
  });
});

/* CSS hooks for the start state (gallery.css). */
const CSS_PATH = resolve(__dirname, '../../src/frontend/styles/gallery.css');
const css = readFileSync(CSS_PATH, 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');

/** Every flat rule of the file (media wrappers are flattened): selector list and body. */
function cssRules(source: string): { selectors: string[]; body: string }[] {
  const out: { selectors: string[]; body: string }[] = [];
  const re = /([^{}]+)\{([^{}]*)\}/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(source)) !== null) {
    out.push({ selectors: m[1].split(',').map((s) => s.trim()), body: m[2] });
  }
  return out;
}

/** Body of the @media block whose header is exactly `@media ${query}` (balanced braces). */
function mediaBody(query: string): string {
  const start = css.indexOf(`@media ${query}`);
  expect(start).toBeGreaterThanOrEqual(0);
  const open = css.indexOf('{', start);
  let depth = 0;
  for (let i = open; i < css.length; i++) {
    if (css[i] === '{') depth++;
    else if (css[i] === '}') {
      depth--;
      if (depth === 0) return css.slice(open + 1, i);
    }
  }
  throw new Error(`unclosed @media ${query}`);
}

describe('gallery.autoplay: css hooks for the entrance', () => {
  it('gallery.autoplay: opacity 0 start state is only scoped to JS-initialised, not-yet-entered sections', () => {
    // Slide-level data-shown="false" hiding is pre-existing; the stage-level start state must be scoped.
    const zeroed = cssRules(css).filter(
      (r) => /opacity:\s*0\s*;/.test(r.body) && r.selectors.every((s) => !s.includes('data-shown')),
    );
    expect(zeroed.length).toBeGreaterThan(0);
    for (const r of zeroed) {
      for (const s of r.selectors) expect(s).toMatch(/^\.gallery\[data-js\]:not\(\[data-entered\]\)/);
    }
  });

  it('gallery.autoplay: the 24px rise and the stacked start apply only when motion is allowed', () => {
    const block = mediaBody('(prefers-reduced-motion: no-preference)');
    expect(block).toMatch(/translateY\(24px\)/);
    expect(block).toMatch(/\.gallery\[data-js\]:not\(\[data-entered\]\) \.gallery__item\[data-shown="true"\]/);
    expect(mediaBody('(prefers-reduced-motion: reduce)')).not.toMatch(/data-js|translateY\(24px\)/);
  });

  it('gallery.autoplay: stagger delay is capped at 2 steps and only set while data-entering', () => {
    const delays = cssRules(css).filter((r) => /transition-delay/.test(r.body));
    expect(delays.length).toBe(1);
    expect(delays[0].selectors).toEqual(['.gallery[data-entering] .gallery__item']);
    expect(delays[0].body).toMatch(/transition-delay:\s*calc\(min\(var\(--a\),\s*2\)\s*\*\s*var\(--stagger\)\)/);
  });

  it('gallery.autoplay: the entering move uses --dur-slow and --ease-out', () => {
    const rule = cssRules(css).find((r) => r.selectors.includes('.gallery[data-entering] .gallery__item'));
    expect(rule).toBeDefined();
    expect(rule!.body).toMatch(/transform var\(--dur-slow\) var\(--ease-out\)/);
    expect(rule!.body).toMatch(/opacity var\(--dur-slow\) var\(--ease-out\)/);
  });

  it('gallery.autoplay: no-JS and reduced-motion paths never use the JS start state selectors', () => {
    for (const r of cssRules(css)) {
      if (r.selectors.some((s) => s.includes('data-js'))) {
        expect(r.selectors.some((s) => s.startsWith('.no-js'))).toBe(false);
      }
    }
    expect(mediaBody('(prefers-reduced-motion: reduce)')).not.toMatch(/data-entered|data-entering/);
  });
});
