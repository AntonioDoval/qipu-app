/// <reference lib="webworker" />
// The library's database, in a worker so the screen never waits for it. It is a file in the
// browser's own private storage (OPFS), one per person who signs in here.

import sqlite3InitModule from '@sqlite.org/sqlite-wasm';
import { createEngine } from './engine';
import { createHost, type HostOptions, type OpenLibrary } from './host';
import type { EngineRequest } from './protocol';

export type ToWorker = { kind: 'start'; userId: string } | { kind: 'ask'; n: number; request: EngineRequest };

let host: ReturnType<typeof createHost> | null = null;

const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

async function openDatabase(userId: string): Promise<OpenLibrary> {
  if (!navigator.storage?.getDirectory) throw new Error('this browser is too old, or this is a private window.');
  const sqlite3 = await sqlite3InitModule();
  for (let attempt = 1; ; attempt++) {
    try {
      const options = {
        name: `qipu-${userId}`,
        directory: `/qipu-library/${userId}`,
        // Essential: without it, SQLite DELETES the stored files when opening fails (e.g. they are
        // still in use by a tab that is closing).
        preserveOnInitFailure: true,
        // Without it, a second try only repeats the first one's failure. (Missing in the types.)
        forceReinitIfPreviouslyFailed: true,
      };
      const pool = await sqlite3.installOpfsSAHPoolVfs(options);
      const db = new pool.OpfsSAHPoolDb('/library.db');
      db.exec('pragma cache_size = -32768; pragma temp_store = memory;'); // at most 32 MB in memory
      return {
        ...createEngine(db, userId),
        async erase() {
          db.close();
          await pool.removeVfs();
          const folder = await (await navigator.storage.getDirectory()).getDirectoryHandle('qipu-library');
          await folder.removeEntry(userId, { recursive: true }).catch((e: DOMException) => {
            if (e.name !== 'NotFoundError') throw e;
          });
        },
      };
    } catch (e) {
      // A tab that has just closed may take a moment to let go of the file.
      const busy = e instanceof DOMException || /access handle/i.test(String(e));
      if (!busy || attempt >= 10) throw e;
      await wait(200);
    }
  }
}

self.onmessage = async ({ data }: MessageEvent<ToWorker>) => {
  if (data.kind === 'start') {
    const lockName = `qipu-library-${data.userId}`;
    host = createHost({
      lockName,
      locks: navigator.locks,
      channel: new BroadcastChannel(lockName) as HostOptions['channel'],
      open: () => openDatabase(data.userId),
      onErased: () => self.postMessage({ erased: true }),
    });
    return;
  }
  self.postMessage({ n: data.n, result: await host!.ask(data.request) });
};
