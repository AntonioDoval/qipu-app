// The library in the browser, for tests: the same engine on a database in memory.
import sqlite3InitModule from '@sqlite.org/sqlite-wasm';
import { createBrowserData } from './data';
import { createEngine, type Engine } from './engine';
import { DEFAULT_PALETTE } from './profile';
import type { Row, TableRequest } from './protocol';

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

// ── Comparing devices ────────────────────────────────────────────────────────

type Device = Awaited<ReturnType<typeof createTestDevice>>;
const TABLES = ['projects', 'tags', 'items', 'annotations', 'item_tags', 'annotation_tags', 'item_projects', 'item_links', 'note_annotations', 'profiles'];
const OWN = ['user_id', 'revision', 'page_count', 'has_text_layer'];
export const rows = (d: Device, table: string): Row[] => {
  const r = d.engine.run({ type: 'table', table, op: 'select', filters: [], columns: '*' } as TableRequest);
  if (r.error) throw new Error(r.error.message);
  return r.data as Row[];
};
const ordered = (v: unknown): unknown =>
  Array.isArray(v) ? v.map(ordered) : v && typeof v === 'object' ? Object.fromEntries(Object.entries(v).sort(([a], [b]) => (a < b ? -1 : 1)).map(([k, x]) => [k, ordered(x)])) : v;
/** The whole library as text, to compare devices. */
export const library = (d: Device) =>
  Object.fromEntries(TABLES.map((t) => [t, rows(d, t).map((r) => JSON.stringify(ordered(Object.fromEntries(Object.entries(r).filter(([c]) => !OWN.includes(c) && !(t === 'item_links' && c === 'created_at')))))).sort()]));
