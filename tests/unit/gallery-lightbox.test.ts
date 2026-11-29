// @vitest-environment jsdom
import { describe, it, expect, afterEach, beforeEach, vi } from 'vitest';
import { gallerySlideshow } from '../../src/frontend/templates/gallery.partials';
import { initGallery } from '../../src/frontend/scripts/gallery';
import type { PhotoRecord } from '../../src/shared/types';

const photo = (id: string, caption: string): PhotoRecord => ({
  id,
  caption,
  placement: 'gallery',
  sortOrder: 0,
  focalPoint: null,
  variants: (['sm', 'md', 'lg', 'fhd'] as const).flatMap((tier) =>
    (['webp', 'jpg'] as const).map((format) => {
      const width = { sm: 640, md: 1024, lg: 1440, fhd: 1920 }[tier];
      const height = Math.round(width / 1.5);
      return { tier, format, width, height, src: `assets/images/${id}/${id}-${tier}.${format}` };
    }),
  ),
});

const make = (n: number) =>
  Array.from({ length: n }, (_, i) => photo(`p${i + 1}`, i === 2 ? 'Lễ ăn hỏi' : `Ảnh ${i + 1}`));

/** Token values as the browser resolves them (`var()` already substituted). */
const FULL_TOKENS: Record<string, string> = {
  '--lb-in-dur': '300ms',
  '--lb-in-ease': 'cubic-bezier(0, 0, 0.2, 1)',
  '--lb-in-scale': '0.94',
  '--lb-out-dur': '200ms',
  '--lb-out-ease': 'cubic-bezier(0.4, 0, 1, 1)',
  '--lb-out-scale': '0.97',
  '--lb-step-dist': '16px',
  '--lb-step-dur': '200ms',
  '--lb-step-ease': 'cubic-bezier(0, 0, 0.2, 1)',
};

const REDUCED_TOKENS: Record<string, string> = {
  ...FULL_TOKENS,
  '--lb-in-dur': '150ms',
  '--lb-in-scale': '1',
  '--lb-out-dur': '150ms',
  '--lb-out-scale': '1',
  '--lb-step-dist': '0px',
  '--lb-step-dur': '150ms',
};

interface AnimCall {
  el: Element;
  frames: Keyframe[];
  opts: KeyframeAnimationOptions;
  anim: FakeAnim;
}
interface FakeAnim {
  playState: string;
  finished: Promise<unknown>;
  reverse: ReturnType<typeof vi.fn>;
  cancel: ReturnType<typeof vi.fn>;
}

let animCalls: AnimCall[] = [];
let fakeAnims: FakeAnim[] = [];

function fakeAnim(): FakeAnim {
  const a: FakeAnim = {
    playState: 'running',
    finished: Promise.resolve(),
    reverse: vi.fn(),
    cancel: vi.fn(),
  };
  fakeAnims.push(a);
  return a;
}

/** Simulates the browser finishing every running Web Animation. */
const finishAnims = () => fakeAnims.forEach((a) => (a.playState = 'finished'));
const flush = () => new Promise<void>((r) => setTimeout(r, 0));

function setTokens(tokens: Record<string, string>): void {
  vi.spyOn(window, 'getComputedStyle').mockImplementation(
    () => ({ getPropertyValue: (name: string) => tokens[name] ?? '' }) as unknown as CSSStyleDeclaration,
  );
}

function polyfillDialog(): void {
  const probe = document.createElement('dialog') as HTMLDialogElement;
  if (typeof probe.showModal === 'function') return;
  Object.assign(HTMLElement.prototype, {
    showModal(this: HTMLElement) {
      this.setAttribute('open', '');
    },
    close(this: HTMLElement) {
      if (!this.hasAttribute('open')) return;
      this.removeAttribute('open');
      this.dispatchEvent(new Event('close'));
    },
  });
}

interface FakeWin {
  win: Window;
}

function fakeWin(): FakeWin {
  const mql = { matches: false, addEventListener: () => {}, removeEventListener: () => {} };
  const win = {
    matchMedia: () => mql,
    requestAnimationFrame: () => 0,
    cancelAnimationFrame: () => {},
  } as unknown as Window;
  return { win };
}

function pointer(type: string, x: number, y: number, id = 1): MouseEvent {
  return Object.assign(
    new MouseEvent(type, { bubbles: true, cancelable: true, clientX: x, clientY: y, button: 0 }),
    { pointerId: id },
  );
}

