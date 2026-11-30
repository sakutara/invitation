/** Deterministic Vietnamese date formatting from the wall-clock part of an ISO string (no TZ conversion). */
import { currentLang, type Lang } from './i18n/index';
import type { MonthGrid } from './wedding-calendar';

const WEEKDAYS: Record<Lang, string[]> = {
  vi: ['Chủ Nhật', 'Thứ Hai', 'Thứ Ba', 'Thứ Tư', 'Thứ Năm', 'Thứ Sáu', 'Thứ Bảy'],
  en: ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'],
};
/** Monday-first calendar column headers. */
const WEEKDAY_HEADERS: Record<Lang, string[]> = {
  vi: ['T2', 'T3', 'T4', 'T5', 'T6', 'T7', 'CN'],
  en: ['Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa', 'Su'],
};
const MONTHS_EN = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

export function calendarLabels(g: MonthGrid) {
  return {
    weekdays: WEEKDAY_HEADERS[currentLang()],
    /** Placeholders of the month title / calendar description. */
    vars: { month: String(g.month).padStart(2, '0'), monthNumber: g.month, monthName: MONTHS_EN[g.month - 1], year: g.year, day: g.day },
  };
}

export function formatViDateTime(iso: string): { time: string; weekday: string; date: string } {
  const m = /^(\d{4})-(\d{2})-(\d{2})(?:T(\d{2}):(\d{2}))?/.exec(iso ?? '');
  if (!m) return { time: '', weekday: '', date: iso ?? '' };
  const [, y, mo, d, hh = '00', mm = '00'] = m;
  const weekday = WEEKDAYS[currentLang()][new Date(Date.UTC(+y, +mo - 1, +d)).getUTCDay()];
  return { time: `${hh}:${mm}`, weekday, date: `${d}/${mo}/${y}` };
}

export function formatViDateLong(iso: string): string {
  const f = formatViDateTime(iso);
  return [f.time, f.weekday && `${f.weekday}, ${f.date}`].filter(Boolean).join(' · ');
}
