import { describe, it, expect } from 'vitest';
import {
  AUTOPLAY_MS,
  RESUME_MS,
  SWIPE_MIN_PX,
  TAP_MAX_PX,
  wrapIndex,
  slideOffset,
  slideVars,
  swipeIntent,
  autoplayAllowed,
  initGallery,
} from '../../src/frontend/scripts/gallery';

type AutoplayState = Parameters<typeof autoplayAllowed>[0];

const open: AutoplayState = {
  reduced: false,
  hovered: false,
  focusWithin: false,
  inView: true,
  docHidden: false,
  lightboxOpen: false,
  idleSince: 0,
  now: 100_000,
  count: 7,
};

describe('gallery constants', () => {
  it('gallery.autoplay.advance: uses the design timings', () => {
    expect(AUTOPLAY_MS).toBe(4000);
    expect(RESUME_MS).toBe(8000);
    expect(SWIPE_MIN_PX).toBe(40);
    expect(TAP_MAX_PX).toBe(8);
  });
});

describe('gallery.nav.buttons: wrapIndex', () => {
  it('wraps forward and backward for n=1', () => {
    expect(wrapIndex(0, 1)).toBe(0);
    expect(wrapIndex(1, 1)).toBe(0);
    expect(wrapIndex(-1, 1)).toBe(0);
  });
  it('wraps for n=2 (even)', () => {
    expect([0, 1, 2, 3, -1, -2].map((i) => wrapIndex(i, 2))).toEqual([0, 1, 0, 1, 1, 0]);
  });
  it('wraps for n=3 (odd)', () => {
    expect([0, 2, 3, 4, -1, -3].map((i) => wrapIndex(i, 3))).toEqual([0, 2, 0, 1, 2, 0]);
  });
  it('wraps for n=7 (odd)', () => {
    expect([0, 6, 7, 8, -1, -7, -8].map((i) => wrapIndex(i, 7))).toEqual([0, 6, 0, 1, 6, 0, 6]);
  });
  it('wraps for n=4 (even, larger)', () => {
    expect([4, 5, -1, -4].map((i) => wrapIndex(i, 4))).toEqual([0, 1, 3, 0]);
  });
});

describe('gallery.layout.coverflow: slideOffset', () => {
  it('n=1 is always 0', () => {
    expect(slideOffset(0, 0, 1)).toBe(0);
  });
  it('n=2 gives only {0, 1}', () => {
    expect(slideOffset(0, 0, 2)).toBe(0);
    expect(slideOffset(1, 0, 2)).toBe(1);
    expect(slideOffset(0, 1, 2)).toBe(1);
    expect(slideOffset(1, 1, 2)).toBe(0);
  });
  it('n=3 (odd): shortest signed distance, |o| <= 1', () => {
    expect(slideOffset(0, 0, 3)).toBe(0);
    expect(slideOffset(1, 0, 3)).toBe(1);
    expect(slideOffset(2, 0, 3)).toBe(-1);
    expect(slideOffset(0, 1, 3)).toBe(-1);
    expect(slideOffset(2, 1, 3)).toBe(1);
  });
  it('n=7 (odd): shortest signed distance, |o| <= 3', () => {
    expect(slideOffset(3, 0, 7)).toBe(3);
    expect(slideOffset(4, 0, 7)).toBe(-3);
    expect(slideOffset(6, 0, 7)).toBe(-1);
    expect(slideOffset(0, 6, 7)).toBe(1);
    expect(slideOffset(1, 6, 7)).toBe(2);
    expect(slideOffset(5, 1, 7)).toBe(-3);
  });
  it('n=4 (even): distance n/2 is returned as +n/2', () => {
    expect(slideOffset(2, 0, 4)).toBe(2);
    expect(slideOffset(3, 0, 4)).toBe(-1);
    expect(slideOffset(1, 3, 4)).toBe(2);
  });
  it('never exceeds floor(n/2) in magnitude', () => {
    for (const n of [1, 2, 3, 4, 7]) {
      for (let c = 0; c < n; c++) {
        for (let i = 0; i < n; i++) {
          expect(Math.abs(slideOffset(i, c, n))).toBeLessThanOrEqual(Math.floor(n / 2));
        }
      }
    }
  });
});

