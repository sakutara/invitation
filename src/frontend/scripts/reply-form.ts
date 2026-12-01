/** Behaviour shared by the reply cards (RSVP, wishes): inline errors, send, envelope animation, thank-you, auto-return. */
import { playSendAnimation } from './rsvp-send';
import { SUBPAGE_ROOT } from '../../shared/routes';
import { tr } from '../../shared/i18n/index';

export type FetchLike = (url: string, init: RequestInit) => Promise<Response>;

export interface Validation<F extends string, S> {
  ok: boolean;
  errors: Partial<Record<F, string>>;
  submission?: S;
}

export interface ReplyPageOptions {
  fetchImpl?: FetchLike;
  navigate?: (url: string) => void;
  redirectDelayMs?: number;
  /** Plays between a successful submit and the thank-you card. */
  animateSend?: (doc: Document) => Promise<void>;
}

/** POST to the Apps Script web app as text/plain (no CORS preflight); throws unless the script answers ok. */
export async function postToWebhook<T = unknown>(webhookUrl: string, payload: unknown, fetchImpl: FetchLike, failure: string): Promise<T> {
  const res = await fetchImpl(webhookUrl, {
    method: 'POST',
    headers: { 'Content-Type': 'text/plain;charset=utf-8' },
    body: JSON.stringify(payload),
    redirect: 'follow',
  });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const data = (await res.json()) as T & { ok: boolean; error?: string };
  if (!data.ok) throw new Error(data.error ?? failure);
  return data;
}

export interface ReplyForm<F extends string, S> {
  fields: readonly F[];
  validate: (values: Record<F, string>) => Validation<F, S>;
  /** Sends the submission and resolves with the thank-you sentence. */
  send: (form: HTMLFormElement, submission: S) => Promise<string>;
  submitLabel: () => string;
}

export function initReplyForm<F extends string, S>(doc: Document, spec: ReplyForm<F, S>, opts: ReplyPageOptions = {}): void {
  const form = doc.querySelector<HTMLFormElement>('form.rsvp__form');
  if (!form) return;
  const thanks = doc.querySelector<HTMLElement>('.rsvp__thanks')!;
  const message = form.querySelector<HTMLElement>('.rsvp__message')!;
  const button = form.querySelector<HTMLButtonElement>('.rsvp__submit')!;
  const navigate = opts.navigate ?? ((u: string) => window.location.assign(u));
  const delay = opts.redirectDelayMs ?? 6000;
  const { fields } = spec;
  const control = (f: F) => form.elements.namedItem(f) as HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement;

  const showErrors = (errors: Partial<Record<F, string>>) => {
    for (const f of fields) {
      const el = control(f);
      const err = doc.getElementById(`${f}-error`);
      if (errors[f]) el.setAttribute('aria-invalid', 'true');
      else el.removeAttribute('aria-invalid');
      if (err) err.textContent = errors[f] ?? '';
    }
  };
  for (const f of fields) control(f).addEventListener('input', () => control(f).removeAttribute('aria-invalid'));

  form.addEventListener('submit', async (ev) => {
    ev.preventDefault();
    message.textContent = '';
    const values = Object.fromEntries(fields.map((f) => [f, control(f).value])) as Record<F, string>;
    const result = spec.validate(values);
    showErrors(result.errors);
    if (!result.ok || !result.submission) {
      control(fields.find((f) => result.errors[f])!).focus();
      return;
    }
    button.disabled = true;
    button.textContent = tr('Đang gửi…');
    try {
      const thanksText = await spec.send(form, result.submission);
      await (opts.animateSend ?? playSendAnimation)(doc).catch(() => {}); // never block the thank-you
      form.hidden = true;
      thanks.hidden = false;
      thanks.querySelector('.rsvp__thanks-text')!.textContent = thanksText;
      thanks.focus();
      const countdown = thanks.querySelector('.rsvp__countdown');
      let left = Math.ceil(delay / 1000);
      if (countdown) countdown.textContent = tr('Tự động quay về trang báo hỉ sau {s} giây…', { s: left });
      const tick = setInterval(() => {
        left -= 1;
        if (countdown && left > 0) countdown.textContent = tr('Tự động quay về trang báo hỉ sau {s} giây…', { s: left });
      }, 1000);
      setTimeout(() => {
        clearInterval(tick);
        navigate(SUBPAGE_ROOT);
      }, delay);
    } catch (e) {
      message.textContent = tr('Chưa gửi được: {error}. Vui lòng thử lại.', { error: (e as Error).message });
      button.disabled = false;
      button.textContent = spec.submitLabel();
    }
  });
}
