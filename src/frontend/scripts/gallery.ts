/**
 * Gallery coverflow behaviour (openspec gallery-3d-slideshow design section 3).
 * Pure maths lives here and is unit-tested; the DOM wiring (initGallery) lands in a later task.
 */
import { tr } from '../../shared/i18n/index';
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
  /** Called after a tap on the centre photo (the lightbox is already opened by initGallery). */
  onOpenRequest?: (index: number) => void;
}

/** Lightbox motion tokens as the browser resolves them (gallery.css `.gallery__lightbox`). */
interface LbTokens {
  inMs: number;
  inEase: string;
  inScale: number;
  outMs: number;
  outEase: string;
  outScale: number;
  stepPx: number;
  stepMs: number;
  stepEase: string;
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
): { o: number; a: number; s: number; z: number; shown: boolean } {
  const a = Math.abs(offset);
  return { o: offset, a, s: Math.sign(offset) || 0, z: 10 - a, shown: a <= visible };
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
      sync(slide, seen, '--s', String(v.s));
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
      status.textContent = `${tr('Ảnh {k} / {n}', { k: idx + 1, n })}${caption ? `: ${caption}` : ''}`;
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
    if (slideOffset(idx, current, n) === 0) requestOpen(idx);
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

  /* Lightbox (task 3.4, ui.md W2, M5-M7). Opened by a link click (Enter included) or a centre tap.
     Without showModal the link is left alone, so it navigates to the image. Motion is Web Animations
     reading the --lb-* tokens, so a reduced-motion token change needs no JS change. */
  const dialog = section.querySelector<HTMLDialogElement>('dialog.gallery__lightbox');
  const lbFigure = dialog?.querySelector<HTMLElement>('.gallery__lb-figure') ?? null;
  const lbSource = dialog?.querySelector<HTMLSourceElement>('.gallery__lb-img source') ?? null;
  const lbImg = dialog?.querySelector<HTMLImageElement>('.gallery__lb-img img') ?? null;
  const lbCaption = dialog?.querySelector<HTMLElement>('.gallery__lb-caption') ?? null;
  const lbCount = dialog?.querySelector<HTMLElement>('.gallery__lb-count') ?? null;
  const lbClose = dialog?.querySelector<HTMLElement>('.gallery__lb-close') ?? null;
  const htmlEl = section.ownerDocument.documentElement;
  let closing = false;
  let closeId = 0;
  let openAnims: Animation[] = [];
  let closeAnims: Animation[] = [];
  let stepAnim: Animation | undefined;
  let lbStart: { x: number; y: number } | undefined;
  let lbMoved = false;

  const canModal = (): boolean => !!dialog && typeof dialog.showModal === 'function';

  function readTokens(el: Element): LbTokens {
    const cs = section.ownerDocument.defaultView?.getComputedStyle(el);
    const raw = (name: string): string => cs?.getPropertyValue(name).trim() ?? '';
    const ms = (name: string): number => {
      const v = raw(name);
      if (v.endsWith('ms')) return parseFloat(v);
      if (v.endsWith('s')) return parseFloat(v) * 1000;
      return 0;
    };
    const num = (name: string): number => parseFloat(raw(name)) || 0;
    return {
      inMs: ms('--lb-in-dur'),
      inEase: raw('--lb-in-ease'),
      inScale: num('--lb-in-scale'),
      outMs: ms('--lb-out-dur'),
      outEase: raw('--lb-out-ease'),
      outScale: num('--lb-out-scale'),
      stepPx: num('--lb-step-dist'),
      stepMs: ms('--lb-step-dur'),
      stepEase: raw('--lb-step-ease'),
    };
  }

  function animateEl(
    target: Element | null,
    frames: Keyframe[],
    ms: number,
    easing: string,
    pseudo?: '::backdrop',
  ): Animation | undefined {
    if (!target || typeof target.animate !== 'function') return undefined;
    const opts: KeyframeAnimationOptions = { duration: ms, easing: easing || 'linear', fill: 'backwards' };
    if (pseudo) opts.pseudoElement = pseudo;
    try {
      return target.animate(frames, opts);
    } catch {
      return undefined; // a browser without this pseudo-element target still opens the dialog
    }
  }

  /** Fills the lightbox image from the slide's own srcsets (sizes 100vw), counter and caption. */
  function fillLightbox(idx: number): void {
    const slide = slides[idx];
    const slideImg = slide?.querySelector<HTMLImageElement>('.gallery__print img');
    const slideSource = slide?.querySelector<HTMLSourceElement>('.gallery__print source');
    if (lbSource && slideSource) {
      lbSource.setAttribute('srcset', slideSource.getAttribute('srcset') ?? '');
      lbSource.setAttribute('sizes', '100vw');
    }
    if (lbImg && slideImg) {
      lbImg.setAttribute('src', slideImg.getAttribute('src') ?? '');
      lbImg.setAttribute('srcset', slideImg.getAttribute('srcset') ?? '');
      lbImg.setAttribute('sizes', '100vw');
      lbImg.alt = slideImg.alt;
    }
    if (lbCaption) lbCaption.textContent = captions[idx] ?? '';
    if (lbCount) lbCount.textContent = `${idx + 1} / ${n}`;
  }

  /** M5: backdrop and figure in. */
  function playIn(): void {
    if (!dialog) return;
    const t = readTokens(dialog);
    openAnims = [
      animateEl(dialog, [{ opacity: 0 }, { opacity: 1 }], t.inMs, t.inEase, '::backdrop'),
      animateEl(
        lbFigure,
        [{ opacity: 0, transform: `scale(${t.inScale})` }, { opacity: 1, transform: 'scale(1)' }],
        t.inMs,
        t.inEase,
      ),
    ].filter((a): a is Animation => a !== undefined);
  }

  /** M6: backdrop and figure out. */
  function playOut(): Animation[] {
    if (!dialog) return [];
    const t = readTokens(dialog);
    return [
      animateEl(dialog, [{ opacity: 1 }, { opacity: 0 }], t.outMs, t.outEase, '::backdrop'),
      animateEl(
        lbFigure,
        [{ opacity: 1, transform: 'scale(1)' }, { opacity: 0, transform: `scale(${t.outScale})` }],
        t.outMs,
        t.outEase,
      ),
    ].filter((a): a is Animation => a !== undefined);
  }

  function unlock(): void {
    htmlEl.classList.remove('gallery-lock');
    setLightboxOpen(false);
  }

  function finishClose(): void {
    if (!closing || !dialog) return;
    closing = false;
    closeAnims = [];
    dialog.close();
    unlock();
    links[current]?.focus();
  }

  /** M6 close: a running open motion is reversed from where it is; otherwise the close motion plays. */
  function closeDialog(): void {
    if (!dialog || !dialog.hasAttribute('open') || closing) return;
    closing = true;
    const id = ++closeId;
    const live = openAnims.filter((a) => a.playState === 'running');
    openAnims = [];
    if (live.length) {
      live.forEach((a) => a.reverse());
      closeAnims = live;
    } else {
      closeAnims = playOut();
    }
    if (closeAnims.length === 0) {
      finishClose();
      return;
    }
    void Promise.all(closeAnims.map((a) => a.finished.catch(() => undefined))).then(() => {
      if (id === closeId) finishClose();
    });
  }

  /** Opening again during the close motion reverses it back to the open state. */
  function reopen(): void {
    closing = false;
    closeId++;
    closeAnims.forEach((a) => a.reverse());
    openAnims = closeAnims;
    closeAnims = [];
  }

  /** Opens the lightbox on photo idx. Returns false when the browser has no modal dialog. */
  function openAt(idx: number): boolean {
    if (!dialog || !canModal()) return false;
    if (dialog.hasAttribute('open')) {
      if (closing) reopen();
      return true;
    }
    if (idx !== current) goTo(idx, 'button');
    fillLightbox(current);
    dialog.showModal();
    htmlEl.classList.add('gallery-lock');
    setLightboxOpen(true);
    lbClose?.focus();
    playIn();
    return true;
  }

  /** M7: moves the carousel and the lightbox one photo; the image enters from the direction of travel. */
  function stepLightbox(dir: 1 | -1): void {
    if (!dialog || !dialog.hasAttribute('open') || closing || n < 2) return;
    goTo(current + dir, 'button');
    dialog.setAttribute('data-dir', String(dir));
    fillLightbox(current);
    const t = readTokens(dialog);
    stepAnim?.cancel();
    stepAnim = animateEl(
      lbImg,
      [
        { opacity: 0, transform: `translateX(${dir * t.stepPx}px)` },
        { opacity: 1, transform: 'translateX(0px)' },
      ],
      t.stepMs,
      t.stepEase,
    );
  }

  /** A link opens the lightbox on its photo; modified clicks and no-dialog browsers keep the link. */
  const onLinkClick = (e: MouseEvent, idx: number): void => {
    if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    if (!canModal()) return;
    e.preventDefault();
    openAt(idx);
  };
  const linkHandlers = links.map((_, i) => (e: MouseEvent) => onLinkClick(e, i));

  /** Centre tap (from the pointer release). Without a dialog the link navigates to the image. */
  function requestOpen(idx: number): void {
    if (!openAt(idx)) {
      const href = links[idx]?.getAttribute('href');
      if (href) w?.location?.assign(href);
    }
    hooks.onOpenRequest?.(idx);
  }

  const onLbCancel = (e: Event): void => {
    e.preventDefault(); // Esc: play the close motion first, then close()
    closeDialog();
  };
  const onLbNativeClose = (): void => {
    if (dialog && !dialog.hasAttribute('open')) unlock();
  };
  const onLbKey = (e: KeyboardEvent): void => {
    if (e.key === 'Tab' && dialog) {
      // showModal makes the page inert, but Tab would still leave the dialog from its last button: wrap at the edges (ui.md W2).
      const buttons = Array.from(dialog.querySelectorAll<HTMLElement>('button')).filter((b) => !b.hidden);
      const first = buttons[0];
      const last = buttons[buttons.length - 1];
      if (!first || !last) return;
      const active = dialog.ownerDocument.activeElement;
      if (e.shiftKey && (active === first || !dialog.contains(active))) {
        e.preventDefault();
        last.focus();
      } else if (!e.shiftKey && (active === last || !dialog.contains(active))) {
        e.preventDefault();
        first.focus();
      }
      return;
    }
    if (e.key === 'ArrowLeft') {
      e.preventDefault();
      stepLightbox(-1);
    } else if (e.key === 'ArrowRight') {
      e.preventDefault();
      stepLightbox(1);
    }
  };
  const onLbDown = (e: PointerEvent): void => {
    lbMoved = false;
    lbStart = { x: e.clientX, y: e.clientY };
  };
  const onLbUp = (e: PointerEvent): void => {
    if (!lbStart) return;
    const dx = e.clientX - lbStart.x;
    const dy = e.clientY - lbStart.y;
    lbStart = undefined;
    if (Math.abs(dx) > TAP_MAX_PX || Math.abs(dy) > TAP_MAX_PX) lbMoved = true;
    const intent = swipeIntent(dx, dy);
    if (intent !== 0) stepLightbox(intent);
  };
  const onLbPointerCancel = (): void => {
    lbStart = undefined;
  };
  /** Close button, prev/next, and a backdrop click; the click that ends a swipe is ignored. */
  const onLbClick = (e: MouseEvent): void => {
    if (lbMoved) {
      lbMoved = false;
      return;
    }
    const t = e.target as Element | null;
    if (t?.closest('.gallery__lb-close')) closeDialog();
    else if (t?.closest('.gallery__lb-prev')) stepLightbox(-1);
    else if (t?.closest('.gallery__lb-next')) stepLightbox(1);
    else if (t === dialog) closeDialog();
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
  links.forEach((link, i) => link?.addEventListener('click', linkHandlers[i]));
  if (dialog) {
    dialog.addEventListener('cancel', onLbCancel);
    dialog.addEventListener('close', onLbNativeClose);
    dialog.addEventListener('keydown', onLbKey);
    dialog.addEventListener('click', onLbClick);
    dialog.addEventListener('pointerdown', onLbDown);
    dialog.addEventListener('pointerup', onLbUp);
    dialog.addEventListener('pointercancel', onLbPointerCancel);
  }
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
    links.forEach((link, i) => link?.removeEventListener('click', linkHandlers[i]));
    if (dialog) {
      dialog.removeEventListener('cancel', onLbCancel);
      dialog.removeEventListener('close', onLbNativeClose);
      dialog.removeEventListener('keydown', onLbKey);
      dialog.removeEventListener('click', onLbClick);
      dialog.removeEventListener('pointerdown', onLbDown);
      dialog.removeEventListener('pointerup', onLbUp);
      dialog.removeEventListener('pointercancel', onLbPointerCancel);
    }
    closing = false;
    closeId++;
    [...openAnims, ...closeAnims].forEach((a) => a.cancel());
    openAnims = [];
    closeAnims = [];
    stepAnim?.cancel();
    if (dialog?.hasAttribute('open')) dialog.close();
    htmlEl.classList.remove('gallery-lock');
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
