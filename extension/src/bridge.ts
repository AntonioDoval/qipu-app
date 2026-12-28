// Runs on Qipu's own pages only, between the extension and Qipu (components/extension/
// ExtensionBridge.tsx): passes on what each says, and decides nothing.

import { EXTENSION_PROTOCOL, isFromQipu, type Ask, type ToQipu } from '@/lib/extension/protocol';
import type { News, ToBridge } from './messages';

declare global {
  interface Window {
    qipuBridge?: true;
  }
}

/** A library with thousands of items on a slow computer takes a while to save. */
const GIVE_UP_MS = 60_000;

// It may be put on a page that already has it (background.ts, `reach`).
if (!window.qipuBridge) {
  window.qipuBridge = true;
  const waiting = new Map<string, (reply: { answer: unknown } | { error: string }) => void>();

  const say = (n: string, ask: Ask) => window.postMessage({ to: 'qipu', v: EXTENSION_PROTOCOL, n, ask } satisfies ToQipu, location.origin);
  const follow = () => say(crypto.randomUUID(), { do: 'follow' });

  window.addEventListener('message', (e: MessageEvent<unknown>) => {
    if (e.source !== window || e.origin !== location.origin || !isFromQipu(e.data)) return;
    const m = e.data;
    if ('n' in m) {
      waiting.get(m.n)?.('error' in m ? { error: String(m.error) } : { answer: m.answer });
      return;
    }
    // Loaded: from now on it says what the library has, for the ✓ in the lists.
    if ('ready' in m) follow();
    // The extension may have been updated or removed since this page was opened.
    if (chrome.runtime?.id) void chrome.runtime.sendMessage({ news: m } satisfies News).catch(() => undefined);
  });

  /** Files on their way to Qipu, in parts: a message can't be as large as a book. */
  const files = new Map<string, Uint8Array<ArrayBuffer>[]>();

  chrome.runtime.onMessage.addListener((message: ToBridge, _sender, reply) => {
    if ('part' in message) {
      const parts = message.first ? [] : files.get(message.file);
      parts?.push(Uint8Array.from(atob(message.part), (c) => c.charCodeAt(0)));
      if (parts) files.set(message.file, parts);
      reply(!!parts);
      return;
    }
    const n = crypto.randomUUID();
    const timer = setTimeout(() => done({ error: 'no-answer' }), message.within ?? GIVE_UP_MS);
    const done = (r: { answer: unknown } | { error: string }) => {
      clearTimeout(timer);
      waiting.delete(n);
      reply(r);
    };
    waiting.set(n, done);
    const { ask, file } = message;
    if (!file || ask.do !== 'attach') say(n, ask);
    else
      void new Blob(files.get(file) ?? []).arrayBuffer().then((pdf) => {
        files.delete(file);
        say(n, { ...ask, pdf });
      });
    return true; // the reply comes later
  });

  // Qipu may have loaded before this script.
  follow();
}
