/** Trang Đăng Ký — dist/dang-ky/index.html (single 100dvh viewport, no vertical scroll). */
import { escapeHtml } from '../../shared/html';
import { formatViDateTime } from '../../shared/date-format';
import { RELATIONSHIP_GROUPS, RELATIONSHIP_KEYS, type WeddingData } from '../../shared/types';
import { rebaseAssets, SUBPAGE_ROOT } from '../../shared/routes';
import { documentShell, firstPhoto, floralSpray, picture } from './partials';
import { flapSvg, pocketSvg } from './envelope.partials';
import { tr, TARGET_LANGS, withLang } from '../../shared/i18n/index';
import { localizeData, type TranslationMemory } from '../../shared/i18n/content';
import { languageSwitcher, type LocalizedBody } from './lang.partials';

type PageData = Omit<WeddingData, 'guests'> & { builtAt?: string };

function field(id: string, label: string, control: string): string {
  return `<div class="field"><label for="${id}">${label}</label>${control}<span class="field__error" id="${id}-error" aria-live="polite"></span></div>`;
}

/** `memory` adds the English version of the page (translated CMS content from the memory). */
export function renderRsvpPage(data: PageData, memory?: TranslationMemory): string {
  const alternates: LocalizedBody[] | undefined = memory && TARGET_LANGS.map((lang) =>
    withLang(lang, () => {
      const { title, description, body } = rsvpPageParts(localizeData({ ...data, seatingZones: data.seatingZones ?? [] }, lang, memory));
      return { lang, title, description, body: `${body}\n${languageSwitcher()}` };
    }),
  );
  const { config, ...page } = rsvpPageParts(data);
  return documentShell({ config, ...page, bodyClass: 'page-rsvp', script: 'rsvp.js', root: SUBPAGE_ROOT, alternates });
}

function rsvpPageParts(data: PageData) {
  const { config, photos } = rebaseAssets(data, SUBPAGE_ROOT);
  const bg = firstPhoto(photos, 'rsvp_background', 'hero', 'gallery');
  const wedding = formatViDateTime(config.reception.datetime || config.ceremony.datetime);
  const options = RELATIONSHIP_KEYS.map((k) => `<option value="${k}">${escapeHtml(tr(RELATIONSHIP_GROUPS[k].displayVi))}</option>`).join('');

  const body = `
<main class="rsvp" id="rsvp">
  <div class="rsvp__bg">${bg ? picture(bg, { sizes: '100vw', alt: '', lazy: false, fallbackTier: 'lg' }) : ''}</div>
  <div class="rsvp__stage">
  <div class="rsvp-env__back" data-envelope aria-hidden="true"></div>
  <section class="rsvp__panel" aria-labelledby="rsvp-title">
    ${floralSpray('rsvp__floral rsvp__floral--tr', '', 'both')}
    <h1 class="rsvp__title" id="rsvp-title">${escapeHtml(tr('Xác nhận tham dự'))}</h1>
    <p class="rsvp__lead">${escapeHtml(config.groomName)} &amp; ${escapeHtml(config.brideName)} · ${escapeHtml(`${wedding.weekday}, ${wedding.date}`)}</p>
    <form class="rsvp__form" novalidate data-webhook="${escapeHtml(config.rsvpWebhookUrl)}" data-gform="${escapeHtml(JSON.stringify(config.rsvpForm ?? {}))}">
      ${field('fullName', tr('Họ và tên'), `<input id="fullName" name="fullName" type="text" autocomplete="name" required maxlength="120" placeholder="${escapeHtml(tr('Nguyễn Văn A'))}" aria-describedby="fullName-error">`)}
      ${field('phone', tr('Số điện thoại'), `<input id="phone" name="phone" type="tel" inputmode="tel" autocomplete="tel" required placeholder="09xx xxx xxx" aria-describedby="phone-error">`)}
      <div class="rsvp__row">
        ${field('relationship', tr('Bạn là'), `<select id="relationship" name="relationship" required aria-describedby="relationship-error"><option value="">${escapeHtml(tr('Chọn…'))}</option>${options}</select>`)}
        ${field('attendees', tr('Số người tham dự'), `<input id="attendees" name="attendees" type="number" inputmode="numeric" min="1" max="20" step="1" value="1" required aria-describedby="attendees-error">`)}
      </div>
      <button class="btn rsvp__submit" type="submit">${escapeHtml(tr('Gửi xác nhận'))}</button>
      <p class="rsvp__message" role="alert"></p>
    </form>
    <div class="rsvp__thanks" hidden tabindex="-1">
      <h2>${escapeHtml(tr('Cảm ơn bạn!'))}</h2>
      <p class="rsvp__thanks-text"></p>
      <p class="rsvp__countdown"></p>
      <a class="btn btn--ghost btn--ink" href="${SUBPAGE_ROOT}">${escapeHtml(tr('Về trang báo hỉ'))}</a>
    </div>
    <a class="rsvp__back" href="${SUBPAGE_ROOT}">${escapeHtml(tr('← Quay lại trang báo hỉ'))}</a>
  </section>
  <div class="rsvp-env__pocket" data-envelope aria-hidden="true">${pocketSvg('rsvp-env__svg')}${floralSpray('rsvp-env__floral')}</div>
  <div class="rsvp-env__flap" data-envelope aria-hidden="true">${flapSvg('rsvp-env__svg', 150)}</div>
  </div>
</main>`;

  const couple = `${config.groomName} & ${config.brideName}`;
  return {
    config,
    title: tr('Xác nhận tham dự · {couple}', { couple }),
    description: tr('Đăng ký tham dự đám cưới {couple}', { couple }),
    body,
  };
}
