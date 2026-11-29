/**
 * Gallery coverflow behaviour (openspec gallery-3d-slideshow design section 3).
 * Pure maths lives here and is unit-tested; the DOM wiring (initGallery) lands in a later task.
 */
export const AUTOPLAY_MS = 4000;
export const RESUME_MS = 8000;
export const SWIPE_MIN_PX = 40;
export const TAP_MAX_PX = 8;
export const DRAG_FACTOR = 0.35;
/** Share of the section in view that counts as "in view" (autoplay) and first entrance (ui.md M1). */
export const ENTER_THRESHOLD = 0.35;
/** Length of the entrance stagger window (`data-entering`); later moves never see it. */
export const ENTER_MS = 500;
const MQ_REDUCE = '(prefers-reduced-motion: reduce)';

/** Mount result: the cleanup, plus the lightbox flag that task 3.4 sets. */
export type GalleryCleanup = (() => void) & { setLightboxOpen: (open: boolean) => void };

/** CSS value for `--drag` while dragging: dx * 0.35, clamped to half a step (ui.md M3). */
export function dragValue(dx: number): string {
  const px = Number((dx * DRAG_FACTOR).toFixed(2));
  return `clamp(calc(var(--g-step) * -0.5), ${px}px, calc(var(--g-step) * 0.5))`;
}

export interface GalleryHooks {
  /** Called on a tap on the centre photo; task 3.4 opens the lightbox here. */
  onOpenRequest?: (index: number) => void;
}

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
 * Autoplay: 4 s chain gated by autoplayAllowed; manual moves restart it at RESUME_MS; no IntersectionObserver = no autoplay.
 * Lightbox wiring (3.4) calls the returned setLightboxOpen.
 */
