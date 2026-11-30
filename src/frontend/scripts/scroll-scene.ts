/**
 * Scroll-linked progress for the envelope pages:
 * - [data-scroll-scene]: a tall section with a sticky stage. Its progress (0 at the top, 1 when the stage
 *   un-sticks) is split into overlapping phases, each written as a CSS variable (--cover, --flap, --rise, …) on the
 *   elements that consume it (PHASE_CONSUMERS); the scene root gets only the is-open/is-done classes (a variable written on the root would restyle the whole page).
 * - [data-scroll-progress]: any element; --sp goes 0 -> 1 while its top travels from the viewport bottom
 *   up by `data-scroll-span` viewport heights (default 0.7). Drives entrances, the calendar heart, etc.
 * Every value is a pure function of the scroll position, written in the same frame (no easing, no lag).
 * Reduced motion pins everything to 1.
 */

export const clamp01 = (n: number) => (n < 0 ? 0 : n > 1 ? 1 : n);
export const easeInOut = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
/** Gentler S-curve used for the scene phases (no long dead zones at either end). */
export const easeSine = (t: number) => 0.5 - Math.cos(Math.PI * t) / 2;

/** Envelope phases as [start, end] fractions of the scene progress. Neighbouring phases overlap, so motion never stops between them. */
export const ENVELOPE_PHASES: Record<string, [number, number]> = {
  cover: [0, 0.121], // closed envelope cover lifts away
  stage: [0.024, 0.158], // the open-able envelope settles in the middle
  flap: [0.121, 0.267], // flap swings open
  rise: [0.243, 0.461], // both sheets slide straight up, still lying sideways, until fully out of the envelope (which sinks)
  fan: [0.437, 0.655], // they turn upright and spread apart
  read: [0.631, 0.874], // they come forward to be read; 0.874..1 holds the final state
};

/**
 * Which elements inside a scene consume which phase variables (selector -> phases). Each listed element gets only
 * the phases it reads itself; a child of a listed element that holds the same variable inherits it (for example
 * `.env-sheet` reads --stage from the `.scene` that holds it, and `.vinyl__waves` reads --fan from `.vinyl`).
 * The scene root itself never gets phase variables. Keep in sync with the consumers in main.css.
 */
const MOVING = ['rise', 'fan', 'read'] as const;
export const PHASE_CONSUMERS: Record<string, readonly string[]> = {
  '.scene': ['stage', 'scene'],
  '.envelope-cover': ['cover'],
  '.envelope__flap': ['flap'],
  '.env-part': MOVING,
  '.env-sheet': MOVING,
  '.vinyl': MOVING,
  '.scene__floral': ['fan'],
  '.scene__blossom': ['read'],
};

/** Progress of a sticky scene: 0 when its top reaches the viewport top, 1 when its bottom reaches the viewport bottom. */
export function sceneProgress(top: number, height: number, viewportHeight: number): number {
  const travel = height - viewportHeight;
  if (travel <= 0) return top <= 0 ? 1 : 0;
  return clamp01(-top / travel) || 0;
}

export function phaseValues(progress: number, phases: Record<string, [number, number]> = ENVELOPE_PHASES): Record<string, number> {
  const out: Record<string, number> = {};
  for (const [name, [a, b]] of Object.entries(phases)) out[name] = easeSine(clamp01((progress - a) / (b - a)));
  return out;
}

/** Entry progress of an element (see header). */
export function entryProgress(top: number, viewportHeight: number, span = 0.7): number {
  return clamp01((viewportHeight - top) / (viewportHeight * span));
}

const round = (n: number) => Math.round(n * 1000) / 1000;

/**
 * True when the browser runs scroll-driven animations (`animation-timeline: view()`). Then main.css owns --sp of
 * [data-scroll-progress] while motion is not reduced, and this script writes no --sp (scenes stay on the JS path).
 */
export const supportsViewTimeline = (win: Window): boolean =>
  !!(win as Window & { CSS?: { supports?: (prop: string, value: string) => boolean } }).CSS?.supports?.('animation-timeline', 'view()');

