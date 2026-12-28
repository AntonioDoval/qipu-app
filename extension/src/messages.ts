// What the extension's own parts say to each other. (With Qipu: src/lib/extension/protocol.ts.)

import type { Ask, Capture, CaptureKeys, FoundItem, FromQipu, LibraryContext, Outcome, PdfOutcome, Same } from '@/lib/extension/protocol';
import type { RawPage } from './grab';
import type { Hit } from './hit';
import { NOTHING, type Kept } from './marks';

/** Where a PDF may be: in the file of this number (openPdf), or at these addresses, better from this tab. */
export interface PdfPlan {
  file?: boolean;
  urls: string[];
  tabId?: number;
}

/** From the window, or from the buttons in a list, to the background. */
export type Request =
  | { do: 'context'; keys: CaptureKeys }
  /** Kept at once; how it went arrives in storage (OUTCOMES). Only from the window. */
  | { do: 'save'; capture: Capture; pdf?: PdfPlan }
  /** The same for a result of a list, once its details are looked up. `keys`: its fingerprints. */
  /** `page`: its own page, when it could be read from the list's site. */
  | { do: 'capture'; id: string; hit: Hit; keys: string[]; page?: RawPage }
  /** The PDF of a reference that has none. `id`: a new number, to follow it. */
  | { do: 'addPdf'; id: string; itemId: string; pdf: PdfPlan }
  /** Fetches the PDF open in a tab and keeps it under this number (files.ts). Only from the window. */
  /** `sure`: it is a PDF, so the browser's permission may be asked for. */
  | { do: 'openPdf'; id: string; tabId: number; url: string; sure: boolean }
  /** The article's own page, from its PDF's address (homePage.ts). Only from the window. */
  | { do: 'readHome'; tabId: number; url: string }
  /** Opens Qipu behind, if it is closed. Only from the window. */
  | { do: 'find'; text: string; keys: CaptureKeys }
  /** Ask for the browser's permission to fetch PDFs. */
  | { do: 'allow' }
  /** Hand over again what is waiting. */
  | { do: 'retry' }
  | { do: 'undo'; itemId: string }
  | { do: 'arrange'; itemId: string; projectIds: string[]; tags: string[] }
  | { do: 'restore'; itemId: string }
  | { do: 'open'; itemId: string; restore: boolean }
  /** Bring Qipu's tab to the front (to sign in). */
  | { do: 'show' };

export interface Replies {
  /** `library`: null when Qipu is not open, or not ready. */
  context: { same: Same | null; library: LibraryContext | null };
  save: null;
  /** `open`: Qipu is open, so it is a matter of moments. */
  /** `urls`: where its PDF may be, when it isn't being fetched. */
  capture: { title: string; open: boolean; urls: string[] };
  addPdf: null;
  /** Whether there was one. */
  openPdf: boolean;
  readHome: RawPage | null;
  find: FoundItem[];
  allow: boolean;
  retry: null;
  undo: null;
  arrange: null;
  restore: null;
  open: null;
  show: null;
}

/** chrome.storage.session: the tabs where the person asked for the buttons, and the site they were on. */
export const LISTS = 'lists';
export type Lists = Record<number, string>;
/** From the window to the script with the buttons: how many works does this page list? */
export const COUNT = 'qipu:count';

/** The error when something needs Qipu open. */
export const CLOSED = 'closed';

/** From the background to the script on Qipu's page: a question (with a file sent before, for "attach"), or a part of a file. */
export type ToBridge = { ask: Ask; within?: number; file?: string } | { file: string; first: boolean; part: string };

/** From the script on Qipu's page to the background, when Qipu speaks first. */
export interface News {
  news: Exclude<FromQipu, { n: string }>;
}

/** chrome.storage.local: what is kept (marks.ts), how the last captures went, and Qipu's language. */
export const OUTCOMES = 'outcomes';
export const LOCALE = 'locale';
export type Outcomes = [captureId: string, outcome: Outcome][];
export const PDF_OUTCOMES = 'pdfOutcomes';
export type PdfOutcomes = [jobId: string, outcome: PdfOutcome][];

export const KEPT_KEYS = Object.keys(NOTHING) as (keyof Kept)[];
export const readKept = async (): Promise<Kept> => ({ ...NOTHING, ...(await chrome.storage.local.get(KEPT_KEYS)) });
export const readOutcomes = async (): Promise<Outcomes> => ((await chrome.storage.local.get(OUTCOMES))[OUTCOMES] ?? []) as Outcomes;

export const readPdfOutcomes = async (): Promise<PdfOutcomes> => ((await chrome.storage.local.get(PDF_OUTCOMES))[PDF_OUTCOMES] ?? []) as PdfOutcomes;

export async function request<R extends Request>(r: R): Promise<Replies[R['do']]> {
  const reply: { ok: true; value: Replies[R['do']] } | { ok: false; error: string } = await chrome.runtime.sendMessage(r);
  if (!reply.ok) throw new Error(reply.error);
  return reply.value;
}
