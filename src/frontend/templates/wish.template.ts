/** Trang Gửi Lời Chúc — dist/chuc-phuc/index.html (same stationery and single viewport as the RSVP page). */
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
export function renderWishPage(data: PageData, memory?: TranslationMemory): string {
  const alternates: LocalizedBody[] | undefined = memory && TARGET_LANGS.map((lang) =>
    withLang(lang, () => {
      const { title, description, body } = wishPageParts(localizeData({ ...data, seatingZones: data.seatingZones ?? [] }, lang, memory));
      return { lang, title, description, body: `${body}\n${languageSwitcher()}` };
    }),
  );
  const { config, ...page } = wishPageParts(data);
  return documentShell({ config, ...page, bodyClass: 'page-rsvp page-wish', script: 'wish.js', root: SUBPAGE_ROOT, alternates });
}

function wishPageParts(data: PageData) {
  const { config, photos } = rebaseAssets(data, SUBPAGE_ROOT);

  const options = RELATIONSHIP_KEYS.map((k) => `<option value="${k}">${escapeHtml(tr(RELATIONSHIP_GROUPS[k].displayVi))}</option>`).join('');

  const form = `<form class="rsvp__form wish__form" novalidate data-webhook="${escapeHtml(config.rsvpWebhookUrl)}" data-gform="${escapeHtml(JSON.stringify(config.wishForm ?? {}))}">
      ${field('fullName', tr('Họ và tên'), `<input id="fullName" name="fullName" type="text" autocomplete="name" required maxlength="120" placeholder="${escapeHtml(tr('Nguyễn Văn A'))}" aria-describedby="fullName-error">`)}
      ${field('relationship', tr('Bạn là'), `<select id="relationship" name="relationship" required aria-describedby="relationship-error"><option value="">${escapeHtml(tr('Chọn…'))}</option>${options}</select>`)}
      ${field('message', tr('Lời chúc'), `<textarea id="message" name="message" required maxlength="1000" rows="4" placeholder="${escapeHtml(tr('Viết lời chúc đến cô dâu chú rể…'))}" aria-describedby="message-error"></textarea>`, 'wish__field-message')}
      <button class="btn rsvp__submit" type="submit">${escapeHtml(tr('Gửi lời chúc'))}</button>
      <p class="rsvp__message" role="alert"></p>
    </form>`;
  const body = replyCard(config, photos, tr('Gửi lời chúc'), form);

  const couple = `${config.groomName} & ${config.brideName}`;
  return {
    config,
    title: tr('Gửi lời chúc · {couple}', { couple }),
    description: tr('Gửi lời chúc mừng đám cưới {couple}', { couple }),
    body,
  };
}
