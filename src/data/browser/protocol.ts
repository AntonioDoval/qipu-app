// What the app asks of the database in the browser. The data layer (../supabase.ts) writes its
// requests with Supabase's client; ./client.ts turns the same calls into these plain objects, which
// can travel to a worker or to another tab, and ./engine.ts answers them with SQLite.

export type Row = Record<string, unknown>;

export interface Filter {
  column: string;
  /** `null` and `not-null` take no value. */
  op: 'eq' | 'in' | 'null' | 'not-null';
  value?: unknown;
}

export interface TableRequest {
  type: 'table';
  table: string;
  op: 'select' | 'insert' | 'upsert' | 'update' | 'delete';
  filters: Filter[];
  /** Columns to give back ('*' for all); null: give nothing back. */
  columns: string | null;
  rows?: Row[];
  /** Upsert: the columns that say it is the same row, and whether to leave that row as it is. */
  onConflict?: string;
  ignoreDuplicates?: boolean;
  order?: { column: string; ascending: boolean }[];
  offset?: number;
  limit?: number;
  /** Only how many rows there are. */
  countOnly?: boolean;
}

/** The searches and small questions that are functions in the Supabase database. */
export type EngineRequest =
  | TableRequest
  | { type: 'nextCitekey'; base: string }
  | { type: 'findPages'; query: string; itemIds: string[] | null }
  | { type: 'pageTexts'; pages: { itemId: string; page: number }[] }
  | { type: 'ensureProfile'; row: Row }
  /** Since when there are changes that no backup in Drive has (and up to which change one has them all); `mine`: this device's last change for the others. */
  | { type: 'unsaved' }
  | { type: 'markSaved'; changes: number }
  /** This device's name, the changes it has (its own included), and whether its library is empty. */
  | { type: 'syncState' }
  /** What this device changed after `since` (null: its whole library), and combining another's changes. */
  | { type: 'changes'; since: number | null }
  | { type: 'merge'; changes: Changes; names?: DeviceNames }
  /** Take a new number, so the others read this device's library again (one of the devices is being removed). */
  | { type: 'syncStep' }
  /** Delete the whole library from this browser (./host.ts; every tab leaves). */
  | { type: 'erase' };

/** The last change of each device that something includes. */
export type Seen = Record<string, number>;

/** What the person calls each device. */
export type DeviceNames = Record<string, string>;

export interface SyncState {
  device: string;
  seen: Seen;
  empty: boolean;
}

/** What came of combining another device's changes. `copies`: notes changed on both, and the copy with the other text. */
export interface Merged {
  /** Something in between is missing: only that device's whole library has it. */
  needsAll: boolean;
  changed: boolean;
  copies: { noteId: string; copyId: string }[];
}

/** A record as one device has it (./changes.ts): short names, since there is one of these for each. */
export interface ChangedRow {
  /** Table and key. */
  t: string;
  k: string;
  /** Who wrote each field last, and when; the values; the changes it includes; the ones a note's text includes. */
  s?: Record<string, string>;
  v?: Row;
  h?: Seen;
  b?: Seen;
  /** Deleted for good, by someone who had seen this much. */
  g?: Seen;
  /** The same thing as this other record. */
  into?: string;
}

/** Raise it when an older Qipu could not read the changes well (a new table or column that travels): it then waits to be updated. */
export const CHANGES_VERSION = 1;

/** What one device gives the others. Open JSON, like the rest of the person's files. */
export interface Changes {
  format: 'qipu-changes';
  version: number;
  device: string;
  /** Its changes after `from` and up to `to`; what whoever combines them will have seen. */
  from: number;
  to: number;
  seen: Seen;
  rows: ChangedRow[];
}

/** The same shape as Supabase's errors; `code` uses Postgres' numbers (23505: already exists…). */
export interface EngineError {
  message: string;
  code: string;
}

export interface EngineResult {
  data: unknown;
  error: EngineError | null;
  count: number | null;
}

/** Sends a request to wherever the database is (this thread, a worker, another tab). */
export type Send = (request: EngineRequest) => Promise<EngineResult>;
