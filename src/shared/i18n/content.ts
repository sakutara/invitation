/**
 * Editable CMS content (names of events, addresses, story, invitation wording…) in the other languages.
 * The translations live in a "memory" keyed by the Vietnamese source string (i18n/content.json), filled by the
 * build (backend/translator.ts). A string without a translation stays Vietnamese.
 */
import { resolveInvitation } from '../default-config';
import type { EventDetails, InvitationContent, PhotoRecord, SeatingZone, WeddingConfig } from '../types';
import type { TargetLang } from './index';

export type TranslationMemory = Record<string, Partial<Record<TargetLang, string>>>;

/** Person names, initials and phone numbers are never translated. */
const KEEP = new Set<keyof InvitationContent>(['monogram', 'groomPhone', 'bridePhone']);

interface Content {
  config: WeddingConfig;
  photos: PhotoRecord[];
  seatingZones: SeatingZone[];
}

/** Applies `fn` to every translatable string and returns the new data; the single list of what gets translated. */
export function mapContent<T extends Content>(data: T, fn: (text: string) => string): T {
  const s = (v: string) => (v && v.trim() ? fn(v) : v);
  const opt = (v: string | undefined) => (v === undefined ? v : s(v));
  const c = data.config;
  const parents = (p: WeddingConfig['groomParents']) => ({ father: s(p.father), mother: s(p.mother), address: s(p.address) });
  const event = (e: EventDetails): EventDetails => ({
    ...e,
    title: s(e.title),
    venueName: s(e.venueName),
    ...(e.hallName ? { hallName: opt(e.hallName) } : {}),
    address: s(e.address),
  });
  // Resolve first so default and derived wording is translated too.
  const invitation = { ...resolveInvitation(c) };
  for (const k of Object.keys(invitation) as (keyof InvitationContent)[]) if (!KEEP.has(k)) invitation[k] = s(invitation[k]);
  return {
    ...data,
    config: {
      ...c,
      groomParents: parents(c.groomParents),
      brideParents: parents(c.brideParents),
      headline: s(c.headline),
      story: s(c.story),
      ceremony: event(c.ceremony),
      reception: event(c.reception),
      invitation,
    },
    photos: data.photos.map((p) => ({ ...p, caption: s(p.caption) })),
    seatingZones: data.seatingZones.map((z) => ({ ...z, nameVi: s(z.nameVi), tableRange: s(z.tableRange) })),
  };
}

const keyOf = (text: string) => text.normalize('NFC').trim();

export function localizeData<T extends Content>(data: T, lang: TargetLang, memory: TranslationMemory): T {
  return mapContent(data, (text) => memory[keyOf(text)]?.[lang] || text);
}

/** Source strings of `data` that lack at least one translation. */
export function missingStrings(data: Content, memory: TranslationMemory, langs: readonly TargetLang[]): string[] {
  const missing = new Set<string>();
  mapContent(data, (text) => {
    const key = keyOf(text);
    if (langs.some((l) => !memory[key]?.[l])) missing.add(key);
    return text;
  });
  return [...missing];
}
