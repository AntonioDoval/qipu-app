// Stands in for the Supabase client, for the part of it the data layer uses: the same calls
// (`from('items').select(…).eq(…)`) become requests to the database in the browser. A call it does
// not know is an error when types are checked or tests run, never a silent difference.

import type { AccountAuth } from '../onboarding';
import type { EngineError, EngineRequest, Filter, Row, Send, TableRequest } from './protocol';

interface Answer {
  data: unknown;
  error: EngineError | null;
  count: number | null;
}

const NOT_ONE: EngineError = { message: 'Expected one row', code: 'PGRST116' };

/** One request being written; sent when awaited, like Supabase's. */
class Query implements PromiseLike<Answer> {
  private request: TableRequest;
  private one: 'exactly' | 'at-most' | null = null;

  constructor(
    private readonly send: Send,
    table: string,
  ) {
    this.request = { type: 'table', table, op: 'select', filters: [], columns: null };
  }

  select(columns = '*', options?: { count?: 'exact'; head?: boolean }): this {
    this.request.columns = columns;
    if (options?.head) this.request.countOnly = true;
    return this;
  }
  insert(rows: Row | Row[]): this {
    return this.write('insert', rows);
  }
  upsert(rows: Row | Row[], options?: { onConflict?: string; ignoreDuplicates?: boolean }): this {
    this.request.onConflict = options?.onConflict;
    this.request.ignoreDuplicates = options?.ignoreDuplicates;
    return this.write('upsert', rows);
  }
  update(row: Row): this {
    return this.write('update', row);
  }
  delete(): this {
    return this.write('delete', []);
  }
  private write(op: TableRequest['op'], rows: Row | Row[]): this {
    this.request.op = op;
    this.request.rows = Array.isArray(rows) ? rows : [rows];
    return this;
  }

  private filter(f: Filter): this {
    this.request.filters.push(f);
    return this;
  }
  eq(column: string, value: unknown): this {
    return this.filter({ column, op: 'eq', value });
  }
  in(column: string, value: unknown[]): this {
    return this.filter({ column, op: 'in', value });
  }
  is(column: string, value: null): this {
    if (value !== null) throw new Error('Only is(…, null) is supported.');
    return this.filter({ column, op: 'null' });
  }
  not(column: string, operator: 'is', value: null): this {
    if (operator !== 'is' || value !== null) throw new Error('Only not(…, "is", null) is supported.');
    return this.filter({ column, op: 'not-null' });
  }
  order(column: string, options?: { ascending?: boolean }): this {
    (this.request.order ??= []).push({ column, ascending: options?.ascending ?? true });
    return this;
  }
  range(from: number, to: number): this {
    this.request.offset = from;
    this.request.limit = to - from + 1;
    return this;
  }
  limit(count: number): this {
    this.request.limit = count;
    return this;
  }
  single(): this {
    this.one = 'exactly';
    return this;
  }
  maybeSingle(): this {
    this.one = 'at-most';
    return this;
  }

  private async answer(): Promise<Answer> {
    const result = await this.send(this.request);
    if (result.error || !this.one) return result;
    const rows = (result.data as Row[] | null) ?? [];
    if (rows.length > 1 || (rows.length === 0 && this.one === 'exactly')) return { data: null, error: NOT_ONE, count: null };
    return { ...result, data: rows[0] ?? null };
  }

  then<A = Answer, B = never>(
    done?: ((value: Answer) => A | PromiseLike<A>) | null,
    failed?: ((reason: unknown) => B | PromiseLike<B>) | null,
  ): Promise<A | B> {
    return this.answer().then(done, failed);
  }
}

/** What still goes to Supabase in the trial: comments and suggestions sent to the developer, and the tour. */
export interface Remote {
  /** The account: whether the tour was seen (../onboarding.ts). */
  auth: AccountAuth;
  from: (table: never) => unknown;
  rpc: (name: never, args: never) => unknown;
}
const REMOTE_TABLES = new Set(['feedback']);
const REMOTE_FUNCTIONS = new Set(['feedback_for_admin', 'delete_feedback_for_admin']);

/** `remote`: asked only for what is listed above. `userId`: whose library this is. */
export function createBrowserClient(send: Send, remote: () => Remote, userId: string | (() => Promise<string>)) {
  return {
    auth: {
      async getUser() {
        return { data: { user: { id: typeof userId === 'string' ? userId : await userId() } }, error: null };
      },
    },
    from(table: string) {
      return REMOTE_TABLES.has(table) ? remote().from(table as never) : new Query(send, table);
    },
    rpc(name: string, args: Record<string, unknown>) {
      if (REMOTE_FUNCTIONS.has(name)) return remote().rpc(name as never, args as never);
      if (name !== 'next_citekey') throw new Error(`The database in the browser has no function ${name}.`);
      const request: EngineRequest = { type: 'nextCitekey', base: String(args.base) };
      return send(request);
    },
  };
}
