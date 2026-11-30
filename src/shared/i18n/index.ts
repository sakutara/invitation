/**
 * Site languages. Vietnamese is the source language: UI wording is written as tr('<Vietnamese>') and looked up in
 * ./ui.ts for English. The build renders each page once per language (withLang); in the browser the
 * language is <html lang>, set before first paint by the language script (frontend/templates/lang.partials.ts).
 */
import { UI } from './ui';

export const LANGS = ['vi', 'en'] as const;
export type Lang = (typeof LANGS)[number];
export type TargetLang = Exclude<Lang, 'vi'>;
export const TARGET_LANGS: TargetLang[] = ['en'];
export const DEFAULT_LANG: Lang = 'vi';
export const LANG_PARAM = 'lang';
export const LANG_STORAGE_KEY = 'wedding-lang';
export const HTML_LANG: Record<Lang, string> = { vi: 'vi', en: 'en' };

/** 'en-US' -> 'en', 'EN' -> 'en', unsupported -> null. */
export function normalizeLang(value: string | null | undefined): Lang | null {
  const v = String(value ?? '').trim().toLowerCase().split(/[-_]/)[0];
  return (LANGS as readonly string[]).includes(v) ? (v as Lang) : null;
}

let forced: Lang | null = null;

export function currentLang(): Lang {
  if (forced) return forced;
  const html = typeof document !== 'undefined' ? document.documentElement?.getAttribute('lang') : null;
  return normalizeLang(html) ?? DEFAULT_LANG;
}

/** Runs a synchronous render in the given language. */
export function withLang<T>(lang: Lang, fn: () => T): T {
  const previous = forced;
  forced = lang;
  try {
    return fn();
  } finally {
    forced = previous;
  }
}

/** UI wording in the current language; `{name}` placeholders are filled from `vars`. */
export function tr(vi: string, vars?: Record<string, string | number>, lang: Lang = currentLang()): string {
  const text = lang === 'vi' ? vi : (UI[vi]?.[lang] ?? vi);
  return vars ? text.replace(/\{(\w+)\}/g, (m, k) => (k in vars ? String(vars[k]) : m)) : text;
}
