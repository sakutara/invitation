import { describe, it, expect } from 'vitest';
import { JSDOM } from 'jsdom';
import { gallerySlideshow } from '../../src/frontend/templates/gallery.partials';
import type { PhotoRecord } from '../../src/shared/types';

const photo = (id: string, caption = `Ảnh ${id}`, portrait = false): PhotoRecord => ({
  id,
  caption,
  placement: 'gallery',
  sortOrder: 0,
  focalPoint: null,
  variants: (['sm', 'md', 'lg', 'fhd'] as const).flatMap((tier) =>
    (['webp', 'jpg'] as const).map((format) => {
      const width = { sm: 640, md: 1024, lg: 1440, fhd: 1920 }[tier];
      const height = portrait ? Math.round(width * 1.5) : Math.round(width / 1.5);
      return { tier, format, width, height, src: `assets/images/${id}/${id}-${tier}.${format}` };
    }),
  ),
});

const render = (photos: PhotoRecord[]) => {
  const doc = new JSDOM(`<!doctype html><body><div id="gallery">${gallerySlideshow(photos)}</div></body>`).window.document;
  return doc;
};

const make = (n: number) => Array.from({ length: n }, (_, i) => photo(`p${i + 1}`, i === 2 ? 'Lễ ăn hỏi' : `Ảnh p${i + 1}`));

