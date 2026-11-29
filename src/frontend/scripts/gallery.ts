/**
 * Gallery coverflow behaviour (openspec gallery-3d-slideshow design section 3).
 * Pure maths lives here and is unit-tested; the DOM wiring (initGallery) lands in a later task.
 */
export const AUTOPLAY_MS = 4000;
export const RESUME_MS = 8000;
export const SWIPE_MIN_PX = 40;
export const TAP_MAX_PX = 8;

/** Wrap any integer into [0, n). */
export function wrapIndex(i: number, n: number): number {
  return ((i % n) + n) % n;
}

/** Signed shortest distance from `current` to `i`; |offset| <= floor(n/2). */
export function slideOffset(i: number, current: number, n: number): number {
  const d = wrapIndex(i - current, n);
  return d > n / 2 ? d - n : d;
}

export function slideVars(
  offset: number,
  visible: number,
): { o: number; a: number; z: number; shown: boolean } {
  const a = Math.abs(offset);
  return { o: offset, a, z: 10 - a, shown: a <= visible };
}

export function swipeIntent(dx: number, dy: number): -1 | 0 | 1 {
  const ax = Math.abs(dx);
  if (ax < SWIPE_MIN_PX || ax <= 1.2 * Math.abs(dy)) return 0;
  return dx < 0 ? 1 : -1;
}

export function autoplayAllowed(s: {
  reduced: boolean;
  hovered: boolean;
  focusWithin: boolean;
  inView: boolean;
  docHidden: boolean;
  lightboxOpen: boolean;
  idleSince: number;
  now: number;
  count: number;
}): boolean {
  return (
    s.count > 1 &&
    !s.reduced &&
    !s.hovered &&
    !s.focusWithin &&
    s.inView &&
    !s.docHidden &&
    !s.lightboxOpen &&
    s.now - s.idleSince >= RESUME_MS
  );
}

/** Stub: DOM wiring is implemented in a later task. */
export function initGallery(_root?: ParentNode, _win?: Window): (() => void) | undefined {
  return undefined;
}
