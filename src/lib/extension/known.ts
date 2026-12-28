// What tells one work from another, and the small list with which the extension marks what is already
// in the library while Qipu is closed (docs/ui-spec.md §11). The list holds no readable titles, only
// fingerprints, and nothing about interviews, fieldnotes or any source but web pages and posts.

import { deriveFromCsl } from '@/data/derive';
import { WEB_SOURCE_TYPES, type Item } from '@/data/types';
import { foldText } from '@/lib/format';
import { linkKey } from '@/lib/links';
import { cleanDoi, isbn13 } from '@/lib/lookup/identify';
import type { CaptureKeys } from './protocol';

/** One item of the library, as the extension knows it. */
export interface Known {
  id: string;
  /** It has its PDF. */
  pdf: boolean;
  trash: boolean;
  keys: string[];
}

/** Which keys count, best first: DOI, ISBN, link, title with its year. */
const ORDER = ['d', 'i', 'l', 't'] as const;

/**
 * A work's keys: "d:10.1234/x", "i:978…" (whole books only: a chapter carries its book's), "l:site/page",
 * "t:title|year". Web pages and posts count only by their link.
 */
export function workKeys(what: CaptureKeys, onlyLink = false): string[] {
  const { csl } = what;
  const keys: string[] = [];
  const link = csl.URL && linkKey(csl.URL);
  if (!onlyLink) {
    if (csl.DOI) keys.push(`d:${(cleanDoi(csl.DOI) ?? csl.DOI).toLowerCase()}`);
    if (what.type === 'book') for (const x of (csl.ISBN ?? '').split(/[,;]|\s{2,}/)) if (x.trim()) keys.push(`i:${isbn13(x)}`);
    const title = foldText(what.title);
    if (title) keys.push(`t:${title}|${deriveFromCsl(csl).year ?? ''}`);
  }
  if (link) keys.push(`l:${link}`);
  return keys;
}

export const hasPdf = (item: Item): boolean => item.contentSource === 'drive_pdf' && !!item.drive;

export const itemKeys = (item: Item): string[] => (item.kind === 'note' ? [] : workKeys(item, item.kind === 'source'));

const hasDoi = (keys: string[]) => keys.some((k) => k.startsWith('d:'));

/**
 * The first of `list` that is the same work: the same DOI; the same ISBN; the same link; or the same
 * title and year. Two works with different DOIs are two, whatever their link or title say.
 */
export function findByKeys<T>(list: T[], keysOf: (x: T) => string[], keys: string[]): T | undefined {
  if (!keys.length) return undefined;
  const mine = new Set(keys);
  const both = hasDoi(keys);
  for (const kind of ORDER) {
    if (!keys.some((k) => k.startsWith(`${kind}:`))) continue;
    const found = list.find((x) => {
      const theirs = keysOf(x);
      return theirs.some((k) => k[0] === kind && mine.has(k)) && !((kind === 'l' || kind === 't') && both && hasDoi(theirs));
    });
    if (found) return found;
  }
  return undefined;
}

/** A key that says nothing by itself: "t:machos que se la bancan|2015" → "t:9f3c…". (FNV-1a, twice.) */
export function fingerprint(key: string): string {
  let a = 0x811c9dc5;
  let b = 0x1b873593;
  for (let i = 2; i < key.length; i++) {
    const c = key.charCodeAt(i);
    a = Math.imul(a ^ c, 0x01000193);
    b = Math.imul(b ^ c, 0x85ebca6b);
    b ^= b >>> 13;
  }
  return key.slice(0, 2) + (a >>> 0).toString(36) + (b >>> 0).toString(36).padStart(7, '0');
}

export const fingerprints = (what: CaptureKeys): string[] => workKeys(what).map(fingerprint);

/** The list for the extension. */
export function knownList(library: Item[], trash: Item[]): Known[] {
  const entry =
    (inTrash: boolean) =>
    (i: Item): Known => ({ id: i.id, pdf: hasPdf(i), trash: inTrash, keys: itemKeys(i).map(fingerprint) });
  const listed = (i: Item) => i.kind === 'bibliography' || (i.kind === 'source' && WEB_SOURCE_TYPES.includes(i.type));
  return [...library.filter(listed).map(entry(false)), ...trash.filter(listed).map(entry(true))].filter((k) => k.keys.length);
}

/** What the list says of a work: in the library, or else in the trash. */
export function findKnown(list: Known[], keys: string[]): Known | undefined {
  const of = (k: Known) => k.keys;
  return findByKeys(list.filter((k) => !k.trash), of, keys) ?? findByKeys(list.filter((k) => k.trash), of, keys);
}
