// @vitest-environment jsdom
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { renderWishPage } from '../../src/frontend/templates/wish.template';
import { validateWish, submitWish, submitWishForm, initWishPage } from '../../src/frontend/scripts/wish';
import { DEFAULT_CONFIG } from '../../src/shared/default-config';
import { RELATIONSHIP_GROUPS, RELATIONSHIP_KEYS, SEATING_ZONES } from '../../src/shared/types';

const WEBHOOK = 'https://script.google.com/macros/s/TEST/exec';
const html = renderWishPage({ config: { ...DEFAULT_CONFIG, rsvpWebhookUrl: WEBHOOK }, photos: [], seatingZones: SEATING_ZONES, builtAt: '' });

function mount() {
  document.documentElement.innerHTML = html.replace(/^[\s\S]*?<html[^>]*>/, '').replace(/<\/html>\s*$/, '');
  document.body.className = 'page-rsvp page-wish';
}
const $ = <T extends Element = HTMLInputElement>(sel: string) => document.querySelector(sel) as unknown as T;
function fill(v: { fullName: string; relationship: string; message: string }) {
  $('#fullName').value = v.fullName;
  $<HTMLSelectElement>('#relationship').value = v.relationship;
  $<HTMLTextAreaElement>('#message').value = v.message;
}
const submit = () => $<HTMLFormElement>('form.rsvp__form').dispatchEvent(new Event('submit', { cancelable: true, bubbles: true }));
const good = { fullName: 'Nguyễn Văn An', relationship: 'groom_friends', message: 'Chúc hai bạn trăm năm hạnh phúc!' };
/** What is sent: the relationship label goes into the `contact` answer of the form / sheet. */
const sent = { fullName: 'Nguyễn Văn An', contact: 'bạn bè chú rể', message: good.message };

describe('chuc-phuc/ template', () => {
  beforeEach(mount);

  it('is the RSVP stationery with exactly the 3 wish fields', () => {
    expect(document.body.classList.contains('page-rsvp')).toBe(true);
    const form = $<HTMLFormElement>('form.rsvp__form');
    expect(form.dataset.webhook).toBe(WEBHOOK);
    expect([...form.querySelectorAll('input, select, textarea')].map((e) => e.getAttribute('name'))).toEqual(['fullName', 'relationship', 'message']);
    expect($<HTMLTextAreaElement>('#message').maxLength).toBe(1000);
    for (const sel of ['.rsvp-env__back', '.rsvp-env__pocket svg', '.rsvp-env__flap svg', '.rsvp__panel']) expect(document.querySelector(`.rsvp__stage > ${sel.split(' ')[0]}`), sel).not.toBeNull();
    expect($<HTMLElement>('.rsvp__thanks').hidden).toBe(true);
    expect(document.querySelector('script[src="../assets/js/wish.js"]')).not.toBeNull();
    expect(document.querySelector('a[href="../"]')).not.toBeNull();
  });

  it('asks "Bạn là" with the same choices as the RSVP page', () => {
    expect(document.querySelector('label[for="relationship"]')!.textContent).toBe('Bạn là');
    const opts = [...$<HTMLSelectElement>('#relationship').options].filter((o) => o.value);
    expect(opts.map((o) => o.value)).toEqual(RELATIONSHIP_KEYS);
    expect(opts.map((o) => o.textContent)).toEqual(RELATIONSHIP_KEYS.map((k) => RELATIONSHIP_GROUPS[k].displayVi));
  });
});

describe('validateWish', () => {
  it('trims a valid wish and keeps its line breaks', () => {
    expect(validateWish({ fullName: '  Nguyễn  Văn An ', relationship: 'bride_family', message: ' Chúc mừng!\nTrăm năm. ' })).toEqual({
      ok: true, errors: {}, submission: { fullName: 'Nguyễn Văn An', contact: 'gia đình cô dâu', message: 'Chúc mừng!\nTrăm năm.' },
    });
  });
  it.each([
    ['fullName', { ...good, fullName: 'A' }],
    ['relationship', { ...good, relationship: '' }],
    ['message', { ...good, message: '   ' }],
    ['message', { ...good, message: 'x'.repeat(1001) }],
  ])('flags %s', (field, input) => {
    const r = validateWish(input);
    expect(r.ok).toBe(false);
    expect(Object.keys(r.errors)).toEqual([field]);
  });
});

