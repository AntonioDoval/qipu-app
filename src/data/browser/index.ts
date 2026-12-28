// Opens the library kept in this browser, for the app (see ../index.ts and docs/browser-data-plan.md).

import { createClient } from '@/lib/supabase/client';
import { tellExtension } from '@/lib/extension/tell';
import type { QipuData } from '../repository';
import { DataError } from '../types';
import type { Remote } from './client';
import { createBrowserData } from './data';
import { firstProfile, settingsForAccount } from './profile';
import type { EngineRequest, EngineResult, Send } from './protocol';
import type { ToWorker } from './worker';

export function openBrowserData(): QipuData {
  const supabase = createClient();

  async function userId(): Promise<string> {
    // The session kept in this browser: no call to Supabase, it only says whose library to open.
    const { data } = await supabase.auth.getSession();
    if (!data.session) throw new DataError('You are not signed in.');
    return data.session.user.id;
  }

  let opening: Promise<Send> | null = null;
  async function open(): Promise<Send> {
    const id = await userId();
    // Ask the browser not to clear the library when the disk is short of space (it may say no).
    void navigator.storage?.persist?.().catch(() => false);
    const send = startWorker(id);
    const count = await send({ type: 'table', table: 'profiles', op: 'select', filters: [], columns: 'id', countOnly: true });
    if (count.error) throw new DataError(count.error.message, count.error);
    if (!count.count) await send({ type: 'ensureProfile', row: await firstProfile(supabase as unknown as Parameters<typeof firstProfile>[0], id) });
    return send;
  }

  const send: Send = async (request) => {
    opening ??= open();
    try {
      const result = await (await opening)(request);
      const settings = result.error ? null : settingsForAccount(request);
      if (settings) {
        const { error } = await supabase.from('profiles').update(settings).eq('id', await userId());
        if (error) console.warn('Qipu could not keep the Drive folder in your account:', error.message);
      }
      return result;
    } catch (e) {
      opening = null; // try from the start next time
      throw e;
    }
  };

  return createBrowserData(send, { userId, remote: () => supabase as unknown as Remote });
}

let worker: { send: Send; userId: string } | null = null;

/** One worker per tab, kept for as long as the tab is open. */
function startWorker(userId: string): Send {
  if (worker?.userId === userId) return worker.send;
  const w = new Worker(new URL('./worker.ts', import.meta.url), { type: 'module', name: 'qipu-library' });
  const waiting = new Map<number, (r: EngineResult) => void>();
  let next = 0;
  let broken: EngineResult | null = null;
  w.onmessage = ({ data }: MessageEvent<{ n: number; result: EngineResult } | { erased: true }>) => {
    // Erased when signing out: whatever this tab shows is no longer here, so it goes to the front page.
    if ('erased' in data) {
      tellExtension({ from: 'qipu', erased: true });
      return void setTimeout(() => window.location.replace('/'), 100);
    }
    waiting.get(data.n)?.(data.result);
    waiting.delete(data.n);
  };
  w.onerror = (e) => {
    broken = { data: null, error: { message: `The library in this browser could not start: ${e.message || 'reload the page to try again.'}`, code: 'QIPU_LIBRARY' }, count: null };
    for (const answer of waiting.values()) answer(broken);
    waiting.clear();
  };
  const post = (m: ToWorker) => w.postMessage(m);
  post({ kind: 'start', userId });
  const send = (request: EngineRequest) =>
    new Promise<EngineResult>((resolve) => {
      if (broken) return resolve(broken);
      const n = next++;
      waiting.set(n, resolve);
      post({ kind: 'ask', n, request });
    });
  worker = { send, userId };
  return send;
}
