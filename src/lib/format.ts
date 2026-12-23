// Display formats shared by the library list, the top bar and the panels.

import type { CslData, CslName, Item } from '@/data/types';

function nameOf(n: CslName): string {
  return (n.family ?? n.literal ?? n.given ?? '').trim();
}

/** "Malinowski" · "Alberti & Mayer" · "Mayer et al." (authors, else editors, else interviewers). */
export function authorsShort(csl: CslData): string {
  const people = [csl.author, csl.editor, csl.interviewer].find((list) => list && list.length > 0) ?? [];
  const names = people.map(nameOf).filter(Boolean);
  if (names.length === 0) return '';
  if (names.length === 1) return names[0];
  if (names.length === 2) return `${names[0]} & ${names[1]}`;
  return `${names[0]} et al.`;
}

/** Cut to `max` characters, adding "…" only when something was actually cut. */
export function trimLabel(text: string, max = 15): string {
  const t = text.trim();
  return t.length > max ? t.slice(0, max).trimEnd() + '…' : t;
}

type Named = Pick<Item, 'kind' | 'title' | 'csl' | 'year'>;

/** "Malinowski, 1922" ("Malinowski" without a year); empty without an author. */
function authorYear(item: Named): string {
  const authors = authorsShort(item.csl);
  return authors && item.year != null ? `${authors}, ${item.year}` : authors;
}

/** The phone's header: "Malinowski, 1922"; notes and texts without an author, the title. */
export function phoneLabel(item: Named): string {
  return (item.kind !== 'note' && authorYear(item)) || item.title.trim();
}

/** Top bar, uncut (the bar shortens it to the room it has): "Malinowski, 1922: “Argonauts”"; notes and texts without an author, the title. */
export function fullLabel(item: Named): string {
  const who = item.kind === 'note' ? '' : authorYear(item);
  return who ? `${who}: “${item.title.trim()}”` : item.title.trim();
}

/** Browser tab: "Malinowski, 1922" for bibliography; the title for the rest, or without an author. */
export function tabLabel(item: Named): string {
  return (item.kind === 'bibliography' && authorYear(item)) || item.title;
}

/** Short name of an item (the ← Back tooltip): "Malinowski, 1922" for texts, the title for notes. */
export function shortLabel(item: Named): string {
  if (item.kind === 'note') return trimLabel(item.title);
  const authors = authorsShort(item.csl);
  if (!authors) return trimLabel(item.title);
  return item.year != null ? `${trimLabel(authors)}, ${item.year}` : trimLabel(authors);
}

const DAY = 24 * 60 * 60 * 1000;

/**
 * "14:32" today → "Yesterday" / "Ayer" → weekday within 6 days → "12 Mar" this year → "12 Mar 2024".
 * `yesterday` is the translated word, passed in so this stays independent of the i18n library.
 */
export function smartDate(value: string | Date, locale: string, yesterday: string, now: Date = new Date()): string {
  const d = typeof value === 'string' ? new Date(value) : value;
  const startOf = (x: Date) => new Date(x.getFullYear(), x.getMonth(), x.getDate()).getTime();
  const days = Math.round((startOf(now) - startOf(d)) / DAY);
  if (days === 0) return d.toLocaleTimeString(locale, { hour: '2-digit', minute: '2-digit' });
  if (days === 1) return yesterday;
  if (days > 1 && days < 7) return d.toLocaleDateString(locale, { weekday: 'short' });
  if (d.getFullYear() === now.getFullYear()) return d.toLocaleDateString(locale, { day: 'numeric', month: 'short' });
  return d.toLocaleDateString(locale, { day: 'numeric', month: 'short', year: 'numeric' });
}

/** "now", "2 minutes ago", "3 hours ago", "yesterday", in the interface language (for "Saved …"). */
export function timeAgo(value: string | Date, locale: string, now: Date = new Date()): string {
  const d = typeof value === 'string' ? new Date(value) : value;
  const seconds = Math.round((d.getTime() - now.getTime()) / 1000);
  const rtf = new Intl.RelativeTimeFormat(locale, { numeric: 'auto' });
  if (Math.abs(seconds) < 45) return rtf.format(0, 'second');
  const minutes = Math.round(seconds / 60);
  if (Math.abs(minutes) < 60) return rtf.format(minutes, 'minute');
  const hours = Math.round(minutes / 60);
  if (Math.abs(hours) < 24) return rtf.format(hours, 'hour');
  return rtf.format(Math.round(hours / 24), 'day');
}

/** Full date and time, for tooltips. */
export function fullDate(value: string | Date, locale: string): string {
  const d = typeof value === 'string' ? new Date(value) : value;
  return d.toLocaleString(locale, { dateStyle: 'medium', timeStyle: 'short' });
}

/** "today, 14:20", "Tuesday, 14:20" (this week) or the full date: since when something is waiting. */
export function sinceWhen(value: string | Date, locale: string, now: Date = new Date()): string {
  const d = typeof value === 'string' ? new Date(value) : value;
  const time = d.toLocaleTimeString(locale, { hour: 'numeric', minute: '2-digit' });
  if (d.toDateString() === now.toDateString()) return `${new Intl.RelativeTimeFormat(locale, { numeric: 'auto' }).format(0, 'day')}, ${time}`;
  if (now.getTime() - d.getTime() < 6 * 24 * 3600 * 1000) return `${d.toLocaleDateString(locale, { weekday: 'long' })}, ${time}`;
  return fullDate(d, locale);
}

// Letters that are not "letter + accent" in Unicode, so removing accents alone misses them.
// Same as Postgres unaccent: ł→l, ø→o, æ→ae, ß→ss…
const SPECIAL_LETTERS: Record<string, string> = {
  ł: 'l', Ł: 'l', ø: 'o', Ø: 'o', đ: 'd', Đ: 'd', ð: 'd', Ð: 'd', ħ: 'h', ı: 'i',
  æ: 'ae', Æ: 'ae', œ: 'oe', Œ: 'oe', ß: 'ss', þ: 'th', Þ: 'th',
};

/** Lower case, without accents: for comparing text the way the database search does. */
export function foldText(text: string): string {
  return text
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .replace(/[łŁøØđĐðÐħıæÆœŒßþÞ]/g, (c) => SPECIAL_LETTERS[c])
    .toLowerCase()
    .trim();
}

export interface SnippetPart {
  text: string;
  match: boolean;
}

/** Search snippets mark matches with ⟦ ⟧. Split them into parts to render safely (no HTML). */
export function splitSnippet(snippet: string): SnippetPart[] {
  const parts: SnippetPart[] = [];
  for (const piece of snippet.split(/(⟦[^⟧]*⟧)/)) {
    if (!piece) continue;
    if (piece.startsWith('⟦') && piece.endsWith('⟧')) parts.push({ text: piece.slice(1, -1), match: true });
    else parts.push({ text: piece, match: false });
  }
  return parts;
}

/** Every author in full: "Giorgio Alberti, Enrique Mayer" (else editors, else interviewers). */
export function authorsFull(csl: CslData): string {
  const people = [csl.author, csl.editor, csl.interviewer].find((list) => list && list.length > 0) ?? [];
  return people
    .map((n) => n.literal?.trim() || [n.given, n.family].filter(Boolean).join(' ').trim())
    .filter(Boolean)
    .join(', ');
}
