// @vitest-environment jsdom
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import * as scrollScene from '../../src/frontend/scripts/scroll-scene';
import { initScrollScenes, sceneProgress, entryProgress, phaseValues, PHASE_CONSUMERS, ENVELOPE_PHASES } from '../../src/frontend/scripts/scroll-scene';

const PHASE_NAMES = Object.keys(ENVELOPE_PHASES);

const round3 = (n: number) => String(Math.round(n * 1000) / 1000);

describe('scroll-scene (no time smoothing)', () => {
  let rafQueue: FrameRequestCallback[];
  let reduced: boolean;
  /** Page-space tops (document coordinates); the viewport rect is pageTop - scrollY. */
  let scenePageTop: number;
  let trackedPageTop: number;
  /** Number of getBoundingClientRect calls on the scene and tracked elements. */
  let reads: number;
  const cleanups: (() => void)[] = [];

  beforeEach(() => {
    rafQueue = [];
    reduced = false;
    scenePageTop = 0;
    trackedPageTop = 400;
    reads = 0;
    document.body.innerHTML = `
      <div data-scroll-scene id="scene">
        <div class="envelope-scene__sticky">
          <div class="scene">
            <div class="scene__floral"></div><div class="scene__blossom"></div>
            <div class="env-part envelope__back"></div>
            <div class="env-part envelope__flap"></div>
            <span class="vinyl"><svg class="vinyl__waves"></svg></span>
            <article class="env-sheet"></article>
          </div>
          <div class="envelope-cover"><button class="envelope-cover__seal"></button></div>
        </div>
      </div>
      <div data-scroll-progress data-scroll-span="0.7" id="tracked"></div>`;
    const rect = (top: number, height: number) =>
      ({ top, height, bottom: top + height, left: 0, right: 0, width: 0, x: 0, y: top, toJSON() {} }) as DOMRect;
    document.getElementById('scene')!.getBoundingClientRect = () => {
      reads++;
      return rect(scenePageTop - window.scrollY, 2000);
    };
    document.getElementById('tracked')!.getBoundingClientRect = () => {
      reads++;
      return rect(trackedPageTop - window.scrollY, 100);
    };
    Object.defineProperty(window, 'scrollY', { value: 0, writable: true, configurable: true });
    Object.defineProperty(window, 'innerHeight', { value: 800, configurable: true });
    window.requestAnimationFrame = (cb) => { rafQueue.push(cb); return rafQueue.length; };
    window.cancelAnimationFrame = vi.fn();
    window.matchMedia = ((q: string) => ({ matches: q.includes('reduce') && reduced, addEventListener() {}, removeEventListener() {} })) as any;
  });

  afterEach(() => {
    cleanups.splice(0).forEach((d) => d());
    document.body.innerHTML = '';
    delete (window as any).ResizeObserver;
    delete (window as any).CSS;
  });

  /** Stub `window.CSS.supports`; `view` is the answer for animation-timeline: view(). */
  const stubCssSupports = (view: boolean) => {
    const supports = vi.fn((prop: string, value: string) => prop === 'animation-timeline' && value === 'view()' && view);
    Object.defineProperty(window, 'CSS', { value: { supports }, configurable: true });
    return supports;
  };

  const init = () => { const d = initScrollScenes(document, window); cleanups.push(d); return d; };
  const flush = () => { const q = rafQueue.splice(0); q.forEach((cb) => cb(0)); };
  const scrollTo = (y: number) => {
    Object.defineProperty(window, 'scrollY', { value: y, writable: true, configurable: true });
    window.dispatchEvent(new Event('scroll'));
  };
  const scene = () => document.getElementById('scene')!;
  /** `--scene` lives on the .scene stage (a consumer), never on the scene root. */
  const stage = () => document.querySelector<HTMLElement>('.scene')!;
  const tracked = () => document.getElementById('tracked')!;

  it('scroll.noforcedlayout: a scroll frame calls getBoundingClientRect zero times', () => {
    init();
    expect(reads).toBeGreaterThan(0); // init measures
    reads = 0;
    scrollTo(600);
    flush();
    scrollTo(900);
    flush();
    expect(reads).toBe(0);
  });

  it('scroll.noforcedlayout: geometry is measured on init, resize and load only', () => {
    init();
    expect(reads).toBe(2); // one read each for the scene and the tracked element
    scrollTo(300);
    flush();
    expect(reads).toBe(2);
    window.dispatchEvent(new Event('resize'));
    expect(reads).toBe(4); // measure() runs in the resize handler
    flush();
    expect(reads).toBe(4);
    window.dispatchEvent(new Event('load'));
    expect(reads).toBe(6);
    flush();
    expect(reads).toBe(6);
  });

  it('scroll.noforcedlayout: a ResizeObserver on document.body re-measures; it is skipped when missing', () => {
    let fire: () => void = () => {};
    const observed: unknown[] = [];
    const disconnect = vi.fn();
    (window as any).ResizeObserver = class {
      constructor(cb: () => void) { fire = cb; }
      observe(el: unknown) { observed.push(el); }
      disconnect() { disconnect(); }
    };
    const cleanup = init();
    expect(observed).toEqual([document.body]);
    reads = 0;
    fire();
    expect(reads).toBe(2);
    cleanup();
    expect(disconnect).toHaveBeenCalledTimes(1);
  });

  it('scroll.noforcedlayout: values after a scroll frame equal the pure functions of scrollY', () => {
    init();
    scrollTo(600); // scene top -600, tracked top 400 - 600 = -200
    flush();
    expect(stage().style.getPropertyValue('--scene')).toBe(round3(sceneProgress(-600, 2000, 800)));
    expect(parseFloat(stage().style.getPropertyValue('--scene'))).toBe(0.5);
    expect(tracked().style.getPropertyValue('--sp')).toBe(round3(entryProgress(-200, 800, 0.7)));
  });

  it('scroll.noforcedlayout: a resize re-measures the cached offsets used by later frames', () => {
    init();
    trackedPageTop = 1000; // layout moved the tracked element
    window.dispatchEvent(new Event('resize'));
    flush();
    scrollTo(300);
    flush();
    expect(tracked().style.getPropertyValue('--sp')).toBe(round3(entryProgress(1000 - 300, 800, 0.7)));
  });

  it('scroll.lag.zero: a frame without a further scroll writes nothing and schedules no rAF', () => {
    init();
    scrollTo(600);
    flush();
    const setSpy = vi.spyOn(CSSStyleDeclaration.prototype, 'setProperty');
    flush();
    expect(rafQueue.length).toBe(0);
    expect(setSpy).not.toHaveBeenCalled();
    setSpy.mockRestore();
  });

  it('scroll.lag.zero: the value does not move after scrolling stops', () => {
    init();
    scrollTo(300);
    flush();
    const first = stage().style.getPropertyValue('--scene');
    flush();
    expect(stage().style.getPropertyValue('--scene')).toBe(first);
    expect(first).toBe(round3(sceneProgress(-300, 2000, 800)));
  });

  it('scroll.lag.zero: smoothing helper is no longer exported', () => {
    expect('follow' in scrollScene).toBe(false);
  });

  it('scroll.noforcedlayout: the scene root carries no phase variables; each consumer carries the phases it reads', () => {
    init();
    scrollTo(300);
    flush();
    for (const v of [...PHASE_NAMES, 'scene']) expect(scene().style.getPropertyValue(`--${v}`), `root --${v}`).toBe('');
    const want: Record<string, number> = { ...phaseValues(sceneProgress(-300, 2000, 800)), scene: sceneProgress(-300, 2000, 800) };
    for (const [sel, names] of Object.entries(PHASE_CONSUMERS)) {
      const els = Array.from(scene().querySelectorAll<HTMLElement>(sel));
      expect(els.length, sel).toBeGreaterThan(0);
      for (const el of els) {
        for (const n of names) expect(el.style.getPropertyValue(`--${n}`), `${sel} --${n}`).toBe(round3(want[n]));
      }
    }
  });

  it('scroll.noforcedlayout: the mapping lists only real phase variables and consumers are not the scene root', () => {
    for (const names of Object.values(PHASE_CONSUMERS)) for (const n of names) expect([...PHASE_NAMES, 'scene']).toContain(n);
    expect(Object.keys(PHASE_CONSUMERS)).not.toContain('[data-scroll-scene]');
  });

  it('scroll.reduced: reduced motion pins --scene, phase variables and --sp to 1', () => {
    reduced = true;
    init();
    scrollTo(600);
    flush();
    expect(stage().style.getPropertyValue('--scene')).toBe('1');
    for (const [sel, names] of Object.entries(PHASE_CONSUMERS)) {
      for (const el of Array.from(scene().querySelectorAll<HTMLElement>(sel))) {
        for (const n of names) expect(el.style.getPropertyValue(`--${n}`), `${sel} --${n}`).toBe('1');
      }
    }
    expect(tracked().style.getPropertyValue('--sp')).toBe('1');
    expect(scene().classList.contains('is-done')).toBe(true);
  });

  it('scroll.css-timeline: with animation-timeline: view() the JS does not write --sp and tracks only the scene', () => {
    const supports = stubCssSupports(true);
    init();
    expect(supports).toHaveBeenCalledWith('animation-timeline', 'view()');
    expect(reads).toBe(1); // only the scene is measured
    scrollTo(600);
    flush();
    expect(tracked().style.getPropertyValue('--sp')).toBe('');
    expect(stage().style.getPropertyValue('--scene')).toBe(round3(sceneProgress(-600, 2000, 800)));
  });

  it('scroll.css-timeline: a resize after support is detected still writes no --sp', () => {
    stubCssSupports(true);
    init();
    window.dispatchEvent(new Event('resize'));
    scrollTo(300);
    flush();
    expect(tracked().style.getPropertyValue('--sp')).toBe('');
  });

  it('scroll.css-timeline: without animation-timeline support the JS fallback still writes --sp', () => {
    const supports = stubCssSupports(false);
    init();
    expect(supports).toHaveBeenCalledWith('animation-timeline', 'view()');
    expect(reads).toBe(2);
    scrollTo(600);
    flush();
    expect(tracked().style.getPropertyValue('--sp')).toBe(round3(entryProgress(-200, 800, 0.7)));
  });

  it('scroll.reduced: with view() support and reduced motion the JS pins --sp to 1', () => {
    stubCssSupports(true);
    reduced = true;
    init();
    scrollTo(600);
    flush();
    expect(tracked().style.getPropertyValue('--sp')).toBe('1');
    expect(stage().style.getPropertyValue('--scene')).toBe('1');
  });

  it('scroll.css-timeline: reduced motion switching on turns the JS pin on; switching off hands --sp to CSS', () => {
    stubCssSupports(true);
    let change: (e: MediaQueryListEvent) => void = () => {};
    window.matchMedia = ((q: string) => ({
      matches: q.includes('reduce') && reduced,
      addEventListener: (_: string, cb: any) => { change = cb; },
      removeEventListener() {},
    })) as any;
    init();
    expect(tracked().style.getPropertyValue('--sp')).toBe('');
    reduced = true;
    change({ matches: true } as MediaQueryListEvent);
    flush();
    expect(tracked().style.getPropertyValue('--sp')).toBe('1');
    reduced = false;
    change({ matches: false } as MediaQueryListEvent);
    flush();
    expect(tracked().style.getPropertyValue('--sp')).toBe(''); // the JS pin is removed; CSS owns --sp again
    scrollTo(600);
    flush();
    expect(tracked().style.getPropertyValue('--sp')).toBe('');
  });
});