describe('submitWish', () => {
  it('POSTs a WISH_ADD action as text/plain JSON', async () => {
    const fetchImpl = vi.fn(async () => new Response(JSON.stringify({ ok: true, operation: 'INSERTED' })));
    await submitWish(WEBHOOK, sent, fetchImpl);
    const [url, init] = fetchImpl.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe(WEBHOOK);
    expect((init.headers as Record<string, string>)['Content-Type']).toBe('text/plain;charset=utf-8');
    expect(JSON.parse(String(init.body))).toEqual({ action: 'WISH_ADD', ...sent });
  });
  it('throws on script errors, HTTP errors and a missing webhook', async () => {
    await expect(submitWish(WEBHOOK, sent, async () => new Response(JSON.stringify({ ok: false, error: 'Unknown action' })))).rejects.toThrow(/Unknown action/);
    await expect(submitWish(WEBHOOK, sent, async () => new Response('x', { status: 500 }))).rejects.toThrow();
    await expect(submitWish('', sent, vi.fn())).rejects.toThrow();
  });
});

describe('Google Form for wishes', () => {
  const wishForm = { formId: 'FORM123', entryFullName: '11', entryContact: '22', entryMessage: '33' };

  it('posts entry.* fields to the formResponse endpoint', async () => {
    const fetchImpl = vi.fn(async () => new Response(null));
    await submitWishForm(wishForm, sent, fetchImpl);
    const [url, init] = fetchImpl.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe('https://docs.google.com/forms/d/e/FORM123/formResponse');
    expect(init).toMatchObject({ method: 'POST', mode: 'no-cors' });
    expect(Object.fromEntries(init.body as URLSearchParams)).toEqual({ 'entry.11': sent.fullName, 'entry.22': sent.contact, 'entry.33': sent.message });
  });

  it.each([
    ['a complete form wins over the webhook', wishForm, 'https://docs.google.com/forms/d/e/FORM123/formResponse'],
    ['an incomplete form falls back to the webhook', { ...wishForm, entryMessage: '' }, WEBHOOK],
  ])('%s', async (_name, form, expected) => {
    const page = renderWishPage({ config: { ...DEFAULT_CONFIG, rsvpWebhookUrl: WEBHOOK, wishForm: form }, photos: [], seatingZones: SEATING_ZONES, builtAt: '' });
    document.documentElement.innerHTML = page.replace(/^[\s\S]*?<html[^>]*>/, '').replace(/<\/html>\s*$/, '');
    const fetchImpl = vi.fn(async () => new Response(JSON.stringify({ ok: true })));
    initWishPage(document, { fetchImpl, navigate: vi.fn(), redirectDelayMs: 60_000 });
    fill(good);
    submit();
    await vi.waitFor(() => expect(fetchImpl).toHaveBeenCalled());
    expect((fetchImpl.mock.calls[0] as unknown as [string])[0]).toBe(expected);
  });
});

describe('initWishPage', () => {
  beforeEach(() => { mount(); vi.useFakeTimers(); });
  afterEach(() => vi.useRealTimers());

  it('shows inline errors and does not submit an empty form', () => {
    const fetchImpl = vi.fn();
    initWishPage(document, { fetchImpl, navigate: vi.fn() });
    submit();
    expect(fetchImpl).not.toHaveBeenCalled();
    for (const id of ['fullName', 'relationship', 'message']) expect(document.getElementById(id)!.getAttribute('aria-invalid'), id).toBe('true');
  });

  it('plays the send animation, thanks the guest and returns home', async () => {
    const navigate = vi.fn();
    const animateSend = vi.fn(async () => {});
    initWishPage(document, { fetchImpl: async () => new Response(JSON.stringify({ ok: true })), navigate, animateSend, redirectDelayMs: 5000 });
    fill(good);
    submit();
    await vi.waitFor(() => expect($<HTMLElement>('.rsvp__thanks').hidden).toBe(false));
    expect(animateSend).toHaveBeenCalled();
    expect($<HTMLElement>('.rsvp__thanks').textContent).toContain('Nguyễn Văn An');
    vi.advanceTimersByTime(5000);
    expect(navigate).toHaveBeenCalledWith('../');
  });

  it('keeps the form when sending fails', async () => {
    initWishPage(document, { fetchImpl: async () => { throw new TypeError('Failed to fetch'); }, navigate: vi.fn() });
    fill(good);
    submit();
    await vi.waitFor(() => expect($<HTMLElement>('.rsvp__message').textContent!.length).toBeGreaterThan(0));
    expect($<HTMLButtonElement>('.rsvp__submit').disabled).toBe(false);
    expect($<HTMLButtonElement>('.rsvp__submit').textContent).toBe('Gửi lời chúc');
  });
});
