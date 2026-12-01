/** Trang Đăng Ký — dist/dang-ky/index.html (single 100dvh viewport, no vertical scroll). */
import { escapeHtml } from '../../shared/html';
import { RELATIONSHIP_GROUPS, RELATIONSHIP_KEYS, type WeddingData } from '../../shared/types';
import { rebaseAssets, SUBPAGE_ROOT } from '../../shared/routes';
import { documentShell } from './partials';
import { field, replyCard } from './reply.partials';
import { tr, TARGET_LANGS, withLang } from '../../shared/i18n/index';
import { localizeData, type TranslationMemory } from '../../shared/i18n/content';
import { languageSwitcher, type LocalizedBody } from './lang.partials';

type PageData = Omit<WeddingData, 'guests'> & { builtAt?: string };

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
  const options = RELATIONSHIP_KEYS.map((k) => `<option value="${k}">${escapeHtml(tr(RELATIONSHIP_GROUPS[k].displayVi))}</option>`).join('');

  const form = `<form class="rsvp__form" novalidate data-webhook="${escapeHtml(config.rsvpWebhookUrl)}" data-gform="${escapeHtml(JSON.stringify(config.rsvpForm ?? {}))}">
      ${field('fullName', tr('Họ và tên'), `<input id="fullName" name="fullName" type="text" autocomplete="name" required maxlength="120" placeholder="${escapeHtml(tr('Nguyễn Văn A'))}" aria-describedby="fullName-error">`)}
      ${field('phone', tr('Số điện thoại'), `<input id="phone" name="phone" type="tel" inputmode="tel" autocomplete="tel" required placeholder="09xx xxx xxx" aria-describedby="phone-error">`)}
      <div class="rsvp__row">
        ${field('relationship', tr('Bạn là'), `<select id="relationship" name="relationship" required aria-describedby="relationship-error"><option value="">${escapeHtml(tr('Chọn…'))}</option>${options}</select>`)}
        ${field('attendees', tr('Số người tham dự'), `<input id="attendees" name="attendees" type="number" inputmode="numeric" min="1" max="20" step="1" value="1" required aria-describedby="attendees-error">`)}
      </div>
      <button class="btn rsvp__submit" type="submit">${escapeHtml(tr('Gửi xác nhận'))}</button>
      <p class="rsvp__message" role="alert"></p>
    </form>`;
  const body = replyCard(config, photos, tr('Xác nhận tham dự'), form);

  const couple = `${config.groomName} & ${config.brideName}`;
  return {
    config,
    title: tr('Xác nhận tham dự · {couple}', { couple }),
    description: tr('Đăng ký tham dự đám cưới {couple}', { couple }),
    body,
  };
}