export function initGallery(root?: ParentNode, win?: Window, hooks: GalleryHooks = {}): GalleryCleanup | undefined {
  const doc: ParentNode | undefined = root ?? (typeof document !== 'undefined' ? document : undefined);
  const w: Window | undefined = win ?? (typeof window !== 'undefined' ? window : undefined);
  if (!doc || !w) return undefined;

  const found = doc.querySelector<HTMLElement>('[data-gallery]');
  if (!found) return undefined;
  const section: HTMLElement = found;
  const slides = Array.from(section.querySelectorAll<HTMLElement>('.gallery__item'));
  const n = slides.length;
  if (n === 0) return undefined;

  const links = slides.map((s) => s.querySelector<HTMLElement>('.gallery__open'));
  const captions = slides.map((s) => s.querySelector('figcaption')?.textContent?.trim() ?? '');
  const stage = section.querySelector<HTMLElement>('.gallery__stage');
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

  /* Autoplay state (design section 3). Events below feed it; refresh() sets aria-live from it. */
  let inView = false;
  let docHidden = section.ownerDocument.visibilityState === 'hidden';
  let hovered = false;
  let focusWithin = false;
  let lightboxOpen = false;
  let idleSince = Number.NEGATIVE_INFINITY;
  let timer: ReturnType<typeof setTimeout> | undefined;
  let enterTimer: ReturnType<typeof setTimeout> | undefined;
  const ioCtor = (w as Window & { IntersectionObserver?: typeof IntersectionObserver }).IntersectionObserver;
  const motionMql = ioCtor && typeof w.matchMedia === 'function' ? w.matchMedia(MQ_REDUCE) : undefined;
  let reduced = motionMql?.matches ?? false;
  let io: IntersectionObserver | undefined;

  function autoplayOn(): boolean {
    return autoplayAllowed({
      reduced,
      hovered,
      focusWithin,
      inView,
      docHidden,
      lightboxOpen,
      idleSince,
      now: Date.now(),
      count: n,
    });
  }

  /** aria-live is `off` while autoplay runs (silent), `polite` otherwise. */
  function refresh(): void {
    status?.setAttribute('aria-live', autoplayOn() ? 'off' : 'polite');
  }

  /** (Re)starts the autoplay chain; no chain without an observer or under reduced motion. */
  function arm(ms: number): void {
    if (timer !== undefined) clearTimeout(timer);
    timer = io && !reduced ? setTimeout(tick, ms) : undefined;
  }

  function tick(): void {
    timer = undefined;
    if (autoplayOn()) goTo(current + 1, 'auto');
    refresh();
    arm(AUTOPLAY_MS);
  }

  /** M1: the first time the section is 35 % in view. M1.1 stagger runs only while data-entering. */
  function enter(): void {
    if (section.hasAttribute('data-entered')) return;
    section.setAttribute('data-entered', '');
    if (!io) return;
    section.setAttribute('data-entering', '');
    enterTimer = setTimeout(() => {
      enterTimer = undefined;
      section.removeAttribute('data-entering');
    }, ENTER_MS);
  }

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

  function goTo(next: number, source: 'button' | 'key' | 'auto'): void {
    const idx = wrapIndex(next, n);
    if (idx === current) return;
    current = idx;
    // A manual move restarts the chain: autoplay resumes RESUME_MS after the last interaction.
    if (source !== 'auto') {
      idleSince = Date.now();
      arm(RESUME_MS);
    }
    if (stage) sync(stage, stageSeen, 'data-release', null);
    render();
    if (status) {
      const caption = captions[idx];
      status.textContent = `Ảnh ${idx + 1} / ${n}${caption ? `: ${caption}` : ''}`;
    }
    if (source === 'key') links[idx]?.focus();
    refresh();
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

  /* Pointer: drag follow, swipe commit, tap neighbour / centre (ui.md M3, design section 3). */
  const stageSeen = new Map<string, string | null>();
  let drag: { id: number; x0: number; y0: number; dx: number; dy: number; slide: number } | undefined;
  let frame: number | undefined;
  let swallowClick = false;

  const paint = (): void => {
    frame = undefined;
    if (stage && drag) sync(stage, stageSeen, '--drag', dragValue(drag.dx));
  };

  const onDown = (e: PointerEvent): void => {
    if (!stage || drag || e.button !== 0) return;
    swallowClick = false;
    sync(stage, stageSeen, 'data-release', null);
    // Pointer capture retargets pointerup to the stage, so the tapped slide is read on pointerdown.
    const hit = e.target instanceof Element ? e.target.closest<HTMLElement>('.gallery__item') : null;
    drag = { id: e.pointerId, x0: e.clientX, y0: e.clientY, dx: 0, dy: 0, slide: hit ? slides.indexOf(hit) : -1 };
    sync(stage, stageSeen, 'data-dragging', 'true');
    if (typeof stage.setPointerCapture === 'function') stage.setPointerCapture(e.pointerId);
  };

  const onMove = (e: PointerEvent): void => {
    if (!drag || e.pointerId !== drag.id) return;
    drag.dx = e.clientX - drag.x0;
    drag.dy = e.clientY - drag.y0;
    if (frame === undefined) frame = w.requestAnimationFrame(paint);
  };

  const release = (e: PointerEvent, cancelled: boolean): void => {
    if (!stage || !drag || e.pointerId !== drag.id) return;
    const { dx, dy, slide: idx } = drag;
    drag = undefined;
    if (frame !== undefined) {
      w.cancelAnimationFrame(frame);
      frame = undefined;
    }
    sync(stage, stageSeen, 'data-dragging', null);
    sync(stage, stageSeen, '--drag', null);
    const moved = Math.abs(dx) > TAP_MAX_PX || Math.abs(dy) > TAP_MAX_PX;
    if (moved) swallowClick = true;
    if (cancelled) {
      if (moved) sync(stage, stageSeen, 'data-release', 'cancel');
      return;
    }
    // A press that ends on a slide is followed by a click on that slide; it must not navigate.
    swallowClick = true;
    const intent = swipeIntent(dx, dy);
    if (intent !== 0) {
      goTo(current + intent, 'button');
      return;
    }
    if (moved) {
      sync(stage, stageSeen, 'data-release', 'cancel');
      return;
    }
    if (idx < 0) return;
    if (slideOffset(idx, current, n) === 0) hooks.onOpenRequest?.(idx);
    else goTo(idx, 'button');
  };

  const onUp = (e: PointerEvent): void => release(e, false);
  const onCancel = (e: PointerEvent): void => release(e, true);
  const onClick = (e: MouseEvent): void => {
    if (!swallowClick) return;
    swallowClick = false;
    e.preventDefault();
    e.stopPropagation();
  };
  const onDragStart = (e: Event): void => e.preventDefault();

  /* Autoplay inputs: pointer hover (mouse only), focus inside, tab visibility, 35 % in view, reduced motion. */
  const onPointerEnter = (e: PointerEvent): void => {
    if (e.pointerType !== 'mouse') return;
    hovered = true;
    refresh();
  };
  const onPointerLeave = (e: PointerEvent): void => {
    if (e.pointerType !== 'mouse') return;
    hovered = false;
    refresh();
  };
  const onFocusIn = (): void => {
    focusWithin = true;
    refresh();
  };
  const onFocusOut = (e: FocusEvent): void => {
    focusWithin = section.contains(e.relatedTarget as Node | null);
    refresh();
  };
  const onVisibility = (): void => {
    docHidden = section.ownerDocument.visibilityState === 'hidden';
    refresh();
  };
  const onMotion = (): void => {
    reduced = motionMql?.matches ?? false;
    arm(AUTOPLAY_MS);
    refresh();
  };
  const setLightboxOpen = (open: boolean): void => {
    lightboxOpen = open;
    refresh();
  };

  if (n > 1 && controls) controls.removeAttribute('hidden');
  section.setAttribute('data-js', '');
  render();

  if (ioCtor) {
    const observer: IntersectionObserver = new ioCtor(
      (entries: IntersectionObserverEntry[]) => {
        for (const entry of entries) {
          if (entry.target !== section) continue;
          inView = entry.intersectionRatio >= ENTER_THRESHOLD;
          if (inView) enter();
        }
        refresh();
      },
      { threshold: ENTER_THRESHOLD },
    );
    io = observer;
    observer.observe(section);
  } else {
    enter();
  }
  arm(AUTOPLAY_MS);
  refresh();

  section.addEventListener('keydown', onKey);
  prevBtn?.addEventListener('click', onPrev);
  nextBtn?.addEventListener('click', onNext);
  mql?.addEventListener('change', onMql);
  section.addEventListener('pointerenter', onPointerEnter);
  section.addEventListener('pointerleave', onPointerLeave);
  section.addEventListener('focusin', onFocusIn);
  section.addEventListener('focusout', onFocusOut);
  section.ownerDocument.addEventListener('visibilitychange', onVisibility);
  motionMql?.addEventListener('change', onMotion);
  if (stage) {
    stage.addEventListener('pointerdown', onDown);
    stage.addEventListener('pointermove', onMove);
    stage.addEventListener('pointerup', onUp);
    stage.addEventListener('pointercancel', onCancel);
    stage.addEventListener('click', onClick, true);
    stage.addEventListener('dragstart', onDragStart);
  }

  const cleanup = (): void => {
    section.removeEventListener('keydown', onKey);
    prevBtn?.removeEventListener('click', onPrev);
    nextBtn?.removeEventListener('click', onNext);
    mql?.removeEventListener('change', onMql);
    section.removeEventListener('pointerenter', onPointerEnter);
    section.removeEventListener('pointerleave', onPointerLeave);
    section.removeEventListener('focusin', onFocusIn);
    section.removeEventListener('focusout', onFocusOut);
    section.ownerDocument.removeEventListener('visibilitychange', onVisibility);
    motionMql?.removeEventListener('change', onMotion);
    if (stage) {
      stage.removeEventListener('pointerdown', onDown);
      stage.removeEventListener('pointermove', onMove);
      stage.removeEventListener('pointerup', onUp);
      stage.removeEventListener('pointercancel', onCancel);
      stage.removeEventListener('click', onClick, true);
      stage.removeEventListener('dragstart', onDragStart);
    }
    if (timer !== undefined) clearTimeout(timer);
    timer = undefined;
    if (enterTimer !== undefined) clearTimeout(enterTimer);
    io?.disconnect();
    io = undefined;
    if (frame !== undefined) w.cancelAnimationFrame(frame);
  };
  return Object.assign(cleanup, { setLightboxOpen });
}
