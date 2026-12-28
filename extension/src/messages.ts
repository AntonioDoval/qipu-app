// What the extension's own parts say to each other. (With Qipu: src/lib/extension/protocol.ts.)

import type { Capture, CaptureKeys, FromQipu, LibraryContext, Outcome, Same } from '@/lib/extension/protocol';
import type { Hit } from './hit';
import { NOTHING, type Kept } from './marks';

/** From the window, or from the buttons in a list, to the background. */
export type Request =
  | { do: 'context'; keys: CaptureKeys }
  /** Kept at once; how it went arrives in storage (OUTCOMES). Only from the window. */
  | { do: 'save'; capture: Capture }
  /** The same for a result of a list, once its details are looked up. `keys`: its fingerprints. */
  | { do: 'capture'; id: string; hit: Hit; keys: string[] }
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
  capture: { title: string; open: boolean };
  retry: null;
  undo: null;
  arrange: null;
  restore: null;
  open: null;
  show: null;
}

/** The error when something needs Qipu open. */
export const CLOSED = 'closed';

/** From the script on Qipu's page to the background, when Qipu speaks first. */
export interface News {
  news: Exclude<FromQipu, { n: string }>;
}

/** chrome.storage.local: what is kept (marks.ts), how the last captures went, and Qipu's language. */
export const OUTCOMES = 'outcomes';
export const LOCALE = 'locale';
export type Outcomes = [captureId: string, outcome: Outcome][];

export const KEPT_KEYS = Object.keys(NOTHING) as (keyof Kept)[];
export const readKept = async (): Promise<Kept> => ({ ...NOTHING, ...(await chrome.storage.local.get(KEPT_KEYS)) });
export const readOutcomes = async (): Promise<Outcomes> => ((await chrome.storage.local.get(OUTCOMES))[OUTCOMES] ?? []) as Outcomes;

export async function request<R extends Request>(r: R): Promise<Replies[R['do']]> {
  const reply: { ok: true; value: Replies[R['do']] } | { ok: false; error: string } = await chrome.runtime.sendMessage(r);
  if (!reply.ok) throw new Error(reply.error);
  return reply.value;
}
