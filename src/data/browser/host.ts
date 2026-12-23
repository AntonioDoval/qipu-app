// One database, several tabs. The browser lets only one tab have the database file open, so the
// tabs agree on who holds it with a lock: the holder answers its own requests and the others',
// which reach it through a channel. When the holder's tab closes, the browser gives the lock to
// another tab, which opens the file and takes over; requests still waiting are sent again. A
// change sent twice is done once (the engine remembers the numbers of the requests it answered).

import type { Engine } from './engine';
import type { EngineRequest, EngineResult } from './protocol';

type Message =
  | { kind: 'ask'; id: string; request: EngineRequest }
  | { kind: 'answer'; id: string; result: EngineResult }
  /** Some tab has just opened the database. */
  | { kind: 'ready' };

export interface HostOptions {
  /** The same for every tab of the same person's library. */
  lockName: string;
  locks: { request: (name: string, held: () => Promise<void>) => Promise<unknown> };
  channel: { postMessage: (m: Message) => void; onmessage: ((e: { data: Message }) => void) | null };
  open: () => Promise<Engine>;
  /** How often a request without an answer is sent again, and when to stop waiting. */
  resendMs?: number;
  giveUpMs?: number;
}

interface Waiting {
  request: EngineRequest;
  since: number;
  resolve: (r: EngineResult) => void;
}

const failure = (message: string): EngineResult => ({ data: null, error: { message, code: 'QIPU_LIBRARY' }, count: null });

export function createHost({ lockName, locks, channel, open, resendMs = 2000, giveUpMs = 30_000 }: HostOptions) {
  let engine: Engine | null = null;
  let wanting = false; // asked for the lock (and waiting for it, or holding it)
  let release: () => void = () => undefined;
  const waiting = new Map<string, Waiting>();

  function settle(id: string, result: EngineResult) {
    const w = waiting.get(id);
    waiting.delete(id);
    w?.resolve(result);
  }

  function send(id: string, request: EngineRequest) {
    if (engine) settle(id, engine.run(request, id));
    else channel.postMessage({ kind: 'ask', id, request });
  }

  const sendAll = () => [...waiting].forEach(([id, w]) => send(id, w.request));

  function wantDatabase() {
    if (wanting) return;
    wanting = true;
    void locks
      .request(lockName, async () => {
        try {
          engine = await open();
        } catch (e) {
          // Let another tab try; this one tries again with its next request.
          const result = failure(`Could not open the library in this browser: ${e instanceof Error ? e.message : String(e)}`);
          for (const id of [...waiting.keys()]) settle(id, result);
          return;
        }
        channel.postMessage({ kind: 'ready' });
        sendAll();
        await new Promise<void>((r) => (release = r));
      })
      .catch(() => undefined)
      .finally(() => {
        engine = null;
        wanting = false;
      });
  }

  channel.onmessage = ({ data }) => {
    if (data.kind === 'ask' && engine) channel.postMessage({ kind: 'answer', id: data.id, result: engine.run(data.request, data.id) });
    else if (data.kind === 'answer') settle(data.id, data.result);
    else if (data.kind === 'ready') sendAll();
  };

  const timer = setInterval(() => {
    for (const [id, w] of [...waiting]) {
      if (Date.now() - w.since > giveUpMs) settle(id, failure('The library is open in another tab that does not answer. Close the other Qipu tabs and reload this one.'));
      else send(id, w.request);
    }
  }, resendMs);

  return {
    ask(request: EngineRequest): Promise<EngineResult> {
      wantDatabase();
      return new Promise((resolve) => {
        const id = crypto.randomUUID();
        waiting.set(id, { request, since: Date.now(), resolve });
        send(id, request);
      });
    },
    /** Stop answering and let another tab take the database (tests; a closed tab does it by itself). */
    close() {
      clearInterval(timer);
      channel.onmessage = null;
      engine = null;
      release();
    },
  };
}