describe('gallery markup partial (gallery-3d-slideshow section 2)', () => {
  it('gallery.layout.render — N photos become one carousel with N labelled slides', () => {
    const doc = render(make(7));
    const section = doc.querySelectorAll('#gallery > section.gallery');
    expect(section).toHaveLength(1);
    const root = section[0];
    expect(root.getAttribute('aria-roledescription')).toBe('carousel');
    expect(root.getAttribute('aria-label')).toBe('Album ảnh cưới');
    expect(root.getAttribute('data-count')).toBe('7');
    expect(root.querySelector('.gallery__stage')).not.toBeNull();

    const slides = root.querySelectorAll('.gallery__item');
    expect(slides).toHaveLength(7);
    slides.forEach((s, i) => {
      expect(s.tagName).toBe('FIGURE');
      expect(s.getAttribute('role')).toBe('group');
      expect(s.getAttribute('aria-roledescription')).toBe('slide');
      expect(s.getAttribute('aria-label')).toBe(`Ảnh ${i + 1} / 7`);
      expect(s.getAttribute('data-index')).toBe(String(i));
    });
    expect(slides[2].querySelector('figcaption')!.textContent).toBe('Lễ ăn hỏi');
  });

  it('gallery.layout.render — prints carry the stored ratio, links open the lg jpg, no data-scroll-progress', () => {
    const photos = [photo('land'), photo('port', 'Dọc', true)];
    const doc = render(photos);
    const prints = doc.querySelectorAll<HTMLElement>('.gallery__print');
    expect(prints).toHaveLength(2);
    expect(prints[0].getAttribute('style')).toContain('aspect-ratio: 640 / 427');
    expect(prints[1].getAttribute('style')).toContain('aspect-ratio: 640 / 960');
    const links = doc.querySelectorAll<HTMLAnchorElement>('a.gallery__open');
    expect(links[0].getAttribute('href')).toBe('assets/images/land/land-lg.jpg');
    expect(links[1].getAttribute('href')).toBe('assets/images/port/port-lg.jpg');
    expect(doc.querySelectorAll('.gallery__item')[1].classList.contains('gallery__item--portrait')).toBe(true);
    expect(doc.querySelector('[data-scroll-progress]')).toBeNull();
    expect(doc.querySelector('.gallery [data-scroll-span]')).toBeNull();
  });

  it('gallery.layout.render — controls are hidden with labelled buttons, status is a live region, lightbox is a labelled dialog', () => {
    const doc = render(make(3));
    const controls = doc.querySelector('.gallery__controls')!;
    expect(controls.hasAttribute('hidden')).toBe(true);
    expect(controls.querySelector('[data-gallery-prev]')!.getAttribute('aria-label')).toBe('Ảnh trước');
    expect(controls.querySelector('[data-gallery-next]')!.getAttribute('aria-label')).toBe('Ảnh tiếp theo');
    expect(controls.querySelectorAll('button.gallery__btn')).toHaveLength(2);
    controls.querySelectorAll('button').forEach((b) => expect(b.getAttribute('type')).toBe('button'));

    const status = doc.querySelector('.gallery__status')!;
    expect(status.classList.contains('visually-hidden')).toBe(true);
    expect(status.getAttribute('aria-live')).toBe('off');
    expect(status.getAttribute('aria-atomic')).toBe('true');

    const dialog = doc.querySelector('dialog.gallery__lightbox')!;
    expect(dialog).not.toBeNull();
    expect(dialog.getAttribute('aria-label')).toBe('Xem ảnh lớn');
    expect(dialog.querySelector('.gallery__lb-close')!.getAttribute('aria-label')).toBe('Đóng');
    expect(dialog.querySelector('.gallery__lb-prev')!.getAttribute('aria-label')).toBe('Ảnh trước');
    expect(dialog.querySelector('.gallery__lb-next')!.getAttribute('aria-label')).toBe('Ảnh tiếp theo');
    expect(dialog.querySelector('.gallery__lb-figure img')).not.toBeNull();
    expect(dialog.querySelector('.gallery__lb-count')).not.toBeNull();
  });

  it('gallery.layout.render — inline SVG icons (no icon font, no images) inside controls', () => {
    const doc = render(make(3));
    const svgs = doc.querySelectorAll('.gallery__controls svg, dialog.gallery__lightbox svg');
    expect(svgs.length).toBeGreaterThanOrEqual(4);
    svgs.forEach((svg) => {
      expect(svg.getAttribute('viewBox')).toBe('0 0 24 24');
      expect(svg.getAttribute('aria-hidden')).toBe('true');
      expect(svg.getAttribute('stroke')).toBe('currentColor');
    });
  });

  it('gallery.a11y.roving — exactly one tab stop; non-current slides hidden from AT', () => {
    const doc = render(make(5));
    const opens = [...doc.querySelectorAll<HTMLAnchorElement>('a.gallery__open')];
    expect(opens.filter((a) => a.getAttribute('tabindex') === '0')).toHaveLength(1);
    expect(opens[0].getAttribute('tabindex')).toBe('0');
    opens.slice(1).forEach((a) => expect(a.getAttribute('tabindex')).toBe('-1'));
    expect(opens[0].getAttribute('aria-label')).toBe('Xem ảnh lớn: Ảnh p1');

    const slides = [...doc.querySelectorAll('.gallery__item')];
    expect(slides[0].getAttribute('aria-hidden')).not.toBe('true');
    slides.slice(1).forEach((s) => expect(s.getAttribute('aria-hidden')).toBe('true'));
  });

  it('gallery.layout.empty — 0 photos render only the empty state, no carousel', () => {
    const doc = render([]);
    const empty = doc.querySelector('.gallery__empty')!;
    expect(empty).not.toBeNull();
    expect(empty.textContent).toBe('Album ảnh cưới sẽ sớm được cập nhật.');
    expect(doc.querySelector('section.gallery')).toBeNull();
    expect(doc.querySelector('.gallery__item')).toBeNull();
  });

  it('gallery.layout.single — 1 photo is a centred carousel with hidden controls and no autoplay hooks', () => {
    const doc = render(make(1));
    const root = doc.querySelector('section.gallery')!;
    expect(root.getAttribute('data-count')).toBe('1');
    expect(doc.querySelectorAll('.gallery__item')).toHaveLength(1);
    expect(doc.querySelector('.gallery__controls')!.hasAttribute('hidden')).toBe(true);
    expect(doc.querySelector('.gallery__empty')).toBeNull();
    expect(root.hasAttribute('data-autoplay')).toBe(false);
    expect(doc.querySelector('[data-autoplay], [data-interval]')).toBeNull();
    expect(doc.querySelector('a.gallery__open')!.getAttribute('href')).toBe('assets/images/p1/p1-lg.jpg');
  });

  it('gallery.layout.nojs — without JS every photo is a link to the image and controls stay hidden', () => {
    const doc = render(make(4));
    const opens = [...doc.querySelectorAll<HTMLAnchorElement>('a.gallery__open')];
    expect(opens).toHaveLength(4);
    opens.forEach((a, i) => expect(a.getAttribute('href')).toBe(`assets/images/p${i + 1}/p${i + 1}-lg.jpg`));
    expect(doc.querySelector('.gallery__controls')!.hasAttribute('hidden')).toBe(true);
    expect(doc.querySelectorAll('script')).toHaveLength(0);
  });

  it('gallery.autoplay.no-toggle — no Pause/Play control is rendered', () => {
    const doc = render(make(5));
    const labels = [...doc.querySelectorAll('button')].map((b) => `${b.getAttribute('aria-label') ?? ''} ${b.textContent ?? ''}`);
    expect(labels.length).toBeGreaterThan(0);
    for (const l of labels) expect(l).not.toMatch(/tạm dừng|phát|pause|play/i);
    expect(doc.querySelector('[data-gallery-pause], [data-gallery-play], [data-gallery-toggle]')).toBeNull();
  });

  it('escapes captions into attributes and text', () => {
    const doc = render([photo('x', '"><script>alert(1)</script>')]);
    expect(doc.querySelector('script')).toBeNull();
    expect(doc.querySelector('.gallery__open')!.getAttribute('aria-label')).toContain('"><script>');
  });
});