const stage = () => document.querySelector<HTMLElement>('.gallery__stage')!;
const slides = () => Array.from(document.querySelectorAll<HTMLElement>('.gallery__item'));
const links = () => Array.from(document.querySelectorAll<HTMLElement>('.gallery__open'));
const current = () => slides().findIndex((s) => s.getAttribute('aria-hidden') === null);
const dialog = () => document.querySelector<HTMLDialogElement>('dialog.gallery__lightbox')!;
const isOpen = () => dialog().hasAttribute('open');
const count = () => document.querySelector('.gallery__lb-count')!.textContent;
const btn = (sel: string) => document.querySelector<HTMLButtonElement>(sel)!;
const press = (el: Element, key: string) =>
  el.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true }));
const clickOn = (el: Element): MouseEvent => {
  const c = new MouseEvent('click', { bubbles: true, cancelable: true });
  el.dispatchEvent(c);
  return c;
};
const callsOn = (el: Element | null) => animCalls.filter((c) => c.el === el);
const figure = () => document.querySelector('.gallery__lb-figure')!;
const lbImg = () => document.querySelector<HTMLImageElement>('.gallery__lb-img img')!;

let cleanupFn: (() => void) | undefined;
let showSpy: ReturnType<typeof vi.spyOn> | undefined;

function mount(n: number, hooks: { onOpenRequest?: (index: number) => void } = {}) {
  document.body.innerHTML = gallerySlideshow(make(n));
  const fw = fakeWin();
  cleanupFn = initGallery(document, fw.win, hooks)!;
  showSpy = vi.spyOn(dialog(), 'showModal');
  return cleanupFn;
}

beforeEach(() => {
  polyfillDialog();
  animCalls = [];
  fakeAnims = [];
  setTokens(FULL_TOKENS);
  Element.prototype.animate = function (this: Element, frames: Keyframe[] | PropertyIndexedKeyframes, opts?: number | KeyframeAnimationOptions) {
    const anim = fakeAnim();
    animCalls.push({
      el: this,
      frames: frames as Keyframe[],
      opts: (typeof opts === 'number' ? { duration: opts } : opts ?? {}) as KeyframeAnimationOptions,
      anim,
    });
    return anim as unknown as Animation;
  };
});

afterEach(() => {
  cleanupFn?.();
  cleanupFn = undefined;
  document.body.innerHTML = '';
  document.documentElement.classList.remove('gallery-lock');
  vi.restoreAllMocks();
  Reflect.deleteProperty(Element.prototype, 'animate');
});

describe('gallery.lightbox.open: link click, Enter and centre tap open the photo once', () => {
  it('gallery.lightbox.open: a link click is prevented and opens the dialog once', () => {
    mount(7);
    const c = clickOn(links()[0]);
    expect(c.defaultPrevented).toBe(true);
    expect(isOpen()).toBe(true);
    expect(showSpy!.mock.calls.length).toBe(1);
  });

  it('gallery.lightbox.open: Enter on the current link (a click activation) opens once', () => {
    mount(7);
    press(links()[0], 'Enter');
    clickOn(links()[0]);
    expect(isOpen()).toBe(true);
    expect(showSpy!.mock.calls.length).toBe(1);
  });

  it('gallery.lightbox.open: a centre tap opens once and its follow-up click is swallowed', () => {
    const onOpenRequest = vi.fn();
    mount(7, { onOpenRequest });
    links()[0].dispatchEvent(pointer('pointerdown', 300, 100));
    stage().dispatchEvent(pointer('pointerup', 300, 100));
    expect(isOpen()).toBe(true);
    expect(onOpenRequest).toHaveBeenCalledWith(0);
    expect(clickOn(links()[0]).defaultPrevented).toBe(true);
    expect(showSpy!.mock.calls.length).toBe(1);
  });

  it('gallery.lightbox.open: without showModal the link is not intercepted and navigates', () => {
    mount(7);
    Object.defineProperty(dialog(), 'showModal', { value: undefined, configurable: true });
    expect(clickOn(links()[0]).defaultPrevented).toBe(false);
    expect(isOpen()).toBe(false);
  });

  it('gallery.lightbox.open: a modified click (new tab) is left to the browser', () => {
    mount(7);
    const c = new MouseEvent('click', { bubbles: true, cancelable: true, ctrlKey: true });
    links()[0].dispatchEvent(c);
    expect(c.defaultPrevented).toBe(false);
    expect(isOpen()).toBe(false);
  });

  it('gallery.lightbox.open: the page behind is locked while the dialog is open', () => {
    mount(7);
    clickOn(links()[0]);
    expect(document.documentElement.classList.contains('gallery-lock')).toBe(true);
  });

  it('gallery.lightbox.open: the image is filled from the slide srcsets with sizes 100vw', () => {
    mount(7);
    clickOn(links()[0]);
    const slideImg = document.querySelector<HTMLImageElement>('.gallery__print img')!;
    const slideSource = document.querySelector<HTMLSourceElement>('.gallery__print source')!;
    expect(lbImg().getAttribute('src')).toBe(slideImg.getAttribute('src'));
    expect(lbImg().getAttribute('srcset')).toBe(slideImg.getAttribute('srcset'));
    expect(lbImg().getAttribute('sizes')).toBe('100vw');
    expect(document.querySelector('.gallery__lb-img source')!.getAttribute('srcset')).toBe(slideSource.getAttribute('srcset'));
    expect(document.querySelector('.gallery__lb-img source')!.getAttribute('sizes')).toBe('100vw');
  });

  it('gallery.lightbox.open: counter and caption show the opened photo and focus moves to Đóng', () => {
    mount(7);
    btn('[data-gallery-next]').click();
    btn('[data-gallery-next]').click();
    clickOn(links()[2]);
    expect(count()).toBe('3 / 7');
    expect(document.querySelector('.gallery__lb-caption')!.textContent).toBe('Lễ ăn hỏi');
    expect(document.activeElement).toBe(document.querySelector('.gallery__lb-close'));
  });
});

