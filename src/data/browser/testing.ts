// The library in the browser, for tests: the same engine on a database in memory.
import sqlite3InitModule from '@sqlite.org/sqlite-wasm';
import { createBrowserData } from './data';
import { createEngine, type Engine } from './engine';
import { DEFAULT_PALETTE } from './profile';

export async function createTestEngine(userId = 'test-user'): Promise<Engine> {
  const sqlite3 = await sqlite3InitModule();
  return createEngine(new sqlite3.oo1.DB(':memory:'), userId);
}

export async function createTestBrowserData(userId = 'test-user') {
  const engine = await createTestEngine(userId);
  engine.run({ type: 'ensureProfile', row: { id: userId, email: 'test@example.com', palette: DEFAULT_PALETTE } });
  return createBrowserData(async (request) => structuredClone(engine.run(structuredClone(request))), {
    userId,
    remote: () => {
      throw new Error('Tests have no Supabase.');
    },
    driveToken: async () => 'test',
  });
}
