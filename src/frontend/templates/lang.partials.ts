/**
 * One URL, three languages. A page carries its Vietnamese body plus an inert <template> per other language.
 * The head script picks the language (?lang= > localStorage > Vietnamese) before first paint; the body script
 * swaps the matching template in before the page's module script runs. Switching reloads the page.
 */
import { escapeHtml } from '../../shared/html';
import { currentLang, tr, DEFAULT_LANG, HTML_LANG, LANGS, LANG_PARAM, LANG_STORAGE_KEY, type Lang, type TargetLang } from '../../shared/i18n/index';

const LABELS: Record<Lang, { short: string; name: string }> = {
  vi: { short: 'VI', name: 'Tiếng Việt' },
  en: { short: 'EN', name: 'English' },
};

export function languageSwitcher(): string {
  const active = currentLang();
  const buttons = LANGS.map(
    (l) => `<button type="button" class="lang-switch__btn" data-set-lang="${l}" lang="${HTML_LANG[l]}" aria-label="${LABELS[l].name}" aria-pressed="${l === active}">${LABELS[l].short}</button>`,
  ).join('');
  return `<div class="lang-switch" role="group" aria-label="${escapeHtml(tr('Chọn ngôn ngữ'))}">${buttons}</div>`;
}

export function languageHeadScript(): string {
  const cfg = JSON.stringify({ langs: LANGS, html: HTML_LANG, param: LANG_PARAM, key: LANG_STORAGE_KEY, def: DEFAULT_LANG });
  return `<style>html[data-lang-pending] body{visibility:hidden}</style>
<script data-lang-script>(function(c,d){
function norm(v){v=String(v||'').toLowerCase().split(/[-_]/)[0];return c.langs.indexOf(v)<0?null:v}
var fromUrl=norm(new URLSearchParams(location.search).get(c.param)),stored=null;
try{if(fromUrl)localStorage.setItem(c.key,fromUrl);stored=norm(localStorage.getItem(c.key))}catch(e){}
var lang=fromUrl||stored||c.def;
d.documentElement.lang=c.html[lang];
if(lang!==c.def)d.documentElement.setAttribute('data-lang-pending',lang);
d.addEventListener('click',function(e){
var b=e.target.closest&&e.target.closest('[data-set-lang]');if(!b)return;
var next=b.getAttribute('data-set-lang');if(next===lang)return;
try{localStorage.setItem(c.key,next)}catch(err){}
var u=new URL(location.href);u.searchParams.set(c.param,next);location.replace(u.href)});
})(${cfg},document)</script>`;
}

export interface LocalizedBody {
  lang: TargetLang;
  title: string;
  description: string;
  body: string;
}

/** The inert per-language bodies and the script that swaps the chosen one in (placed at the end of <body>). */
export function languageBodies(alternates: LocalizedBody[]): string {
  const templates = alternates
    .map((a) => `<template data-lang-body="${a.lang}" data-title="${escapeHtml(a.title)}" data-description="${escapeHtml(a.description)}">${a.body}</template>`)
    .join('\n');
  return `${templates}
<script data-lang-script>(function(d){
var h=d.documentElement,lang=h.getAttribute('data-lang-pending');if(!lang)return;
var t=d.querySelector('template[data-lang-body="'+lang+'"]');
if(t){d.title=t.getAttribute('data-title');var m=d.querySelector('meta[name="description"]');if(m)m.content=t.getAttribute('data-description');d.body.replaceChildren(t.content)}
else h.lang=${JSON.stringify(HTML_LANG[DEFAULT_LANG])};
h.removeAttribute('data-lang-pending');
})(document)</script>`;
}
