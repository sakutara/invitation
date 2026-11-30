/** Trang Mời Cưới — dist/thiep-moi/index.html (personalized client-side from ?khach=<slug>, looked up in the DB-built guests-map.json). */
import { escapeHtml, jsonForScript } from '../../shared/html';
import { formatViDateTime } from '../../shared/date-format';
import { mapSeating, renderSeatingMapSvg } from '../../shared/seating-mapper';
import { FALLBACK_GUEST, type WeddingData } from '../../shared/types';
import { rebaseAssets, SUBPAGE_ROOT } from '../../shared/routes';
import { blossom, documentShell, firstPhoto, ornament, variant } from './partials';
import { closingSection, countdownSection, envelopeScene, musicPlayer, scheduleSection } from './envelope.partials';
import { tr, TARGET_LANGS, withLang } from '../../shared/i18n/index';
import { localizeData, type TranslationMemory } from '../../shared/i18n/content';
import type { LocalizedBody } from './lang.partials';
import { languageSwitcher } from './lang.partials';

type PageData = Omit<WeddingData, 'guests'> & { builtAt?: string };

/** `memory` adds the English version of the page (translated CMS content from the memory). */
export function renderInvitePage(input: PageData, memory?: TranslationMemory): string {
  const alternates: LocalizedBody[] | undefined = memory && TARGET_LANGS.map((lang) =>
    withLang(lang, () => {
      const { title, description, body } = invitePageParts(localizeData(input, lang, memory));
      return { lang, title, description, body: `${body}\n${languageSwitcher()}` };
    }),
  );
  const { config, ...page } = invitePageParts(input);
  return documentShell({ config, ...page, bodyClass: 'page-invite', script: 'invite.js', root: SUBPAGE_ROOT, alternates });
}

function invitePageParts(input: PageData) {
  const data = rebaseAssets(input, SUBPAGE_ROOT);
  const { config, photos, seatingZones } = data;
  const hero = firstPhoto(photos, 'hero', 'gallery');
  const heroImg = hero ? variant(hero, 'lg') : undefined;
  const mainIso = config.reception.datetime || config.ceremony.datetime;
  const wedding = formatViDateTime(mainIso);
  const fallbackSeat = mapSeating(FALLBACK_GUEST, seatingZones);
  const publicData = { config, photos, seatingZones, seatingLayout: data.seatingLayout ?? null };
  const groom = escapeHtml(config.groomName);
  const bride = escapeHtml(config.brideName);

  const body = `
<main>
${envelopeScene(config, photos, { hasMusic: !!data.playlist?.length })}
<div class="page-paper">
${scheduleSection(config, photos, { withMaps: true, id: 'events' })}
  <section id="seating" class="section seating-section" data-scroll-progress data-scroll-span="1">
    ${ornament('br')}
    <div class="container" data-parallax-speed="0">
      <span class="eyebrow rise" style="--d:0">${escapeHtml(tr('Sơ đồ bàn tiệc'))}</span>
      <h2 class="section-title rise" style="--d:.05" data-role="seating-title">${escapeHtml(tr('Sơ đồ khu vực tiệc'))}</h2>
      <div class="seating rise" style="--d:.12">
        <div class="seating__map">${renderSeatingMapSvg(seatingZones, { zoneId: null, layout: data.seatingLayout })}</div>
        <div class="seating__info" hidden>
          <p class="seating__zone" data-role="zone-name">${escapeHtml(fallbackSeat.zone.nameVi)}</p>
          <p class="seating__seats" style="background:${fallbackSeat.color}"><span data-role="seat-count">${fallbackSeat.seatCount}</span> ${escapeHtml(tr('chỗ ngồi'))}</p>
          <p class="seating__guidance" data-role="seat-guidance">${escapeHtml(fallbackSeat.guidance)}</p>
        </div>
      </div>
    </div>
  </section>
${countdownSection(config)}
  <section id="card" class="section card-section" data-scroll-progress data-scroll-span="1">
    ${blossom('card-section__blossom', 'wine')}
    <div class="container save-card">
      <div class="save-card__preview rise" style="--d:0"><img alt="${escapeHtml(tr('Thiệp mời cá nhân hoá'))}" width="1080" height="1620"></div>
      <div class="rise" style="--d:.1">
        <span class="eyebrow" style="text-align:left">${escapeHtml(tr('Thiệp mời của bạn'))}</span>
        <h2 class="section-title" style="text-align:left">${escapeHtml(tr('Lưu & chia sẻ thiệp'))}</h2>
        <p>${escapeHtml(tr('Tải thiệp mời (ảnh JPG 1080×1620) về máy hoặc chia sẻ ngay qua Zalo, Messenger.'))}</p>
        <div class="save-card__actions" style="margin-top:var(--space-sm)">
          <button class="btn" id="save-jpg" type="button">${escapeHtml(tr('Lưu thiệp JPG'))}</button>
          <button class="btn btn--navy" id="share-jpg" type="button">${escapeHtml(tr('Chia sẻ thiệp'))}</button>
        </div>
        <p class="save-card__status" role="status"></p>
      </div>
    </div>
  </section>
${closingSection(config)}
</div>
</main>
<footer class="site-footer">${groom} &amp; ${bride} · ${escapeHtml(wedding.date)}</footer>
<script type="application/json" id="wedding-data">${jsonForScript(publicData)}</script>
${musicPlayer(data.playlist, SUBPAGE_ROOT)}`;

  const couple = `${config.groomName} & ${config.brideName}`;
  return {
    config,
    title: tr('Thiệp mời · {couple}', { couple }),
    description: tr('Trân trọng kính mời quý khách đến dự tiệc cưới {couple} — {date}', { couple, date: `${wedding.weekday}, ${wedding.date}` }),
    ogImage: heroImg?.src ?? null,
    body,
  };
}
