/** Wish form: validation, submission to a Google Form (or the Apps Script webhook), thank-you view, auto-return. */
import { initReplyForm, postToWebhook, type FetchLike, type ReplyPageOptions, type Validation } from './reply-form';
import type { WishFormConfig, WishSubmission } from '../../shared/types';
import { resolveRelationship } from '../../shared/guest-codec';
import { RELATIONSHIP_GROUPS } from '../../shared/types';
import { tr } from '../../shared/i18n/index';

export type WishField = 'fullName' | 'relationship' | 'message';

export function validateWish(v: Record<WishField, string>): Validation<WishField, WishSubmission> {
  const errors: Partial<Record<WishField, string>> = {};
  const line = (s: string) => String(s ?? '').normalize('NFC').trim().replace(/\s+/g, ' ');
  const fullName = line(v.fullName);
  const rel = resolveRelationship(v.relationship);
  const message = String(v.message ?? '').normalize('NFC').replace(/\r\n?/g, '\n').trim();
  if (fullName.length < 2) errors.fullName = tr('Vui lòng nhập họ và tên.');
  if (!v.relationship || !rel) errors.relationship = tr('Vui lòng chọn mối quan hệ.');
  if (!message) errors.message = tr('Vui lòng nhập lời chúc.');
  else if (message.length > 1000) errors.message = tr('Lời chúc tối đa 1000 ký tự.');
  if (Object.keys(errors).length) return { ok: false, errors };
  return { ok: true, errors, submission: { fullName, contact: RELATIONSHIP_GROUPS[rel!].labelVi, message } };
}

export async function submitWish(webhookUrl: string, wish: WishSubmission, fetchImpl: FetchLike = (u, i) => fetch(u, i)): Promise<void> {
  if (!webhookUrl) throw new Error(tr('Chưa cấu hình địa chỉ nhận lời chúc.'));
  await postToWebhook(webhookUrl, { action: 'WISH_ADD', ...wish }, fetchImpl, tr('Không gửi được lời chúc'));
}

/** Submit to a Google Form via its public formResponse endpoint (opaque no-cors response). */
export async function submitWishForm(form: WishFormConfig, wish: WishSubmission, fetchImpl: FetchLike = (u, i) => fetch(u, i)): Promise<void> {
  const body = new URLSearchParams({
    [`entry.${form.entryFullName}`]: wish.fullName,
    [`entry.${form.entryContact}`]: wish.contact,
    [`entry.${form.entryMessage}`]: wish.message,
  });
  await fetchImpl(`https://docs.google.com/forms/d/e/${form.formId}/formResponse`, { method: 'POST', mode: 'no-cors', body });
}

function parseWishForm(raw: string | undefined): WishFormConfig | null {
  try {
    const f = JSON.parse(raw || '{}') as Partial<WishFormConfig>;
    return f.formId && f.entryFullName && f.entryContact && f.entryMessage ? (f as WishFormConfig) : null;
  } catch {
    return null;
  }
}

export function initWishPage(doc: Document = document, opts: ReplyPageOptions = {}): void {
  initReplyForm<WishField, WishSubmission>(
    doc,
    {
      fields: ['fullName', 'relationship', 'message'],
      validate: validateWish,
      submitLabel: () => tr('Gửi lời chúc'),
      send: async (form, wish) => {
        const gform = parseWishForm(form.dataset.gform);
        if (gform) await submitWishForm(gform, wish, opts.fetchImpl);
        else await submitWish(form.dataset.webhook ?? '', wish, opts.fetchImpl);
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
