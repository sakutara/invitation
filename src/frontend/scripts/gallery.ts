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

const MQ_WIDE = '(min-width: 761px)';

/** Write an attribute/custom property only when its value differs from the last write (no DOM reads). */
function sync(el: HTMLElement, seen: Map<string, string | null>, key: string, next: string | null): void {
  if (seen.has(key) && seen.get(key) === next) return;
  seen.set(key, next);
  if (key.startsWith('--')) el.style.setProperty(key, next ?? '');
  else if (next === null) el.removeAttribute(key);
  else el.setAttribute(key, next);
}

/**
 * Mounts the coverflow behaviour on the first `[data-gallery]` under `root`.
 * Returns a cleanup function, or undefined when there is no gallery (safe no-op).
 * Covered here: slide state, buttons, arrow/Home/End keys, roving focus, live region, matchMedia visibility.
 * Swipe, autoplay, lightbox and reduced motion are wired by later tasks.
 */
export function initGallery(root?: ParentNode, win?: Window): (() => void) | undefined {
  const doc: ParentNode | undefined = root ?? (typeof document !== 'undefined' ? document : undefined);
  const w: Window | undefined = win ?? (typeof window !== 'undefined' ? window : undefined);
  if (!doc || !w) return undefined;

  const section = doc.querySelector<HTMLElement>('[data-gallery]');
  if (!section) return undefined;
  const slides = Array.from(section.querySelectorAll<HTMLElement>('.gallery__item'));
  const n = slides.length;
  if (n === 0) return undefined;

  const links = slides.map((s) => s.querySelector<HTMLElement>('.gallery__open'));
  const captions = slides.map((s) => s.querySelector('figcaption')?.textContent?.trim() ?? '');
  const status = section.querySelector<HTMLElement>('.gallery__status');
  const controls = section.querySelector<HTMLElement>('.gallery__controls');
  const prevBtn = section.querySelector<HTMLElement>('[data-gallery-prev]');
  const nextBtn = section.querySelector<HTMLElement>('[data-gallery-next]');

  const slideSeen = slides.map(() => new Map<string, string | null>());
  const linkSeen = links.map(() => new Map<string, string | null>());
  const prevOffset: Array<number | undefined> = slides.map(() => undefined);

  const mql = typeof w.matchMedia === 'function' ? w.matchMedia(MQ_WIDE) : undefined;
  let visible = mql?.matches ? 2 : 1;
  let current = 0;

  function render(): void {
    slides.forEach((slide, i) => {
      const off = slideOffset(i, current, n);
      const v = slideVars(off, visible);
      const before = prevOffset[i];
      const wrapped = before !== undefined && Math.abs(off - before) > 1;
      prevOffset[i] = off;
      const seen = slideSeen[i];
      sync(slide, seen, '--o', String(v.o));
      sync(slide, seen, '--a', String(v.a));
      sync(slide, seen, '--z', String(v.z));
      sync(slide, seen, 'data-shown', String(v.shown));
      sync(slide, seen, 'data-wrap', wrapped ? '' : null);
      sync(slide, seen, 'aria-hidden', i === current ? null : 'true');
      const link = links[i];
      if (link) sync(link, linkSeen[i], 'tabindex', i === current ? '0' : '-1');
    });
  }

  function goTo(next: number, source: 'button' | 'key'): void {
    const idx = wrapIndex(next, n);
    if (idx === current) return;
    current = idx;
    render();
    if (status) {
      const caption = captions[idx];
      status.setAttribute('aria-live', 'polite');
      status.textContent = `Ảnh ${idx + 1} / ${n}${caption ? `: ${caption}` : ''}`;
    }
    if (source === 'key') links[idx]?.focus();
  }

  const onKey = (e: KeyboardEvent): void => {
    const target = e.target as Element | null;
    if (target?.closest?.('.gallery__lightbox')) return;
    switch (e.key) {
      case 'ArrowLeft':
        goTo(current - 1, 'key');
        break;
      case 'ArrowRight':
        goTo(current + 1, 'key');
        break;
      case 'Home':
        goTo(0, 'key');
        break;
      case 'End':
        goTo(n - 1, 'key');
        break;
      default:
        return;
    }
    e.preventDefault();
  };
  const onPrev = (): void => goTo(current - 1, 'button');
  const onNext = (): void => goTo(current + 1, 'button');
  const onMql = (): void => {
    visible = mql?.matches ? 2 : 1;
    render();
  };

  if (n > 1 && controls) controls.removeAttribute('hidden');
  render();

  section.addEventListener('keydown', onKey);
  prevBtn?.addEventListener('click', onPrev);
  nextBtn?.addEventListener('click', onNext);
  mql?.addEventListener('change', onMql);

  return () => {
    section.removeEventListener('keydown', onKey);
    prevBtn?.removeEventListener('click', onPrev);
    nextBtn?.removeEventListener('click', onNext);
    mql?.removeEventListener('change', onMql);
  };
}