export function initScrollScenes(root: ParentNode = document, win: Window = window): () => void {
  const scenes = Array.from(root.querySelectorAll<HTMLElement>('[data-scroll-scene]'));
  const tracked = Array.from(root.querySelectorAll<HTMLElement>('[data-scroll-progress]'));
  const mq = win.matchMedia?.('(prefers-reduced-motion: reduce)');
  let reduced = !!mq?.matches;
  const cssTimeline = supportsViewTimeline(win);
  /** --sp is written by JS only when the CSS timeline does not own it (no support, or reduced motion). */
  const jsTracks = () => !(cssTimeline && !reduced);
  let frame = 0;
  /** Last value written per element; CSS variables are written only when the value changes. */
  const written = new Map<HTMLElement, string>();
  /** Phase variables are written on the consumers (see PHASE_CONSUMERS), with the same change-only rule. */
  const writtenPhases = new Map<PhaseTarget, string>();
  interface PhaseTarget { el: HTMLElement; names: readonly string[] }
  /** Consumer elements per scene, found once: the DOM inside a scene does not change while scrolling. */
  const sceneTargets: PhaseTarget[][] = scenes.map((scene) =>
    Object.entries(PHASE_CONSUMERS).flatMap(([sel, names]) =>
      Array.from(scene.querySelectorAll<HTMLElement>(sel), (el) => ({ el, names })),
    ),
  );

  /** Cached page-space geometry (document coordinates), written only by measure(). */
  interface Geo { el: HTMLElement; pageTop: number; height: number; span: number }
  let sceneGeo: Geo[] = [];
  let trackedGeo: Geo[] = [];

  const scrollY = () => win.scrollY ?? win.pageYOffset ?? 0;

  /**
   * The only place that reads layout. Scene geometry is taken from the scene section itself (not a sticky
   * child), so its page top does not change while scrolling. All reads happen before any result is stored.
   */
  const measure = () => {
    const y = scrollY();
    const sceneRects = scenes.map((el) => el.getBoundingClientRect());
    const trackOn = jsTracks();
    const trackedRects = trackOn ? tracked.map((el) => el.getBoundingClientRect()) : [];
    sceneGeo = scenes.map((el, i) => ({ el, pageTop: sceneRects[i].top + y, height: sceneRects[i].height, span: 0 }));
    trackedGeo = trackOn
      ? tracked.map((el, i) => ({
          el,
          pageTop: trackedRects[i].top + y,
          height: trackedRects[i].height,
          span: Number(el.dataset.scrollSpan) || 0.7,
        }))
      : [];
  };

  /** Scene root: the open/done classes only (toggled when they change; no inline variables). */
  const writeScene = (scene: HTMLElement, p: number, v: Record<string, number>) => {
    const key = `${v.flap > 0.5}${p >= 0.999}`;
    if (written.get(scene) === key) return;
    written.set(scene, key);
    // The flap passes behind the sheets once it is edge-on (invisible switch).
    scene.classList.toggle('is-open', v.flap > 0.5);
    scene.classList.toggle('is-done', p >= 0.999);
  };

  /** Phase variables, each written only on the elements that consume it. */
  const writePhases = (targets: PhaseTarget[], v: Record<string, number>) => {
    for (const t of targets) {
      const { el, names } = t;
      const key = names.map((n) => String(round(v[n]))).join(' ');
      if (writtenPhases.get(t) === key) continue;
      writtenPhases.set(t, key);
      for (const n of names) el.style.setProperty(`--${n}`, String(round(v[n])));
    }
  };

  /** One frame: compute every value from cached geometry and scrollY, then write. No layout reads. */
  const update = () => {
    frame = 0;
    const vh = win.innerHeight;
    const y = scrollY();
    const sceneValues = sceneGeo.map((g) => (reduced ? 1 : sceneProgress(g.pageTop - y, g.height, vh)));
    const trackedValues = trackedGeo.map((g) => {
      const top = g.pageTop - y;
      if (top + g.height < -vh || top > vh * 2) return null;
      return reduced ? 1 : entryProgress(top, vh, g.span);
    });
    sceneGeo.forEach((g, i) => {
      const v = phaseValues(sceneValues[i]);
      writeScene(g.el, sceneValues[i], v);
      writePhases(sceneTargets[i] ?? [], { ...v, scene: sceneValues[i] });
    });
    trackedGeo.forEach((g, i) => {
      const v = trackedValues[i];
      if (v === null) return;
      const key = String(round(v));
      if (written.get(g.el) !== key) {
        written.set(g.el, key);
        g.el.style.setProperty('--sp', key);
      }
    });
  };
  const schedule = () => {
    if (!frame) frame = win.requestAnimationFrame(update);
  };
  const onResize = () => {
    measure();
    schedule();
  };
  const onMotion = (e: MediaQueryListEvent) => {
    reduced = e.matches;
    measure();
    // Motion switched off: the inline pin from the reduced state must not linger; the CSS animation owns --sp again.
    if (!jsTracks()) for (const el of tracked) { el.style.removeProperty('--sp'); written.delete(el); }
    schedule();
  };
  // Re-measure when the body changes size (late images, fonts, content); guarded for environments without it.
  const RO = (win as Window & { ResizeObserver?: typeof ResizeObserver }).ResizeObserver;
  const ro = typeof RO === 'function' ? new RO(onResize) : null;
  ro?.observe(win.document.body);

  win.addEventListener('scroll', schedule, { passive: true });
  win.addEventListener('resize', onResize, { passive: true });
  win.addEventListener('load', onResize);
  mq?.addEventListener?.('change', onMotion);
  // First paint: measure once, then write the current scroll position straight away (no entrance from 0 on reload mid-page).
  measure();
  update();

  return () => {
    win.removeEventListener('scroll', schedule);
    win.removeEventListener('resize', onResize);
    win.removeEventListener('load', onResize);
    mq?.removeEventListener?.('change', onMotion);
    ro?.disconnect();
    if (frame) win.cancelAnimationFrame(frame);
    frame = 0;
  };
}

/** Smooth-scrolls so the scene reaches the given progress (tap on the wax seal = open the envelope). */
export function scrollSceneTo(scene: HTMLElement, progress: number, win: Window = window): void {
  const r = scene.getBoundingClientRect();
  const travel = r.height - win.innerHeight;
  const behavior: ScrollBehavior = win.matchMedia?.('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth';
  win.scrollTo({ top: win.scrollY + r.top + travel * progress, behavior });
}
