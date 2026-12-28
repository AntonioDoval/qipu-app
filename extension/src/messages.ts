// What the extension's own parts say to each other. (With Qipu: src/lib/extension/protocol.ts.)

import type { Capture, CaptureKeys, FromQipu, LibraryContext, Outcome } from '@/lib/extension/protocol';

/** From the window to the background. */
export type Request =
  /** null: Qipu is not open, or not ready. */
  | { do: 'context'; keys: CaptureKeys }
  /** Kept at once; how it went arrives in storage (OUTCOMES). */
  | { do: 'save'; capture: Capture }
  | { do: 'undo'; itemId: string }
  | { do: 'open'; itemId: string; restore: boolean }
  /** Bring Qipu's tab to the front (to sign in). */
  | { do: 'show' };

export interface Replies {
  context: LibraryContext | null;
  save: null;
  undo: null;
  open: null;
  show: null;
}

/** From the script on Qipu's page to the background, when Qipu speaks first. */
export interface News {
  news: Extract<FromQipu, { ready: true } | { erased: true }>;
}

/** chrome.storage.local: the captures Qipu has not confirmed, and how the last ones went. */
export const WAITING = 'waiting';
export const OUTCOMES = 'outcomes';
export const LOCALE = 'locale';
export type Outcomes = [captureId: string, outcome: Outcome][];

export async function request<R extends Request>(r: R): Promise<Replies[R['do']]> {
  const reply: { ok: true; value: Replies[R['do']] } | { ok: false; error: string } = await chrome.runtime.sendMessage(r);
  if (!reply.ok) throw new Error(reply.error);
  return reply.value;
}
