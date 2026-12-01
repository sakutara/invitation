/** The reply card tucked into its envelope: shared markup of dang-ky/ (RSVP) and chuc-phuc/ (wishes). */
import { escapeHtml } from '../../shared/html';
import { formatViDateTime } from '../../shared/date-format';
import type { PhotoRecord, WeddingConfig } from '../../shared/types';
import { SUBPAGE_ROOT } from '../../shared/routes';
import { firstPhoto, floralSpray, picture } from './partials';
import { flapSvg, pocketSvg } from './envelope.partials';
import { tr } from '../../shared/i18n/index';

export function field(id: string, label: string, control: string, extraClass = ''): string {
  return `<div class="field${extraClass ? ` ${extraClass}` : ''}"><label for="${id}">${label}</label>${control}<span class="field__error" id="${id}-error" aria-live="polite"></span></div>`;
}

/** `config` and `photos` must already be rebased to the sub-folder. `form` is the page's complete <form>. */
export function replyCard(config: WeddingConfig, photos: PhotoRecord[], title: string, form: string): string {
  const bg = firstPhoto(photos, 'rsvp_background', 'hero', 'gallery');
  const wedding = formatViDateTime(config.reception.datetime || config.ceremony.datetime);
  return `
<main class="rsvp" id="rsvp">
  <div class="rsvp__bg">${bg ? picture(bg, { sizes: '100vw', alt: '', lazy: false, fallbackTier: 'lg' }) : ''}</div>
  <div class="rsvp__stage">
  <div class="rsvp-env__back" data-envelope aria-hidden="true"></div>
  <section class="rsvp__panel" aria-labelledby="rsvp-title">
    ${floralSpray('rsvp__floral rsvp__floral--tr', '', 'both')}
    <h1 class="rsvp__title" id="rsvp-title">${escapeHtml(title)}</h1>
    <p class="rsvp__lead">${escapeHtml(config.groomName)} &amp; ${escapeHtml(config.brideName)} · ${escapeHtml(`${wedding.weekday}, ${wedding.date}`)}</p>
    ${form}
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
}
