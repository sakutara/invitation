/** Wish form: validation, webhook submission into the Loi_Chuc tab, thank-you view, auto-return. */
import { initReplyForm, postToWebhook, type FetchLike, type ReplyPageOptions, type Validation } from './reply-form';
import type { WishSubmission } from '../../shared/types';
import { tr } from '../../shared/i18n/index';

export type WishField = 'fullName' | 'contact' | 'message';

export function validateWish(v: Record<WishField, string>): Validation<WishField, WishSubmission> {
  const errors: Partial<Record<WishField, string>> = {};
  const line = (s: string) => String(s ?? '').normalize('NFC').trim().replace(/\s+/g, ' ');
  const fullName = line(v.fullName);
  const contact = line(v.contact);
  const message = String(v.message ?? '').normalize('NFC').replace(/\r\n?/g, '\n').trim();
  if (fullName.length < 2) errors.fullName = tr('Vui lòng nhập họ và tên.');
  if (contact.length < 3) errors.contact = tr('Vui lòng nhập thông tin liên hệ.');
  if (!message) errors.message = tr('Vui lòng nhập lời chúc.');
  else if (message.length > 1000) errors.message = tr('Lời chúc tối đa 1000 ký tự.');
  if (Object.keys(errors).length) return { ok: false, errors };
  return { ok: true, errors, submission: { fullName, contact, message } };
}

export async function submitWish(webhookUrl: string, wish: WishSubmission, fetchImpl: FetchLike = (u, i) => fetch(u, i)): Promise<void> {
  if (!webhookUrl) throw new Error(tr('Chưa cấu hình địa chỉ nhận lời chúc.'));
  await postToWebhook(webhookUrl, { action: 'WISH_ADD', ...wish }, fetchImpl, tr('Không gửi được lời chúc'));
}

export function initWishPage(doc: Document = document, opts: ReplyPageOptions = {}): void {
  initReplyForm<WishField, WishSubmission>(
    doc,
    {
      fields: ['fullName', 'contact', 'message'],
      validate: validateWish,
      submitLabel: () => tr('Gửi lời chúc'),
      send: async (form, wish) => {
        await submitWish(form.dataset.webhook ?? '', wish, opts.fetchImpl);
        return tr('{name} ơi, chúng mình đã nhận được lời chúc của bạn. Cảm ơn bạn thật nhiều!', { name: wish.fullName });
      },
    },
    opts,
  );
}

if (typeof document !== 'undefined' && document.querySelector('form.wish__form')) {
  document.documentElement.classList.remove('no-js');
  initWishPage(document);
}
