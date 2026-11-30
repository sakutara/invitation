/**
 * Gallery carousel markup (openspec gallery-3d-slideshow design section 2, ui.md W1/W1a/W2).
 * Server-rendered; the coverflow geometry and behaviour are added by CSS (gallery.css) and JS (gallery.ts).
 */
import { escapeHtml } from '../../shared/html';
import type { PhotoRecord } from '../../shared/types';
import { picture, variant } from './partials';
import { tr } from '../../shared/i18n/index';

const ICON_ATTRS = 'viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"';

/** Icon drawings from ui.md "Icons" (chevron-left, chevron-right, close). */
const ICONS = {
  'chevron-left': '<path d="M15 5.5 8.5 12l6.5 6.5"/>',
  'chevron-right': '<path d="M9 5.5 15.5 12 9 18.5"/>',
  close: '<path d="M6.5 6.5l11 11M17.5 6.5l-11 11"/>',
} as const;

function icon(name: keyof typeof ICONS): string {
  return `<svg class="gallery__icon" ${ICON_ATTRS}>${ICONS[name]}</svg>`;
}

const PRINT_SIZES = '(max-width: 760px) 72vw, 30vw';

export function gallerySlideshow(photos: PhotoRecord[]): string {
  if (photos.length === 0) return `<p class="gallery__empty">${escapeHtml(tr('Album ảnh cưới sẽ sớm được cập nhật.'))}</p>`;

  const n = photos.length;
  const slides = photos
    .map((p, i) => {
      const k = i + 1;
      const sm = variant(p, 'sm');
      const lg = variant(p, 'lg');
      const portrait = sm ? sm.height > sm.width : false;
      const current = i === 0;
      const linkLabel = p.caption ? tr('Xem ảnh lớn: {caption}', { caption: p.caption }) : tr('Xem ảnh lớn {n}', { n: k });
      const printStyle = sm ? ` style="aspect-ratio: ${sm.width} / ${sm.height}; --ar: ${(sm.width / sm.height).toFixed(4)}"` : '';
      const img = picture(p, { sizes: PRINT_SIZES, lazy: !current });
      const href = lg ? escapeHtml(lg.src) : '';
      return `<figure class="gallery__item${portrait ? ' gallery__item--portrait' : ''}" role="group" aria-roledescription="slide" aria-label="${escapeHtml(tr('Ảnh {k} / {n}', { k, n }))}" data-index="${i}"${current ? '' : ' aria-hidden="true"'}>` +
        `<a class="gallery__open" href="${href}" aria-label="${escapeHtml(linkLabel)}" tabindex="${current ? '0' : '-1'}">` +
        `<span class="gallery__print"${printStyle}>${img}</span></a>` +
        (p.caption ? `<figcaption>${escapeHtml(p.caption)}</figcaption>` : '') +
        `</figure>`;
    })
    .join('');

  const first = photos[0];
  const firstLg = variant(first, 'lg');
  const lbImg = picture(first, { sizes: '100vw', className: 'gallery__lb-img' });
  const lbNavHidden = n > 1 ? '' : ' hidden';

  return `<section class="gallery" aria-roledescription="carousel" aria-label="${escapeHtml(tr('Album ảnh cưới'))}" data-gallery data-count="${n}">` +
    `<div class="gallery__stage">${slides}</div>` +
    `<div class="gallery__controls" hidden>` +
    `<button type="button" class="gallery__btn" data-gallery-prev aria-label="${escapeHtml(tr('Ảnh trước'))}">${icon('chevron-left')}</button>` +
    `<button type="button" class="gallery__btn" data-gallery-next aria-label="${escapeHtml(tr('Ảnh tiếp theo'))}">${icon('chevron-right')}</button>` +
    `</div>` +
    `<p class="gallery__status visually-hidden" aria-live="off" aria-atomic="true"></p>` +
    `<dialog class="gallery__lightbox" aria-label="${escapeHtml(tr('Xem ảnh lớn'))}">` +
    `<button type="button" class="gallery__lb-btn gallery__lb-close" aria-label="${escapeHtml(tr('Đóng'))}">${icon('close')}</button>` +
    `<button type="button" class="gallery__lb-btn gallery__lb-prev" aria-label="${escapeHtml(tr('Ảnh trước'))}"${lbNavHidden}>${icon('chevron-left')}</button>` +
    `<button type="button" class="gallery__lb-btn gallery__lb-next" aria-label="${escapeHtml(tr('Ảnh tiếp theo'))}"${lbNavHidden}>${icon('chevron-right')}</button>` +
    `<figure class="gallery__lb-figure">${lbImg}` +
    `<figcaption class="gallery__lb-caption">${escapeHtml(first.caption)}</figcaption>` +
    `<span class="gallery__lb-count">1 / ${n}</span>` +
    `</figure>` +
    `</dialog>` +
    `</section>`;
}
