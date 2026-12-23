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
  /** Since when there are changes that no backup in Drive has (and up to which change one has them all). */
  | { type: 'unsaved' }
  | { type: 'markSaved'; changes: number }
  /** Delete the whole library from this browser (./host.ts; every tab leaves). */
  | { type: 'erase' };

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
