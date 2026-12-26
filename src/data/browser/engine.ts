// Answers the data layer's requests (./protocol.ts) with a SQLite database, following the same
// rules as the Supabase one: derived fields, citekeys, revisions, note history, project tree.
// It knows nothing of workers or tabs (./host.ts), so the tests run it directly.

import type { Database, SqlValue } from '@sqlite.org/sqlite-wasm';
import { foldText } from '@/lib/format';
import { citekeyBase, deriveFromCsl, nextCitekey } from '../derive';
import type { CslData } from '../types';
import { createRecorder } from './changes';
import type { EngineError, EngineRequest, EngineResult, Row, TableRequest } from './protocol';
import { BACKED_UP_TABLES, BOOLEAN_COLUMNS, COUNTED_HERE, JSON_COLUMNS, MIGRATIONS, NAME_COLUMNS, TIME_COLUMNS } from './schema';

/** An earlier text of a note is kept at most this often, so saving while typing doesn't fill the history. */
const VERSION_EVERY_MS = 10 * 60 * 1000;
/** Answers kept for requests sent twice (see `answered` in the schema). */
const ANSWERS_KEPT = 200;
const MAX_PROJECT_DEPTH = 20;

class RequestError extends Error {
  constructor(
    message: string,
    public readonly code: string,
  ) {
    super(message);
  }
}

export interface Engine {
  /** `id`: the request's own number; the same number twice gives the first answer again. */
  run: (request: EngineRequest, id?: string) => EngineResult;
}

const quoteName = (name: string) => {
  if (!/^[a-z_][a-z0-9_]*$/.test(name)) throw new RequestError(`Not a column or table: ${name}`, '42703');
  return `"${name}"`;
};

function encode(column: string, value: unknown): SqlValue {
  if (value === null || value === undefined) return null;
  if (JSON_COLUMNS.has(column)) return JSON.stringify(value);
  if (typeof value === 'boolean') return value ? 1 : 0;
  if (TIME_COLUMNS.has(column)) {
    const time = new Date(value as string);
    if (Number.isNaN(time.getTime())) throw new RequestError(`Not a date: ${String(value)}`, '22007');
    return time.toISOString();
  }
  return value as SqlValue;
}

function decode(row: Row): Row {
  const out: Row = {};
  for (const [column, value] of Object.entries(row)) {
    if (value !== null && JSON_COLUMNS.has(column)) out[column] = JSON.parse(value as string);
    else if (value !== null && BOOLEAN_COLUMNS.has(column)) out[column] = value !== 0;
    else out[column] = value;
  }
  return out;
}

/** SQLite's words for a broken rule, with the number Postgres gives it (the data layer looks at it). */
function asError(e: unknown): EngineError {
  const message = e instanceof Error ? e.message : String(e);
  if (e instanceof RequestError) return { message, code: e.code };
  if (/UNIQUE constraint failed/i.test(message)) return { message, code: '23505' };
  if (/FOREIGN KEY constraint failed/i.test(message)) return { message, code: '23503' };
  if (/NOT NULL constraint failed/i.test(message)) return { message, code: '23502' };
  if (/CHECK constraint failed/i.test(message)) return { message, code: '23514' };
  return { message, code: 'XX000' };
}