describe('gallery.lightbox.nav: prev/next move the lightbox and the carousel', () => {
  it('gallery.lightbox.nav: ArrowRight inside the lightbox on photo 3 shows photo 4 and the carousel follows', () => {
    mount(7);
    btn('[data-gallery-next]').click();
    btn('[data-gallery-next]').click();
    clickOn(links()[2]);
    press(dialog(), 'ArrowRight');
    expect(count()).toBe('4 / 7');
    expect(current()).toBe(3);
    expect(dialog().getAttribute('data-dir')).toBe('1');
  });

  it('gallery.lightbox.nav: the next button and ArrowLeft move back and wrap at the first photo', () => {
    mount(7);
    clickOn(links()[0]);
    document.querySelector<HTMLButtonElement>('.gallery__lb-prev')!.click();
    expect(count()).toBe('7 / 7');
    expect(current()).toBe(6);
    press(dialog(), 'ArrowLeft');
    expect(count()).toBe('6 / 7');
    expect(dialog().getAttribute('data-dir')).toBe('-1');
  });

  it('gallery.lightbox.nav: a left swipe inside the lightbox shows the next photo', () => {
    mount(7);
    clickOn(links()[0]);
    dialog().dispatchEvent(pointer('pointerdown', 200, 300));
    dialog().dispatchEvent(pointer('pointerup', 140, 300));
    expect(count()).toBe('2 / 7');
    expect(current()).toBe(1);
  });

  it('gallery.lightbox.nav: the click that ends a swipe does not close the dialog', () => {
    mount(7);
    clickOn(links()[0]);
    dialog().dispatchEvent(pointer('pointerdown', 200, 300));
    dialog().dispatchEvent(pointer('pointerup', 140, 300));
    dialog().dispatchEvent(new MouseEvent('click', { bubbles: true }));
    expect(isOpen()).toBe(true);
  });
});

describe('gallery.lightbox.close: Esc, close button and backdrop close and restore focus', () => {
  it('gallery.lightbox.close: Esc plays the close motion, then closes, keeps photo 4 current and focuses its link', async () => {
    mount(7);
    clickOn(links()[0]);
    press(dialog(), 'ArrowRight');
    press(dialog(), 'ArrowRight');
    finishAnims();
    const esc = new Event('cancel', { cancelable: true });
    dialog().dispatchEvent(esc);
    expect(esc.defaultPrevented).toBe(true);
    expect(isOpen()).toBe(true);
    await flush();
    expect(isOpen()).toBe(false);
    expect(current()).toBe(2);
    expect(document.activeElement).toBe(links()[2]);
    expect(document.documentElement.classList.contains('gallery-lock')).toBe(false);
  });

  it('gallery.lightbox.close: the close button closes the dialog', async () => {
    mount(7);
    clickOn(links()[0]);
    finishAnims();
    btn('.gallery__lb-close').click();
    await flush();
    expect(isOpen()).toBe(false);
  });

  it('gallery.lightbox.close: a click on the backdrop closes the dialog', async () => {
    mount(7);
    clickOn(links()[0]);
    finishAnims();
    dialog().dispatchEvent(new MouseEvent('click', { bubbles: true }));
    await flush();
    expect(isOpen()).toBe(false);
  });

  it('gallery.lightbox.close: reopening while the close motion runs cancels the close', async () => {
    mount(7);
    clickOn(links()[0]);
    finishAnims();
    btn('.gallery__lb-close').click();
    clickOn(links()[0]);
    await flush();
    expect(isOpen()).toBe(true);
  });
});

