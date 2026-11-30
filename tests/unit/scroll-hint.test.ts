// @vitest-environment jsdom
import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { initScrollHint, hasMoreBelow } from '../../src/frontend/scripts/scroll-hint';

describe('scroll hint', () => {
  let queue: FrameRequestCallback[];
  let pageHeight: number;
  let cleanup = () => {};
  const set = (name: string, value: number) => Object.defineProperty(window, name, { value, writable: true, configurable: true });
  const flush = () => queue.splice(0).forEach((cb) => cb(0));
  const scrollTo = (y: number) => {
    set('scrollY', y);
    window.dispatchEvent(new Event('scroll'));
    flush();
  };
  const hidden = () => document.querySelector('.scroll-hint')!.classList.contains('is-hidden');

  beforeEach(() => {
    queue = [];
    pageHeight = 3000;
    set('scrollY', 0);
    set('innerHeight', 800);
    window.requestAnimationFrame = (cb) => { queue.push(cb); return queue.length; };
    Object.defineProperty(document.documentElement, 'scrollHeight', { get: () => pageHeight, configurable: true });
  });
  afterEach(() => { cleanup(); document.body.innerHTML = ''; });

  it('knows whether anything is left below', () => {
    expect(hasMoreBelow(0, 800, 3000)).toBe(true);
    expect(hasMoreBelow(2195, 800, 3000)).toBe(false);
    expect(hasMoreBelow(0, 800, 800)).toBe(false);
  });
  it('shows at the top, hides at the end and returns when scrolling up', () => {
    cleanup = initScrollHint(document, window);
    expect(hidden()).toBe(false);
    scrollTo(2200);
    expect(hidden()).toBe(true);
    scrollTo(1500);
    expect(hidden()).toBe(false);
  });
  it('re-measures the page on resize and is hidden from assistive technology', () => {
    pageHeight = 800;
    cleanup = initScrollHint(document, window);
    expect(hidden()).toBe(true);
    pageHeight = 2000;
    window.dispatchEvent(new Event('resize'));
    flush();
    expect(hidden()).toBe(false);
    expect(document.querySelector('.scroll-hint')!.getAttribute('aria-hidden')).toBe('true');
  });
});
