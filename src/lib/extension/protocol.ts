// What Qipu's browser extension (extension/) and Qipu say to each other (docs/ui-spec.md §11,
// *Browser extension*). The extension never touches the library: it hands over what it read on a
// page, and Qipu saves it. Both sides import this file, so they always agree.
//
// The way: popup → the extension's background → its script on Qipu's page (extension/src/bridge.ts)
// → window.postMessage → components/extension/ExtensionBridge.tsx, and back.

import { CSL_FIELDS } from '@/components/details/detailsDraft';
import { BIBLIOGRAPHY_TYPES, type CslData, type CslDate, type CslName } from '@/data/types';
import type { Known } from './known';

/** Goes with every message, so a later Qipu can tell an older extension apart. Raise it when what they say changes. */
export const EXTENSION_PROTOCOL = 4;

/** A reference read on a page, on its way to the library. */
export interface Capture {
  /** Its own number: the same capture sent twice is saved once. */
  id: string;
  type: string;
  title: string;
  csl: CslData;
  projectIds: string[];
  tags: string[];
  /** Save it even if the library already has it ("Add anyway"). */
  anyway: boolean;
}

/** What tells one work from another. */
export type CaptureKeys = Pick<Capture, 'type' | 'title' | 'csl'>;

export interface Same {
  itemId: string;
  title: string;
  inTrash: boolean;
  hasPdf: boolean;
}

export type Outcome =
  | { state: 'saved'; itemId: string; title: string }
  | ({ state: 'already' } & Same)
  /** `retry`: it could not be saved now and is kept; otherwise what arrived made no sense and is dropped. */
  | { state: 'failed'; error: string; retry: boolean };

/** What became of a reference's PDF. */
export type PdfOutcome =
  /** `other`: it says another DOI or ISBN than the reference's. */
  | { state: 'attached'; other: boolean }
  | {
      state: 'failed';
      /**
       * `site`: the site gave no PDF. `permission`: the browser doesn't let the extension fetch it.
       * `drive`: Qipu has no Google Drive or no folder yet, so it is kept for later. `gone`: the
       * reference is not there any more. `error`: anything else.
       */
      why: 'site' | 'permission' | 'drive' | 'gone' | 'error';
      /** What went wrong; for `site`, what it answered. */
      error?: string;
      /** Where the person can try it. */
      url?: string;
    };

/** What the window shows from the library while Qipu is open. Asked each time, never kept. */
export interface LibraryContext {
  same: Same | null;
  /** `name`: with its parents, "Thesis / Chapter 2". */
  projects: { id: string; name: string }[];
  tags: string[];
}

/** One of the library's references, to choose from. */
export interface FoundItem {
  itemId: string;
  title: string;
  /** "Mayer, 2002". */
  by: string;
  /** It has its file: it can't take another. */
  hasFile: boolean;
}

export type Ask =
  /** Is Qipu there, signed in and with its library loaded? */
  | { do: 'hello' }
  /** `itemId`: the item the extension believes it is. */
  | { do: 'context'; keys: CaptureKeys; itemId?: string }
  /** The references with these words, or with none, the ones a PDF of this work may belong to (find.ts). */
  | { do: 'find'; text: string; keys: CaptureKeys | null }
  | { do: 'save'; capture: Capture }
  /** Only for a reference without a PDF. `pdf` is put in by the script on Qipu's page. */
  | { do: 'attach'; itemId: string; pdf?: ArrayBuffer }
  /** Only for what the extension saved: it goes to Qipu's trash. */
  | { do: 'undo'; itemId: string }
  /** The projects and tags of something the extension just saved, in place of the ones it has. */
  | { do: 'arrange'; itemId: string; projectIds: string[]; tags: string[] }
  | { do: 'restore'; itemId: string }
  | { do: 'open'; itemId: string; restore: boolean }
  /** Send the list of what the library has (known.ts), now and each time it changes. */
  | { do: 'follow' };

export interface Answers {
  hello: { locale: string };
  context: LibraryContext;
  find: FoundItem[];
  save: Outcome;
  attach: PdfOutcome;
  undo: null;
  arrange: null;
  restore: null;
  open: null;
  follow: null;
}

