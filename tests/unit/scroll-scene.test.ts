// @vitest-environment jsdom
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import * as scrollScene from '../../src/frontend/scripts/scroll-scene';
import { initScrollScenes, sceneProgress, entryProgress } from '../../src/frontend/scripts/scroll-scene';

const round3 = (n: number) => String(Math.round(n * 1000) / 1000);

describe('scroll-scene (no time smoothing)', () => {
  let rafQueue: FrameRequestCallback[];
  let reduced: boolean;
  let sceneTop: number;
  let trackedTop: number;
  const cleanups: (() => void)[] = [];

  beforeEach(() => {
    rafQueue = [];
    reduced = false;
    sceneTop = 0;
    trackedTop = 400;
    document.body.innerHTML = `
      <div data-scroll-scene id="scene"><div class="envelope__flap"></div></div>
      <div data-scroll-progress data-scroll-span="0.7" id="tracked"></div>`;
    const rect = (top: number, height: number) =>
      ({ top, height, bottom: top + height, left: 0, right: 0, width: 0, x: 0, y: top, toJSON() {} }) as DOMRect;
    document.getElementById('scene')!.getBoundingClientRect = () => rect(sceneTop, 2000);
    document.getElementById('tracked')!.getBoundingClientRect = () => rect(trackedTop, 100);
    Object.defineProperty(window, 'innerHeight', { value: 800, configurable: true });
    window.requestAnimationFrame = (cb) => { rafQueue.push(cb); return rafQueue.length; };
    window.cancelAnimationFrame = vi.fn();
    window.matchMedia = ((q: string) => ({ matches: q.includes('reduce') && reduced, addEventListener() {}, removeEventListener() {} })) as any;
  });

  afterEach(() => {
    cleanups.splice(0).forEach((d) => d());
    document.body.innerHTML = '';
  });

  const init = () => { const d = initScrollScenes(document, window); cleanups.push(d); return d; };
  const flush = () => { const q = rafQueue.splice(0); q.forEach((cb) => cb(0)); };
  const scene = () => document.getElementById('scene')!;
  const tracked = () => document.getElementById('tracked')!;

  it('scroll.lag.zero: after a scroll and one frame --scene and --sp equal the pure functions of scrollY', () => {
    init();
    sceneTop = -600; // scrollY moved
    window.dispatchEvent(new Event('scroll'));
    flush();
    expect(scene().style.getPropertyValue('--scene')).toBe(round3(sceneProgress(-600, 2000, 800)));
    expect(parseFloat(scene().style.getPropertyValue('--scene'))).toBe(0.5);
    expect(tracked().style.getPropertyValue('--sp')).toBe(round3(entryProgress(400, 800, 0.7)));
  });

  it('scroll.lag.zero: a frame without a further scroll writes nothing and schedules no rAF', () => {
    init();
    sceneTop = -600;
    window.dispatchEvent(new Event('scroll'));
    flush();
    const setSpy = vi.spyOn(CSSStyleDeclaration.prototype, 'setProperty');
    flush();
    expect(rafQueue.length).toBe(0);
    expect(setSpy).not.toHaveBeenCalled();
    setSpy.mockRestore();
  });

  it('scroll.lag.zero: the value does not move after scrolling stops', () => {
    init();
    sceneTop = -300;
    window.dispatchEvent(new Event('scroll'));
    flush();
    const first = scene().style.getPropertyValue('--scene');
    flush();
    expect(scene().style.getPropertyValue('--scene')).toBe(first);
    expect(first).toBe(round3(sceneProgress(-300, 2000, 800)));
  });

  it('scroll.lag.zero: smoothing helper is no longer exported', () => {
    expect('follow' in scrollScene).toBe(false);
  });

  it('scroll.reduced: reduced motion pins --scene, phase variables and --sp to 1', () => {
    reduced = true;
    init();
    sceneTop = -600;
    window.dispatchEvent(new Event('scroll'));
    flush();
    expect(scene().style.getPropertyValue('--scene')).toBe('1');
    for (const v of ['--cover', '--stage', '--flap', '--rise', '--fan', '--read']) {
      expect(scene().style.getPropertyValue(v), v).toBe('1');
    }
    expect(tracked().style.getPropertyValue('--sp')).toBe('1');
    expect(scene().classList.contains('is-done')).toBe(true);
  });
});
