/** Trang Báo Hỉ — dist/index.html */
import { escapeHtml } from '../../shared/html';
import { formatViDateTime } from '../../shared/date-format';
import type { WeddingData } from '../../shared/types';
import { documentShell, firstPhoto, picture, variant } from './partials';
import { gallerySlideshow } from './gallery.partials';
import { countdownSection, envelopeScene, familiesSection, musicPlayer, rsvpCtaSection, scheduleSection, storySection, wishCtaSection } from './envelope.partials';
import { tr, TARGET_LANGS, withLang } from '../../shared/i18n/index';
import { localizeData, type TranslationMemory } from '../../shared/i18n/content';
import { languageSwitcher, type LocalizedBody } from './lang.partials';

type PageData = Omit<WeddingData, 'guests'> & { builtAt?: string };

/** `memory` adds the English version of the page (translated CMS content from the memory). */
export function renderIndexPage(data: PageData, memory?: TranslationMemory): string {
  const alternates: LocalizedBody[] | undefined = memory && TARGET_LANGS.map((lang) =>
    withLang(lang, () => {
      const { title, description, body } = indexPageParts(localizeData(data, lang, memory));
      return { lang, title, description, body: `${body}\n${languageSwitcher()}` };
    }),
  );
  const { config, ...page } = indexPageParts(data);
  return documentShell({ config, ...page, bodyClass: 'page-index', script: 'index.js', head: '<link rel="stylesheet" href="assets/css/gallery.css">', alternates });
}

function indexPageParts(data: PageData) {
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
${wishCtaSection(config)}
${rsvpCtaSection(config, 'data-cta="rsvp-bottom"')}
</div>
</main>
<footer class="site-footer">${escapeHtml(config.groomName)} &amp; ${escapeHtml(config.brideName)} · ${escapeHtml(wedding.date)}</footer>
${musicPlayer(data.playlist)}`;

  return {
    config,
    title: `${config.groomName} & ${config.brideName} · ${tr('Báo hỉ')}`,
    description: `${config.headline} — ${wedding.weekday}, ${wedding.date}`,
    ogImage: heroImg?.src ?? null,
    body,
  };
}
