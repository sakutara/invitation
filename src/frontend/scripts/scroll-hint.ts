/**
 * Small bouncing arrow in the bottom-right corner: "there is more below". Hidden once the end of the page is
 * reached (or the page does not scroll) and shown again when the guest scrolls back up. Decorative only.
 */

/** Distance from the bottom (px) that already counts as the end: absorbs fractional scroll positions. */
export const END_TOLERANCE = 8;

export const hasMoreBelow = (scrollY: number, viewportHeight: number, pageHeight: number): boolean =>
  pageHeight - viewportHeight - scrollY > END_TOLERANCE;

const ARROW = '<svg viewBox="0 0 24 24" focusable="false"><path d="M7 6l5 5 5-5"/><path d="M7 13l5 5 5-5"/></svg>';

export function initScrollHint(doc: Document = document, win: Window = window): () => void {
  const hint = doc.createElement('div');
  hint.className = 'scroll-hint';
  hint.setAttribute('aria-hidden', 'true');
  hint.innerHTML = ARROW;
  doc.body.appendChild(hint);

  let frame = 0;
  /** Cached page height: scroll frames read no layout. */
  let pageHeight = 0;
  const update = () => {
    frame = 0;
    hint.classList.toggle('is-hidden', !hasMoreBelow(win.scrollY, win.innerHeight, pageHeight));
  };
  const schedule = () => {
    if (!frame) frame = win.requestAnimationFrame(update);
  };
  const measure = () => {
    pageHeight = doc.documentElement.scrollHeight;
    schedule();
  };
  const RO = (win as Window & { ResizeObserver?: typeof ResizeObserver }).ResizeObserver;
  const ro = typeof RO === 'function' ? new RO(measure) : null;
  ro?.observe(doc.body);
  win.addEventListener('scroll', schedule, { passive: true });
  win.addEventListener('resize', measure, { passive: true });
  win.addEventListener('load', measure);
  pageHeight = doc.documentElement.scrollHeight;
  update();

  return () => {
    win.removeEventListener('scroll', schedule);
    win.removeEventListener('resize', measure);
    win.removeEventListener('load', measure);
    ro?.disconnect();
    if (frame) win.cancelAnimationFrame(frame);
    hint.remove();
  };
}
