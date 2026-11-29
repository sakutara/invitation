/** Trang Báo Hỉ — dist/index.html */
import { escapeHtml } from '../../shared/html';
import { formatViDateTime } from '../../shared/date-format';
import type { WeddingData } from '../../shared/types';
import { documentShell, firstPhoto, picture, variant } from './partials';
import { gallerySlideshow } from './gallery.partials';
import { countdownSection, envelopeScene, familiesSection, musicPlayer, rsvpCtaSection, scheduleSection, storySection } from './envelope.partials';

type PageData = Omit<WeddingData, 'guests'> & { builtAt?: string };

export function renderIndexPage(data: PageData): string {
  const { config, photos } = data;
  const hero = firstPhoto(photos, 'hero', 'gallery');
  const gallery = photos.filter((p) => p.placement === 'gallery');
  const wedding = formatViDateTime(config.reception.datetime || config.ceremony.datetime);
  const heroImg = hero ? variant(hero, 'lg') : undefined;

  const body = `
<main>
${envelopeScene(config, photos, { kind: 'announce', hasMusic: !!data.playlist?.length })}
<div class="page-paper">
${scheduleSection(config, photos)}
${familiesSection(config)}
${storySection(config, photos, gallerySlideshow(gallery))}
${countdownSection(config)}
${rsvpCtaSection(config, 'data-cta="rsvp-bottom"')}
</div>
</main>
<footer class="site-footer">${escapeHtml(config.groomName)} &amp; ${escapeHtml(config.brideName)} · ${escapeHtml(wedding.date)}</footer>
${musicPlayer(data.playlist)}`;

  return documentShell({
    config,
    title: `${config.groomName} & ${config.brideName} · Báo hỉ`,
    description: `${config.headline} — ${wedding.weekday}, ${wedding.date}`,
    bodyClass: 'page-index',
    script: 'index.js',
    ogImage: heroImg?.src ?? null,
    head: '<link rel="stylesheet" href="assets/css/gallery.css">',
    body,
  });
}