export function createEngine(db: Database, userId: string): Engine {
  db.createFunction('qipu_fold', (_ctx: number, text: SqlValue) => foldText(String(text ?? '')), { deterministic: true });
  db.exec('pragma foreign_keys = on');
  migrate();

  const columnsOf = new Map<string, Set<string>>();
  function columns(table: string): Set<string> {
    let known = columnsOf.get(table);
    if (!known) {
      known = new Set(db.selectValues('select name from pragma_table_info(?)', [table]) as string[]);
      if (!known.size) throw new RequestError(`There is no table ${table}`, '42P01');
      columnsOf.set(table, known);
    }
    return known;
  }

  function migrate() {
    const at = Number(db.selectValue('pragma user_version'));
    if (at > MIGRATIONS.length) throw new Error('This library was last opened with a newer version of Qipu. Reload the page.');
    for (let v = at; v < MIGRATIONS.length; v++) {
      db.transaction(() => {
        db.exec(MIGRATIONS[v]);
        db.exec(`pragma user_version = ${v + 1}`);
      });
    }
  }

  // SQLite refuses a list of values, even an empty one, for a statement that takes none.
  const some = (bind: SqlValue[]) => (bind.length ? bind : undefined);
  const rowsOf = (sql: string, bind: SqlValue[] = []): Row[] =>
    (db.exec({ sql, bind: some(bind), rowMode: 'object', returnValue: 'resultRows' }) as Row[]);
  const now = () => new Date().toISOString();

  function where(r: TableRequest): { sql: string; bind: SqlValue[] } {
    const bind: SqlValue[] = [];
    const parts = r.filters.map((f) => {
      const column = quoteName(f.column);
      if (f.op === 'null') return `${column} is null`;
      if (f.op === 'not-null') return `${column} is not null`;
      if (f.op === 'in') {
        // One JSON list instead of many "?": no limit on how many.
        bind.push(JSON.stringify(f.value));
        return `${column} in (select value from json_each(?))`;
      }
      bind.push(encode(f.column, f.value));
      return `${column} = ?`;
    });
    return { sql: parts.length ? ` where ${parts.join(' and ')}` : '', bind };
  }

  function pick(columnList: string): string {
    return columnList.trim() === '*' ? '*' : columnList.split(',').map((c) => quoteName(c.trim())).join(', ');
  }

  function select(r: TableRequest): EngineResult {
    const table = quoteName(r.table);
    const w = where(r);
    if (r.countOnly) return { data: null, error: null, count: Number(db.selectValue(`select count(*) from ${table}${w.sql}`, some(w.bind))) };
    const order = (r.order ?? []).map((o) => {
      const column = quoteName(o.column);
      const way = o.ascending ? '' : ' desc';
      return NAME_COLUMNS.has(`${r.table}.${o.column}`) ? `qipu_fold(${column})${way}, ${column}${way}` : `${column}${way}`;
    });
    const sql =
      `select ${pick(r.columns ?? '*')} from ${table}${w.sql}` +
      (order.length ? ` order by ${order.join(', ')}` : '') +
      (r.limit !== undefined || r.offset ? ` limit ${Number(r.limit ?? -1)} offset ${Number(r.offset ?? 0)}` : '');
    return { data: rowsOf(sql, w.bind).map(decode), error: null, count: null };
  }

  // ── What Postgres does by itself when a row is written ─────────────────────
  function derive(row: Row, isNew: boolean): Row {
    const csl = (row.csl ?? {}) as CslData;
    const d = deriveFromCsl(csl);
    const out: Row = { ...row, year: d.year, date_precision: d.datePrecision, creators_text: d.creatorsText, sort_creator: d.sortCreator };
    if (isNew && row.kind !== 'note' && row.citekey == null) out.citekey = freeCitekey(citekeyBase(csl, String(row.title ?? ''), d.year));
    return out;
  }

  function freeCitekey(base: string): string {
    const taken = new Set(db.selectValues("select citekey from items where citekey >= ? and citekey < ? || '~'", [base, base]) as string[]);
    return nextCitekey(base, taken);
  }

  function checkTree(id: string, parentId: unknown) {
    let depth = 0;
    for (let up = parentId as string | null; up; depth++) {
      if (up === id) throw new RequestError('A project cannot be inside itself', 'P0001');
      if (depth > MAX_PROJECT_DEPTH) break;
      up = (db.selectValue('select parent_id from projects where id = ?', [up]) as string | null) ?? null;
    }
    const height = Number(
      db.selectValue(
        `with recursive sub(id, lvl) as (select ?1, 0 union all select p.id, lvl + 1 from projects p join sub on p.parent_id = sub.id where lvl <= ${MAX_PROJECT_DEPTH})
         select max(lvl) from sub`,
        [id],
      ),
    );
    if (depth + height > MAX_PROJECT_DEPTH) throw new RequestError('Projects can be nested at most 20 levels deep', 'P0001');
  }

  function insert(r: TableRequest): EngineResult {
    const has = columns(r.table);
    const given: Row[] = [];
    for (const input of r.rows ?? []) {
      let row: Row = Object.fromEntries(Object.entries(input).filter(([, v]) => v !== undefined));
      const at = now();
      if (has.has('id') && row.id == null && r.table !== 'item_pages') row.id = crypto.randomUUID();
      if (has.has('user_id')) row.user_id ??= userId;
      for (const c of ['created_at', 'updated_at', 'opened_at', 'checked_at']) if (has.has(c)) row[c] ??= at;
      if (r.table === 'items') row = derive(row, true);
      if (r.table === 'tags') row.path_key = String(row.path).toLowerCase();
      if (r.table === 'projects' && row.parent_id) checkTree(String(row.id), row.parent_id);
      const names = Object.keys(row);
      let conflict = '';
      if (r.op === 'upsert') {
        const same = (r.onConflict ?? 'id').split(',').map((c) => c.trim());
        const change = names.filter((c) => !same.includes(c) && c !== 'created_at');
        conflict =
          ` on conflict (${same.map(quoteName).join(', ')}) do ` +
          (r.ignoreDuplicates || !change.length ? 'nothing' : `update set ${change.map((c) => `${quoteName(c)} = excluded.${quoteName(c)}`).join(', ')}`);
      }
      const saved = rowsOf(
        `insert into ${quoteName(r.table)} (${names.map(quoteName).join(', ')}) values (${names.map(() => '?').join(', ')})${conflict}${r.columns ? ` returning ${pick(r.columns)}` : ''}`,
        names.map((c) => encode(c, row[c])),
      );
      given.push(...saved.map(decode));
    }
    return { data: r.columns ? given : null, error: null, count: null };
  }

  function update(r: TableRequest): EngineResult {
    const has = columns(r.table);
    const patch = Object.fromEntries(Object.entries(r.rows?.[0] ?? {}).filter(([, v]) => v !== undefined));
    const w = where(r);
    const keys = db.selectValues(`select rowid from ${quoteName(r.table)}${w.sql}`, some(w.bind)) as number[];
    const given: Row[] = [];
    for (const key of keys) {
      const change: Row = { ...patch };
      const at = now();
      const old = has.has('updated_at') ? decode(rowsOf(`select * from ${quoteName(r.table)} where rowid = ?`, [key])[0]) : null;
      // The date of the last change is the person's: counting a PDF's pages, or saving the same again, isn't one
      // (and each device counts them by itself: ./changes.ts).
      if (old && Object.keys(patch).some((c) => !COUNTED_HERE.has(c) && encode(c, patch[c]) !== encode(c, old[c]))) change.updated_at = at;
      if (r.table === 'tags' && change.path !== undefined) change.path_key = String(change.path).toLowerCase();
      if (r.table === 'projects' && change.parent_id) checkTree(String(db.selectValue('select id from projects where rowid = ?', [key])), change.parent_id);
      if (r.table === 'items' && old) {
        change.revision = Number(old.revision) + 1;
        if (change.csl !== undefined) {
          const d = derive({ ...old, ...change }, false);
          for (const c of ['year', 'date_precision', 'creators_text', 'sort_creator']) change[c] = d[c];
        }
        keepVersion(old, change, at);
      }
      const names = Object.keys(change);
      if (names.length) {
        db.exec({
          sql: `update ${quoteName(r.table)} set ${names.map((c) => `${quoteName(c)} = ?`).join(', ')} where rowid = ?`,
          bind: [...names.map((c) => encode(c, change[c])), key],
        });
      }
      if (r.columns) given.push(...rowsOf(`select ${pick(r.columns)} from ${quoteName(r.table)} where rowid = ?`, [key]).map(decode));
    }
    return { data: r.columns ? given : null, error: null, count: null };
  }

  /** Before a note changes, its text so far goes to its history (not more than every ten minutes). */
  function keepVersion(old: Row, change: Row, at: string) {
    if (old.kind !== 'note') return;
    const changed = (c: string) => change[c] !== undefined && change[c] !== old[c];
    if (!changed('body') && !changed('title')) return;
    const since = new Date(Date.parse(at) - VERSION_EVERY_MS).toISOString();
    if (db.selectValue('select 1 from note_versions where note_id = ? and created_at > ? limit 1', [old.id as string, since])) return;
    db.exec({
      sql: 'insert into note_versions (id, note_id, user_id, title, body, saved_at, created_at) values (?, ?, ?, ?, ?, ?, ?)',
      bind: [crypto.randomUUID(), old.id as string, userId, old.title as string, old.body as string | null, old.updated_at as string, at],
    });
  }

  function remove(r: TableRequest): EngineResult {
    const w = where(r);
    const gone = rowsOf(`delete from ${quoteName(r.table)}${w.sql}${r.columns ? ` returning ${pick(r.columns)}` : ''}`, w.bind);
    return { data: r.columns ? gone.map(decode) : null, error: null, count: null };
  }

  // ── Search in the text of PDFs ─────────────────────────────────────────────
  /** Each item's first three matching pages, and how many of its pages match (migration 013). */
  function findPages(query: string, itemIds: string[] | null): Row[] {
    return rowsOf(
      `with found as (
         select p.item_id, p.page, count(*) over (partition by p.item_id) as page_count,
                row_number() over (partition by p.item_id order by p.page) as best
         from pages_fts f
         join item_pages p on p.id = f.rowid
         join items i on i.id = p.item_id and i.deleted_at is null
         where pages_fts match ?1 and (?2 is null or p.item_id in (select value from json_each(?2)))
       )
       select item_id, page, page_count from found where best <= 3 order by item_id, page`,
      [query, itemIds ? JSON.stringify(itemIds) : null],
    );
  }

  function pageTexts(pages: { itemId: string; page: number }[]): Row[] {
    return rowsOf(
      `select p.item_id, p.page, p.text from json_each(?) w
       join item_pages p on p.item_id = w.value ->> 'itemId' and p.page = w.value ->> 'page'
       join items i on i.id = p.item_id and i.deleted_at is null
       order by w.key`,
      [JSON.stringify(pages)],
    );
  }

  function answer(request: EngineRequest): EngineResult {
    const ok = (data: unknown): EngineResult => ({ data, error: null, count: null });
    switch (request.type) {
      case 'nextCitekey':
        return ok(freeCitekey(request.base));
      case 'findPages':
        return ok(findPages(request.query, request.itemIds));
      case 'pageTexts':
        return ok(pageTexts(request.pages));
      case 'ensureProfile':
        return insert({ type: 'table', table: 'profiles', op: 'upsert', filters: [], columns: null, rows: [request.row], onConflict: 'id', ignoreDuplicates: true });
      case 'unsaved':
        return ok(rowsOf('select changes, since, (select mine from sync_device) as mine from drive_state'));
      case 'markSaved':
        // Changes made while the backup was being uploaded are still missing from it.
        db.exec({
          sql: 'update drive_state set saved = max(saved, min(?1, changes)), since = case when changes <= ?1 then null else ?2 end where since is not null',
          bind: [request.changes, now()],
        });
        return ok(null);
      case 'syncState':
        return ok(recorder.state());
      case 'changes':
        return ok(recorder.changes(request.since));
      case 'merge':
        return ok(recorder.merge(request.changes, request.names));
      case 'syncStep':
        return ok(recorder.step());
      case 'erase':
        throw new RequestError('Only the tab that holds the library can erase it', 'QIPU_LIBRARY');
      case 'table':
        switch (request.op) {
          case 'select':
            return select(request);
          case 'insert':
          case 'upsert':
            return insert(request);
          case 'update':
            return update(request);
          case 'delete':
            return remove(request);
        }
    }
  }

  const changes = (request: EngineRequest) =>
    request.type === 'ensureProfile' || request.type === 'markSaved' || request.type === 'merge' || request.type === 'syncStep' || (request.type === 'table' && request.op !== 'select');
  const reachesDrive = (request: EngineRequest, result: EngineResult) =>
    request.type === 'merge' ? (result.data as { changed: boolean }).changed : request.type === 'table' && BACKED_UP_TABLES.has(request.table);

  const recorder = createRecorder(db, userId, { rowsOf, columns, encode, decode, derive, keepVersion });

  return {
    run(request, id) {
      try {
        if (!changes(request)) return answer(request);
        // Everything a request changes is saved together, or nothing is.
        return db.transaction('IMMEDIATE', () => {
          if (id) {
            const before = db.selectValue('select answer from answered where id = ?', [id]);
            if (before) return JSON.parse(before as string) as EngineResult;
          }
          const began = now(); // not later than the dates of the rows it changes
          const result = answer(request);
          if (request.type !== 'merge') recorder.record(request.type === 'table' ? request : null);
          if (reachesDrive(request, result)) db.exec({ sql: 'update drive_state set changes = changes + 1, since = coalesce(since, ?)', bind: [began] });
          if (id) {
            db.exec({ sql: 'insert into answered (id, answer, at) values (?, ?, ?)', bind: [id, JSON.stringify(result), now()] });
            db.exec(`delete from answered where rowid <= (select max(rowid) from answered) - ${ANSWERS_KEPT}`);
          }
          return result;
        });
      } catch (e) {
        return { data: null, error: asError(e), count: null };
      }
    },
  };
}
