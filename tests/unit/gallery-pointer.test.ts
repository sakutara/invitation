// @vitest-environment jsdom
import { describe, it, expect, afterEach, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { gallerySlideshow } from '../../src/frontend/templates/gallery.partials';
import { initGallery, dragValue } from '../../src/frontend/scripts/gallery';
import type { PhotoRecord } from '../../src/shared/types';

const css = readFileSync(join(process.cwd(), 'src/frontend/styles/gallery.css'), 'utf8');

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

const make = (n: number) => Array.from({ length: n }, (_, i) => photo(`p${i + 1}`, `Ảnh ${i + 1}`));

/** Window stub: matchMedia for the wide query plus a manually flushed requestAnimationFrame queue. */
function fakeWin(): { win: Window; frames: Array<() => void>; flush: () => void } {
  const frames: Array<() => void> = [];
  const mql = { matches: false, addEventListener: () => {}, removeEventListener: () => {} };
  const win = {
    matchMedia: () => mql,
    requestAnimationFrame: (f: () => void) => {
      frames.push(f);
      return frames.length;
    },
    cancelAnimationFrame: () => {},
  } as unknown as Window;
  return {
    win,
    frames,
    flush: () => {
      const run = frames.splice(0, frames.length);
      run.forEach((f) => f());
    },
  };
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

function swipe(from: number, to: number, dy = 0, target: Element = links()[current()]): void {
  target.dispatchEvent(pointer('pointerdown', from, 100));
  stage().dispatchEvent(pointer('pointermove', to, 100 + dy));
  stage().dispatchEvent(pointer('pointerup', to, 100 + dy));
}

function clickOn(el: Element): MouseEvent {
  const c = new MouseEvent('click', { bubbles: true, cancelable: true });
  el.dispatchEvent(c);
  return c;
}

let cleanupFn: (() => void) | undefined;
afterEach(() => {
  cleanupFn?.();
  cleanupFn = undefined;
  document.body.innerHTML = '';
});

function mount(n: number, hooks?: { onOpenRequest?: (index: number) => void }) {
  document.body.innerHTML = gallerySlideshow(make(n));
  const fw = fakeWin();
  cleanupFn = initGallery(document, fw.win, hooks);
  return fw;
}

describe('gallery.nav.swipe: horizontal swipe changes photo', () => {
  it('gallery.nav.swipe: a left drag of 60 px commits the next photo', () => {
    mount(7);
    swipe(200, 140);
    expect(current()).toBe(1);
    expect(stage().hasAttribute('data-dragging')).toBe(false);
  });

  it('gallery.nav.swipe: a right drag of 60 px commits the previous photo (wraps)', () => {
    mount(7);
    swipe(100, 160);
    expect(current()).toBe(6);
  });

  it('gallery.nav.swipe: a mostly vertical drag does not change the photo', () => {
    mount(7);
    swipe(200, 205, -80);
    expect(current()).toBe(0);
    expect(stage().hasAttribute('data-dragging')).toBe(false);
  });

  it('gallery.nav.swipe: a drag shorter than 40 px does not change the photo', () => {
    mount(7);
    swipe(200, 170);
    expect(current()).toBe(0);
  });

  it('gallery.nav.swipe: the click after a swipe is swallowed', () => {
    mount(7);
    swipe(200, 140);
    expect(clickOn(links()[1]).defaultPrevented).toBe(true);
  });
});

describe('gallery.nav.tap-neighbour: tap on a neighbour centres it', () => {
  it('gallery.nav.tap-neighbour: tapping the +1 neighbour makes it current and does not open', () => {
    const onOpenRequest = vi.fn();
    mount(7, { onOpenRequest });
    swipe(300, 300, 0, links()[1]);
    expect(current()).toBe(1);
    expect(onOpenRequest).not.toHaveBeenCalled();
  });

  it('gallery.nav.tap-neighbour: the click from a neighbour tap does not navigate to the large image', () => {
    mount(7);
    swipe(300, 300, 0, links()[1]);
    expect(clickOn(links()[1]).defaultPrevented).toBe(true);
  });

  it('gallery.nav.tap-neighbour: tapping the centre photo requests open via the hook and keeps the photo', () => {
    const onOpenRequest = vi.fn();
    mount(7, { onOpenRequest });
    swipe(300, 300, 0, links()[0]);
    expect(onOpenRequest).toHaveBeenCalledWith(0);
    expect(current()).toBe(0);
  });

  it('gallery.nav.tap-neighbour: a tap with movement above 8 px is not a tap', () => {
    const onOpenRequest = vi.fn();
    mount(7, { onOpenRequest });
    swipe(300, 300, 20, links()[0]);
    expect(onOpenRequest).not.toHaveBeenCalled();
    expect(current()).toBe(0);
  });
});

describe('ui.gallery.motion.m3: drag follow', () => {
  it('ui.gallery.motion.m3: dragValue follows 0.35 of dx and clamps to half a step', () => {
    expect(dragValue(100)).toBe('clamp(calc(var(--g-step) * -0.5), 35px, calc(var(--g-step) * 0.5))');
    expect(dragValue(-100)).toBe('clamp(calc(var(--g-step) * -0.5), -35px, calc(var(--g-step) * 0.5))');
    expect(dragValue(-10000)).toMatch(/^clamp\(calc\(var\(--g-step\) \* -0\.5\), -3500px,/);
  });

  it('ui.gallery.motion.m3: data-dragging is set while the pointer is down and removed on release', () => {
    mount(7);
    stage().dispatchEvent(pointer('pointerdown', 200, 100));
    expect(stage().getAttribute('data-dragging')).toBe('true');
    stage().dispatchEvent(pointer('pointerup', 200, 100));
    expect(stage().hasAttribute('data-dragging')).toBe(false);
  });

  it('ui.gallery.motion.m3: --drag is written once per frame, not on each move, and only as a write', () => {
    const fw = mount(7);
    stage().dispatchEvent(pointer('pointerdown', 200, 100));
    stage().dispatchEvent(pointer('pointermove', 190, 100));
    stage().dispatchEvent(pointer('pointermove', 180, 100));
    stage().dispatchEvent(pointer('pointermove', 170, 100));
    expect(fw.frames).toHaveLength(1);
    expect(stage().style.getPropertyValue('--drag')).toBe('');
    fw.flush();
    expect(stage().style.getPropertyValue('--drag')).toBe(dragValue(-30));
  });

  it('ui.gallery.motion.m3: a cancelled drag removes data-dragging, clears --drag and marks the release', () => {
    const fw = mount(7);
    stage().dispatchEvent(pointer('pointerdown', 200, 100));
    stage().dispatchEvent(pointer('pointermove', 180, 100));
    fw.flush();
    stage().dispatchEvent(pointer('pointercancel', 180, 100));
    expect(stage().hasAttribute('data-dragging')).toBe(false);
    expect(stage().style.getPropertyValue('--drag')).toBe('');
    expect(stage().getAttribute('data-release')).toBe('cancel');
    expect(current()).toBe(0);
  });

  it('ui.gallery.motion.m3: a pending frame after release does not write --drag again', () => {
    const fw = mount(7);
    stage().dispatchEvent(pointer('pointerdown', 200, 100));
    stage().dispatchEvent(pointer('pointermove', 180, 100));
    stage().dispatchEvent(pointer('pointerup', 180, 100));
    fw.flush();
    expect(stage().style.getPropertyValue('--drag')).toBe('');
  });

  it('ui.gallery.motion.m3: the stylesheet has no slide transition while dragging and pan-y on the stage', () => {
    expect(css).toMatch(/\.gallery__stage\[data-dragging\][^{]*\.gallery__item\s*\{[^}]*transition:\s*none/);
    expect(css).toMatch(/\.gallery__stage\s*\{[^}]*touch-action:\s*pan-y/);
  });

  it('ui.gallery.motion.m3: a cancelled release runs at --dur-base with --ease-out', () => {
    expect(css).toMatch(
      /\.gallery__stage\[data-release="cancel"\][^{]*\.gallery__item\s*\{[^}]*transition:[^}]*var\(--dur-base\)\s+var\(--ease-out\)/,
    );
  });
});
