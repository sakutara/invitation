/** RSVP form: validation, unique-phone webhook submission (text/plain, CORS-safe), thank-you view, auto-return. */
import { initReplyForm, postToWebhook, type FetchLike, type ReplyPageOptions, type Validation } from './reply-form';
import { isValidVnPhone, normalizeVnPhone } from '../../shared/phone-normalizer';
import { resolveRelationship } from '../../shared/guest-codec';
import { RELATIONSHIP_GROUPS, type RsvpFormConfig, type RsvpSubmission } from '../../shared/types';
import { tr } from '../../shared/i18n/index';

export type RsvpField = 'fullName' | 'phone' | 'relationship' | 'attendees';

export type RsvpValidation = Validation<RsvpField, RsvpSubmission>;

export function validateRsvp(v: Record<RsvpField, string>): RsvpValidation {
  const errors: RsvpValidation['errors'] = {};
  const fullName = String(v.fullName ?? '').normalize('NFC').trim().replace(/\s+/g, ' ');
  if (fullName.length < 2) errors.fullName = tr('Vui lòng nhập họ và tên.');
  if (!isValidVnPhone(v.phone)) errors.phone = tr('Số điện thoại Việt Nam chưa hợp lệ (VD: 0905 123 456).');
  const rel = resolveRelationship(v.relationship);
  if (!v.relationship || !rel) errors.relationship = tr('Vui lòng chọn mối quan hệ.');
  const raw = String(v.attendees ?? '').trim();
  const attendees = Number(raw);
  if (!/^\d+$/.test(raw) || attendees < 1 || attendees > 20) errors.attendees = tr('Số người từ 1 đến 20.');
  if (Object.keys(errors).length) return { ok: false, errors };
  return {
    ok: true,
    errors,
    submission: { fullName, phone: normalizeVnPhone(v.phone), relationship: RELATIONSHIP_GROUPS[rel!].labelVi, attendees },
  };
}

export async function submitRsvp(webhookUrl: string, sub: RsvpSubmission, fetchImpl: FetchLike = (u, i) => fetch(u, i)): Promise<{ operation: 'INSERTED' | 'UPDATED' }> {
  if (!webhookUrl) throw new Error(tr('Chưa cấu hình địa chỉ nhận đăng ký.'));
  const data = await postToWebhook<{ operation?: 'INSERTED' | 'UPDATED' }>(webhookUrl, sub, fetchImpl, tr('Không gửi được đăng ký'));
  return { operation: data.operation ?? 'INSERTED' };
}

/** Submit to a Google Form via its public formResponse endpoint (opaque no-cors response). */
export async function submitGoogleForm(form: RsvpFormConfig, sub: RsvpSubmission, fetchImpl: FetchLike = (u, i) => fetch(u, i)): Promise<{ operation: 'INSERTED' }> {
  const body = new URLSearchParams({
    [`entry.${form.entryFullName}`]: sub.fullName,
    [`entry.${form.entryPhone}`]: sub.phone,
    [`entry.${form.entryRelationship}`]: sub.relationship,
    [`entry.${form.entryAttendees}`]: String(sub.attendees),
  });
  await fetchImpl(`https://docs.google.com/forms/d/e/${form.formId}/formResponse`, { method: 'POST', mode: 'no-cors', body });
  return { operation: 'INSERTED' };
}

function parseGform(raw: string | undefined): RsvpFormConfig | null {
  try {
    const f = JSON.parse(raw || '{}') as Partial<RsvpFormConfig>;
    return f.formId && f.entryFullName && f.entryPhone && f.entryRelationship && f.entryAttendees ? (f as RsvpFormConfig) : null;
  } catch {
    return null;
  }
}

export type RsvpPageOptions = ReplyPageOptions;

export function initRsvpPage(doc: Document = document, opts: RsvpPageOptions = {}): void {
  initReplyForm<RsvpField, RsvpSubmission>(
    doc,
    {
      fields: ['fullName', 'phone', 'relationship', 'attendees'],
      validate: validateRsvp,
      submitLabel: () => tr('Gửi xác nhận'),
      send: async (form, sub) => {
        const gform = parseGform(form.dataset.gform);
        const { operation } = gform
          ? await submitGoogleForm(gform, sub, opts.fetchImpl)
          : await submitRsvp(form.dataset.webhook ?? '', sub, opts.fetchImpl);
        return operation === 'UPDATED'
          ? tr('{name} ơi, thông tin đăng ký của bạn đã được cập nhật ({n} người).', { name: sub.fullName, n: sub.attendees })
          : tr('{name} ơi, gia đình đã nhận được xác nhận {n} người tham dự.', { name: sub.fullName, n: sub.attendees });
      },
    },
    opts,
  );
}

if (typeof document !== 'undefined' && document.querySelector('form.rsvp__form')) {
  document.documentElement.classList.remove('no-js');
  initRsvpPage(document);
}
