// The library in the browser, for tests: the same engine on a database in memory.
import sqlite3InitModule from '@sqlite.org/sqlite-wasm';
import { createBrowserData } from './data';
import { createEngine, type Engine } from './engine';
import { DEFAULT_PALETTE } from './profile';

export async function createTestEngine(userId = 'test-user'): Promise<Engine> {
  return (await createTestDatabase(userId)).engine;
}

async function createTestDatabase(userId: string) {
  const sqlite3 = await sqlite3InitModule();
  const db = new sqlite3.oo1.DB(':memory:');
  return { db, engine: createEngine(db, userId) };
}

export async function createTestBrowserData(userId = 'test-user') {
  return (await createTestDevice(userId)).data;
}

/** One of a person's devices: its database, and the data layer on it. */
export async function createTestDevice(userId = 'test-user') {
  const { db, engine } = await createTestDatabase(userId);
  engine.run({ type: 'ensureProfile', row: { id: userId, email: 'test@example.com', palette: DEFAULT_PALETTE } });
  const data = createBrowserData(async (request) => structuredClone(engine.run(structuredClone(request))), {
    userId,
    remote: () => {
      throw new Error('Tests have no Supabase.');
    },
    driveToken: async () => 'test',
  });
  return { db, engine, data };
}