describe('ui.gallery.motion.m5-m6: lightbox open and close motion', () => {
  it('ui.gallery.motion.m5-m6: open animates the figure scale .94→1 and opacity for --dur-slow with --ease-out', () => {
    mount(7);
    clickOn(links()[0]);
    const fig = callsOn(figure());
    expect(fig.length).toBe(1);
    expect(fig[0].frames[0]).toMatchObject({ opacity: 0, transform: 'scale(0.94)' });
    expect(fig[0].frames[1]).toMatchObject({ opacity: 1, transform: 'scale(1)' });
    expect(fig[0].opts.duration).toBe(300);
    expect(fig[0].opts.easing).toBe('cubic-bezier(0, 0, 0.2, 1)');
  });

  it('ui.gallery.motion.m5-m6: the backdrop fades in for --dur-slow', () => {
    mount(7);
    clickOn(links()[0]);
    const bd = animCalls.find((c) => c.el === dialog() && c.opts.pseudoElement === '::backdrop');
    expect(bd).toBeDefined();
    expect(bd!.frames[1]).toMatchObject({ opacity: 1 });
    expect(bd!.opts.duration).toBe(300);
  });

  it('ui.gallery.motion.m5-m6: close animates the figure scale 1→.97 and opacity for --dur-base with --ease-in before closing', async () => {
    mount(7);
    clickOn(links()[0]);
    finishAnims();
    animCalls = [];
    dialog().dispatchEvent(new Event('cancel', { cancelable: true }));
    const fig = callsOn(figure());
    expect(fig.length).toBe(1);
    expect(fig[0].frames[1]).toMatchObject({ opacity: 0, transform: 'scale(0.97)' });
    expect(fig[0].opts.duration).toBe(200);
    expect(fig[0].opts.easing).toBe('cubic-bezier(0.4, 0, 1, 1)');
    expect(isOpen()).toBe(true);
    await flush();
    expect(isOpen()).toBe(false);
  });

  it('ui.gallery.motion.m5-m6: reduced motion uses --dur-fast and no scale', () => {
    setTokens(REDUCED_TOKENS);
    mount(7);
    clickOn(links()[0]);
    const fig = callsOn(figure());
    expect(fig[0].opts.duration).toBe(150);
    expect(fig[0].frames[0]).toMatchObject({ transform: 'scale(1)' });
    expect(fig[0].frames[1]).toMatchObject({ transform: 'scale(1)' });
  });
});

describe('ui.gallery.motion.m7: lightbox photo change', () => {
  it('ui.gallery.motion.m7: a step forward enters from +16px with opacity 0→1 for --dur-base with --ease-out', () => {
    mount(7);
    clickOn(links()[0]);
    animCalls = [];
    press(dialog(), 'ArrowRight');
    const img = callsOn(lbImg());
    expect(img.length).toBe(1);
    expect(img[0].frames[0]).toMatchObject({ opacity: 0, transform: 'translateX(16px)' });
    expect(img[0].frames[1]).toMatchObject({ opacity: 1, transform: 'translateX(0px)' });
    expect(img[0].opts.duration).toBe(200);
    expect(img[0].opts.easing).toBe('cubic-bezier(0, 0, 0.2, 1)');
  });

  it('ui.gallery.motion.m7: a step back enters from -16px', () => {
    mount(7);
    clickOn(links()[0]);
    animCalls = [];
    press(dialog(), 'ArrowLeft');
    expect(callsOn(lbImg())[0].frames[0]).toMatchObject({ transform: 'translateX(-16px)' });
  });

  it('ui.gallery.motion.m7: reduced motion is opacity only at --dur-fast', () => {
    setTokens(REDUCED_TOKENS);
    mount(7);
    clickOn(links()[0]);
    animCalls = [];
    press(dialog(), 'ArrowRight');
    const img = callsOn(lbImg());
    expect(img[0].frames[0]).toMatchObject({ opacity: 0, transform: 'translateX(0px)' });
    expect(img[0].frames[1]).toMatchObject({ opacity: 1, transform: 'translateX(0px)' });
    expect(img[0].opts.duration).toBe(150);
  });
});