export interface ToQipu {
  to: 'qipu';
  v: number;
  n: string;
  ask: Ask;
}
export type FromQipu =
  | { from: 'qipu'; n: string; answer: unknown }
  | { from: 'qipu'; n: string; error: string }
  /** The library has just loaded: what was waiting can be sent. */
  | { from: 'qipu'; ready: true; locale: string }
  | { from: 'qipu'; known: Known[] }
  /** The library was erased from this browser: the extension forgets what it kept, too. */
  | { from: 'qipu'; erased: true };

const isRecord = (x: unknown): x is Record<string, unknown> => typeof x === 'object' && x !== null && !Array.isArray(x);

export const isToQipu = (x: unknown): x is ToQipu => isRecord(x) && x.to === 'qipu' && typeof x.n === 'string' && isRecord(x.ask);
export const isFromQipu = (x: unknown): x is FromQipu => isRecord(x) && x.from === 'qipu';

// ── What arrives is not trusted ──────────────────────────────────────────────
// A web page wrote it. Only the fields Qipu knows pass, as plain text of a reasonable length.

const MAX_TEXT = 1_000;
const MAX_LONG_TEXT = 20_000; // an abstract
const MAX_PEOPLE = 300;

function text(x: unknown, max = MAX_TEXT): string {
  if (typeof x !== 'string') return '';
  return x.replace(/[\u0000-\u001f\u007f\u200b\u2028\u2029\ufeff]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, max);
}

/** A web address (http or https), or ''. */
export function webAddress(x: unknown): string {
  const t = text(x, 2_000);
  try {
    const url = new URL(t);
    return url.protocol === 'https:' || url.protocol === 'http:' ? url.href : '';
  } catch {
    return '';
  }
}

function people(x: unknown): CslName[] {
  if (!Array.isArray(x)) return [];
  return x
    .slice(0, MAX_PEOPLE)
    .filter(isRecord)
    .map((p): CslName => {
      const family = text(p.family, 200);
      const given = text(p.given, 200);
      const literal = text(p.literal, 200);
      return family ? { family, ...(given ? { given } : {}) } : { literal: literal || given };
    })
    .filter((p) => p.family || p.literal);
}

function date(x: unknown): CslDate | undefined {
  if (!isRecord(x)) return undefined;
  const parts = x['date-parts'];
  const first: unknown = Array.isArray(parts) ? parts[0] : undefined;
  if (Array.isArray(first)) {
    const numbers = first.slice(0, 3).map(Number);
    if (numbers.length && numbers.every((n) => Number.isInteger(n) && Math.abs(n) < 10_000)) return { 'date-parts': [numbers] };
  }
  const literal = text(x.literal, 100);
  return literal ? { literal } : undefined;
}

export function cleanKeys(x: unknown): CaptureKeys | null {
  if (!isRecord(x)) return null;
  const type = (BIBLIOGRAPHY_TYPES as readonly string[]).includes(x.type as string) ? (x.type as string) : 'article-journal';
  const from = isRecord(x.csl) ? x.csl : {};
  const csl: CslData = {};
  const author = people(from.author);
  const editor = people(from.editor);
  const issued = date(from.issued);
  const accessed = date(from.accessed);
  if (author.length) csl.author = author;
  if (editor.length) csl.editor = editor;
  if (issued) csl.issued = issued;
  if (accessed) csl.accessed = accessed;
  for (const field of CSL_FIELDS) {
    const value = field === 'URL' ? webAddress(from[field]) : text(from[field], field === 'abstract' ? MAX_LONG_TEXT : MAX_TEXT);
    if (value) csl[field] = value;
  }
  return { type, title: text(x.title), csl };
}

export const words = (x: unknown): string[] => (Array.isArray(x) ? x.slice(0, 100).map((t) => text(t, 200)).filter(Boolean) : []);

/** What arrived, made safe; null when it is not a reference (no number, or no title). */
export function cleanCapture(x: unknown): Capture | null {
  const keys = cleanKeys(x);
  if (!keys?.title || !isRecord(x)) return null;
  const id = text(x.id, 100);
  if (!/^[0-9a-f-]{36}$/i.test(id)) return null;
  return { id, ...keys, projectIds: words(x.projectIds), tags: words(x.tags), anyway: x.anyway === true };
}