describe('gallery.layout.coverflow: slideVars', () => {
  it('centre slide: a=0, z=10, shown', () => {
    expect(slideVars(0, 1)).toEqual({ o: 0, a: 0, s: 0, z: 10, shown: true });
  });
  it('neighbours at 390px (visible=1) are hidden beyond offset 1', () => {
    expect(slideVars(-1, 1)).toEqual({ o: -1, a: 1, s: -1, z: 9, shown: true });
    expect(slideVars(2, 1)).toEqual({ o: 2, a: 2, s: 1, z: 8, shown: false });
  });
  it('at 1920px (visible=2) offsets ±2 are shown, ±3 are not', () => {
    expect(slideVars(-2, 2).shown).toBe(true);
    expect(slideVars(2, 2).shown).toBe(true);
    expect(slideVars(3, 2).shown).toBe(false);
  });
});

describe('gallery.nav.swipe: swipeIntent', () => {
  it('commits at exactly SWIPE_MIN_PX horizontally', () => {
    expect(swipeIntent(-40, 0)).toBe(1);
    expect(swipeIntent(40, 0)).toBe(-1);
  });
  it('does not commit below SWIPE_MIN_PX', () => {
    expect(swipeIntent(-39, 0)).toBe(0);
    expect(swipeIntent(39, 0)).toBe(0);
  });
  it('a mostly vertical drag is not a swipe', () => {
    expect(swipeIntent(-50, 50)).toBe(0);
    expect(swipeIntent(0, 200)).toBe(0);
  });
  it('requires |dx| > 1.2 * |dy|', () => {
    expect(swipeIntent(-100, 83)).toBe(1);
    expect(swipeIntent(-100, 84)).toBe(0);
  });
  it('negative dx is next (+1), positive dx is prev (-1)', () => {
    expect(swipeIntent(-120, 10)).toBe(1);
    expect(swipeIntent(120, -10)).toBe(-1);
  });
});

describe('gallery.autoplay: autoplayAllowed truth table', () => {
  it('allows autoplay when every condition is clear', () => {
    expect(autoplayAllowed(open)).toBe(true);
  });
  it('gallery.reduced: reduced motion blocks autoplay', () => {
    expect(autoplayAllowed({ ...open, reduced: true })).toBe(false);
  });
  it('gallery.autoplay.pause-interaction: hover blocks autoplay', () => {
    expect(autoplayAllowed({ ...open, hovered: true })).toBe(false);
  });
  it('gallery.autoplay.pause-interaction: focus inside blocks autoplay', () => {
    expect(autoplayAllowed({ ...open, focusWithin: true })).toBe(false);
  });
  it('gallery.autoplay.offscreen: out of view blocks autoplay', () => {
    expect(autoplayAllowed({ ...open, inView: false })).toBe(false);
  });
  it('gallery.autoplay.offscreen: hidden document blocks autoplay', () => {
    expect(autoplayAllowed({ ...open, docHidden: true })).toBe(false);
  });
  it('lightbox open blocks autoplay', () => {
    expect(autoplayAllowed({ ...open, lightboxOpen: true })).toBe(false);
  });
  it('gallery.layout.single: a single photo never autoplays', () => {
    expect(autoplayAllowed({ ...open, count: 1 })).toBe(false);
  });
  it('gallery.autoplay.pause-interaction: blocks until RESUME_MS after a manual move', () => {
    expect(autoplayAllowed({ ...open, idleSince: 100_000 - (RESUME_MS - 1), now: 100_000 })).toBe(false);
    expect(autoplayAllowed({ ...open, idleSince: 100_000 - RESUME_MS, now: 100_000 })).toBe(true);
  });
  it('every blocker is independent: any single one blocks, none blocks nothing', () => {
    const blockers: Array<Partial<AutoplayState>> = [
      { reduced: true },
      { hovered: true },
      { focusWithin: true },
      { inView: false },
      { docHidden: true },
      { lightboxOpen: true },
      { count: 0 },
      { count: 1 },
      { idleSince: 100_000 },
    ];
    for (const b of blockers) {
      expect(autoplayAllowed({ ...open, ...b })).toBe(false);
    }
  });
});

describe('gallery.layout.render: initGallery stub', () => {
  it('returns undefined until the behaviour is wired', () => {
    expect(initGallery()).toBeUndefined();
  });
});
