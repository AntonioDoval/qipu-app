// One library on several devices (docs/browser-data-plan.md): what changed on this one, and how
// another's changes are combined with it. How they travel (files in Drive) is not decided here.
//
// • Each record has a line in `sync_rows` with the *stamp* of each of its fields: who wrote it last
//   and when. Combining two copies of a record keeps, field by field, the one written last.
// • A device numbers its changes with a number that only grows, above any it has seen. "I have seen
//   up to 12 of A and 40 of B" (Seen) says exactly which changes a device knew of.
// • A record deleted for good leaves what its device had seen until then. Another device's change
//   that it did not know of keeps the record: nothing written is lost by a deletion elsewhere. What
//   was inside goes with it, unless a device that keeps it says that it stays, with all it has.
// • A note's text changed on two devices, neither knowing of the other's: the later one stays in the
//   note, and the other goes to a copy with the same id on every device.
//   A canvas and a matrix go by their board and their columns: their text is made from them.
// • The result never depends on the order in which changes arrive (./changes.test.ts).

import type { Database, PreparedStatement, SqlValue } from '@sqlite.org/sqlite-wasm';
import { md5Bytes } from '@/lib/md5';
import { renameCitekeys } from '@/lib/pandocCite';
import { citekeyBase, nextCitekey } from '../derive';
import type { CslData } from '../types';
import { CHANGES_VERSION, type Changes, type ChangedRow, type DeviceNames, type Merged, type Row, type Seen, type SyncState, type TableRequest } from './protocol';
import { DEFAULT_PALETTE } from './profile';
import { COUNTED_HERE } from './schema';

/** Added to the engine's own tables; `into`: this record turned out to be the same as another one. */
interface Known {
  stamps: Record<string, string> | null;
  /** The last change of each device that this record includes, also inside it (a highlight in a text). */
  has: Seen | null;
  /** Notes: the changes that the text includes. */
  text: Seen | null;
  gone: Seen | null;
  into: string | null;
  seq: number;
}

interface TableRule {
  key: string[];
  /** Columns that point to another record. Without an optional one the record stays; without the rest it can't. */
  refs?: Record<string, { to: string; optional?: true }>;
  /** Columns each device works out for itself. */
  own?: string[];
}

/** What travels, in the order it is written: first what others point to. */
const TABLES: Record<string, TableRule> = {
  projects: { key: ['id'], refs: { parent_id: { to: 'projects', optional: true } } },
  tags: { key: ['id'], own: ['path_key'] },
  items: {
    key: ['id'],
    refs: { anchor_item_id: { to: 'items', optional: true } },
    own: ['revision', ...COUNTED_HERE, 'year', 'date_precision', 'creators_text', 'sort_creator'],
  },
  annotations: { key: ['id'], refs: { item_id: { to: 'items' } } },
  item_tags: { key: ['item_id', 'tag_id'], refs: { item_id: { to: 'items' }, tag_id: { to: 'tags' } } },
  annotation_tags: { key: ['annotation_id', 'tag_id'], refs: { annotation_id: { to: 'annotations' }, tag_id: { to: 'tags' } } },
  item_projects: { key: ['item_id', 'project_id'], refs: { item_id: { to: 'items' }, project_id: { to: 'projects' } } },
  item_links: { key: ['from_item_id', 'to_item_id', 'origin'], refs: { from_item_id: { to: 'items' }, to_item_id: { to: 'items' } } },
  note_annotations: { key: ['note_id', 'annotation_id'], refs: { note_id: { to: 'items' }, annotation_id: { to: 'annotations' } } },
  profiles: { key: ['id'] },
};
const ORDER = Object.keys(TABLES);
/** The settings that belong to the library. The language, the theme and the Drive folder are not among them. */
const SETTINGS = ['palette', 'source_types', 'citation_style', 'custom_style'];
const SETTINGS_KEY = 'me';

/** Columns that only make sense together, so they are never mixed from two devices. */
const TOGETHER: Record<string, Record<string, string>> = {
  items: { kind: 'type', type: 'type', content_source: 'file', drive_file_id: 'file', file_name: 'file', file_size: 'file', file_sha256: 'file' },
  annotations: { kind: 'place', page: 'place', position: 'place', quote: 'place', text: 'place' },
};
/** Columns with several details inside, each kept on its own: a comment (csl.annote) and a corrected year don't clash. */
const DETAILS = ['csl', 'metadata'];

/** What a person writes in each type of note (the text of a canvas or a matrix is made from it). */
const WRITTEN: Record<string, string> = { canvas: 'metadata.canvas', matrix: 'metadata.matrix' };
const writtenIn = (note: Row) => WRITTEN[note.type as string] ?? 'body';
const writtenOf = (note: Row, name = writtenIn(note)): unknown => (name === 'body' ? String(note.body ?? '') : ((note.metadata ?? {}) as Row)[name.slice('metadata.'.length)]);

/** Every field not named has the stamp of `*`. */
const REST = '*';

// ── Stamps ("number.device", and ".time" when the text is older than the number) ─────────────────
interface Stamp {
  n: number;
  device: string;
  /** Which one is later. A library restored from a backup is numbered today but was written before. */
  time: number;
}
const stampOf = (n: number, device: string, time = n) => (time === n ? `${n}.${device}` : `${n}.${device}.${time}`);
function readStamp(s: string): Stamp {
  const [n, device, time] = s.split('.');
  return { n: Number(n), device, time: Number(time ?? n) };
}
function later(a: string | undefined, b: string | undefined): number {
  if (a === b) return 0;
  if (!a) return -1;
  if (!b) return 1;
  const [x, y] = [readStamp(a), readStamp(b)];
  return x.time - y.time || x.n - y.n || (x.device < y.device ? -1 : x.device > y.device ? 1 : 0);
}
const latest = (a: string | undefined, b: string | undefined) => (later(a, b) >= 0 ? a : b);
const field = (stamps: Record<string, string>, name: string) => stamps[name] ?? stamps[REST];

function together(a: Seen | null | undefined, b: Seen | null | undefined): Seen | null {
  if (!a || !b) return a ?? b ?? null;
  const out = { ...a };
  for (const [device, n] of Object.entries(b)) out[device] = Math.max(out[device] ?? 0, n);
  return out;
}
const includes = (all: Seen | null | undefined, some: Seen | null | undefined) => Object.entries(some ?? {}).every(([d, n]) => (all?.[d] ?? 0) >= n);
const sameSeen = (a: Seen | null, b: Seen | null) => includes(a, b) && includes(b, a);
/** A record is there if something was written in it that its deletion did not know of. */
const alive = (has: Seen | null | undefined, gone: Seen | null) => !gone || !includes(gone, has);

/** JSON with its keys in order, to compare two values the same way on every device. */
const plain = (value: unknown): string =>
  JSON.stringify(value ?? null, (_k, v: unknown) =>
    v && typeof v === 'object' && !Array.isArray(v) ? Object.fromEntries(Object.entries(v).sort(([a], [b]) => (a < b ? -1 : 1))) : v,
  );
/** The same stamp with two values (one device could not write it whole): the same one wins everywhere. */
const greater = (a: unknown, b: unknown) => (a ?? null) !== null && ((b ?? null) === null || plain(a) > plain(b));

/** True when every line of `less` is in `more`, in order: nothing written would be lost without it. */
export function linesWithin(less: string, more: string): boolean {
  const lines = more.split('\n').map((l) => l.trim());
  let at = 0;
  for (const line of less.split('\n').map((l) => l.trim()).filter(Boolean)) {
    while (at < lines.length && lines[at] !== line) at++;
    if (at++ >= lines.length) return false;
  }
  return true;
}

/** An id that every device works out alike. */
function idFrom(text: string): string {
  const h = md5Bytes(new TextEncoder().encode(text));
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-4${h.slice(13, 16)}-8${h.slice(17, 20)}-${h.slice(20, 32)}`;
}

interface Tools {
  rowsOf: (sql: string, bind?: SqlValue[]) => Row[];
  columns: (table: string) => Set<string>;
  encode: (column: string, value: unknown) => SqlValue;
  decode: (row: Row) => Row;
  /** Year, authors… from the details. */
  derive: (row: Row, isNew: boolean) => Row;
  /** Keep a note's text in its history before it changes. */
  keepVersion: (old: Row, change: Row, at: string) => void;
}

export interface Recorder {
  /** After a request of this device: note down what it changed. */
  record: (request: TableRequest | null) => void;
  /** What changed here after `since` (null: the whole library). */
  changes: (since: number | null) => Changes;
  /** Combine another device's changes with this library. */
  merge: (theirs: Changes, names?: DeviceNames) => Merged;
  /** Take a new number without changing anything. */
  step: () => void;
  /** Who this device is and what it has. */
  state: () => SyncState;
}

export function createRecorder(db: Database, userId: string, { rowsOf, columns, encode, decode, derive, keepVersion }: Tools): Recorder {
  // The same few questions are asked for thousands of records: each is prepared once.
  const prepared = new Map<string, PreparedStatement>();
  function ask<T>(sql: string, bind: SqlValue[], answer: (s: PreparedStatement) => T): T {
    let s = prepared.get(sql);
    if (!s) prepared.set(sql, (s = db.prepare(sql)));
    try {
      if (bind.length) s.bind(bind);
      return answer(s);
    } finally {
      s.reset(true);
    }
  }
  const run = (sql: string, ...bind: SqlValue[]) => (bind.length ? ask(sql, bind, (s) => void s.step()) : void db.exec(sql));
  const one = (sql: string, ...bind: SqlValue[]) => ask(sql, bind, (s) => (s.step() ? s.get(0) : undefined));
  const first = (sql: string, bind: SqlValue[]) => ask(sql, bind, (s) => (s.step() ? (s.get({}) as Row) : undefined));

  /** The columns of a table that travel. */
  const travels = new Map<string, string[]>();
  for (const table of ORDER) {
    const own = new Set(['user_id', ...(TABLES[table].own ?? [])]);
    const all = [...columns(table)].filter((c) => !own.has(c) && !TABLES[table].key.includes(c));
    travels.set(table, table === 'profiles' ? SETTINGS : TABLES[table].key.length > 1 ? [] : all);
  }

  watch();
  if (!one('select 1 from sync_device')) db.transaction(start);
  const device = one('select device from sync_device') as string;
  /** This device's number for the request being answered (0: not taken yet). */
  let turn = 0;

  /** The database itself notes which records a request touches, also those it reaches indirectly. */
  function watch() {
    run('create temp table if not exists sync_touched (n integer primary key, tbl text, key text, op text, cols text, csl text, metadata text)');
    for (const [table, rule] of Object.entries(TABLES)) {
      const key = (row: string) => rule.key.map((k) => `${row}.${k}`).join(` || '|' || `);
      const changed = travels.get(table)!.map((c) => `case when old.${c} is not new.${c} then '${c},' else '' end`).join(' || ') || "''";
      const before = (c: string) => (table === 'items' ? `case when old.${c} is not new.${c} then old.${c} end` : 'null');
      run(`create temp trigger if not exists sync_${table}_i after insert on ${table} begin
             insert into sync_touched (tbl, key, op) values ('${table}', ${key('new')}, 'i'); end`);
      run(`create temp trigger if not exists sync_${table}_u after update on ${table} begin
             insert into sync_touched (tbl, key, op, cols, csl, metadata) values ('${table}', ${key('new')}, 'u', ${changed}, ${before('csl')}, ${before('metadata')}); end`);
      run(`create temp trigger if not exists sync_${table}_d after delete on ${table} begin
             insert into sync_touched (tbl, key, op) values ('${table}', ${key('old')}, 'd'); end`);
    }
  }

  /** The first time: a name for this device, and a stamp for what the library already has. */
  function start() {
    const me = crypto.randomUUID().replaceAll('-', '').slice(0, 12);
    const ms = (c: string) => `cast(round((julianday(${c}) - 2440587.5) * 86400000) as integer)`;
    const dated = ['projects', 'items', 'annotations'];
    const n = Math.max(Date.now(), ...dated.map((t) => Number(one(`select max(${ms('updated_at')}) from ${t}`) ?? 0)));
    run('insert into sync_device (id, device, clock, mine, seen) values (1, ?, ?, ?, ?)', me, n, n, '{}');
    for (const [table, rule] of Object.entries(TABLES)) {
      if (table === 'profiles') continue;
      const time = dated.includes(table) ? ms('updated_at') : '1';
      const text = table === 'items' ? `case when kind = 'note' then json_object('${me}', ${n}) end` : 'null';
      run(`insert into sync_rows (tbl, key, seq, stamps, has, text)
           select '${table}', ${rule.key.join(` || '|' || `)}, ${n}, json_object('${REST}', '${n}.${me}.' || ${time}), json_object('${me}', ${n}), ${text} from ${table}`);
    }
    // Settings someone chose; the ones every library starts with give way to any other.
    const settings = rowsOf(`select ${SETTINGS.join(', ')} from profiles limit 1`).map(decode)[0];
    if (!settings) return;
    const usual: Row = { palette: DEFAULT_PALETTE, source_types: [], citation_style: 'apa', custom_style: null };
    const chosen = SETTINGS.filter((c) => plain(settings[c]) !== plain(usual[c]));
    if (chosen.length) save('profiles', SETTINGS_KEY, { stamps: Object.fromEntries(chosen.map((c) => [c, stampOf(n, me, 1)])), has: { [me]: n }, text: null, gone: null, into: null, seq: n });
  }

  // ── The lines of sync_rows ─────────────────────────────────────────────────
  const read = (r: Row | undefined): Known | null =>
    r
      ? {
          stamps: r.stamps ? JSON.parse(r.stamps as string) : null,
          has: r.has ? JSON.parse(r.has as string) : null,
          text: r.text ? JSON.parse(r.text as string) : null,
          gone: r.gone ? JSON.parse(r.gone as string) : null,
          into: r.into_key as string | null,
          seq: r.seq as number,
        }
      : null;
  const known = (table: string, key: string) => read(first('select * from sync_rows where tbl = ? and key = ?', [table, key]));
  function save(table: string, key: string, k: Known) {
    const json = (v: unknown) => (v ? JSON.stringify(v) : null);
    run('insert or replace into sync_rows (tbl, key, seq, stamps, has, text, gone, into_key) values (?, ?, ?, ?, ?, ?, ?, ?)', table, key, k.seq, json(k.stamps), json(k.has), json(k.text), json(k.gone), k.into);
  }
  const forget = (table: string, key: string) => run('delete from sync_rows where tbl = ? and key = ?', table, key);

  /** This device's next number: above any seen, and close to the clock when the clock is right. */
  function next(): number {
    if (!turn) {
      turn = Math.max(Number(one('select clock from sync_device')) + 1, Date.now());
      run('update sync_device set clock = ?1, mine = ?1', turn);
    }
    return turn;
  }
  function seen(): Seen {
    const r = rowsOf('select mine, seen from sync_device')[0];
    return { ...(JSON.parse(r.seen as string) as Seen), [device]: r.mine as number };
  }

  const where = (table: string) => (table === 'profiles' ? '?1 is not null' : TABLES[table].key.map((k, i) => `${k} = ?${i + 1}`).join(' and '));
  const parts = (table: string, key: string): SqlValue[] => (TABLES[table].key.length > 1 ? key.split('|') : [key]);
  const exists = (table: string, key: string) => !!one(`select 1 from ${table} where ${where(table)}`, ...parts(table, key));
  const rowAt = (table: string, key: string): Row | null => {
    const row = first(`select * from ${table} where ${where(table)}`, parts(table, key));
    return row ? decode(row) : null;
  };

  /** What a record can't be without: the text of a highlight, the text and the tag of a tagged text. */
  function holders(table: string, key: string): [string, string][] {
    const rule = TABLES[table];
    if (rule.key.length > 1) return key.split('|').flatMap((id, i) => (rule.refs?.[rule.key[i]] ? [[rule.refs[rule.key[i]].to, id]] : []));
    const item = table === 'annotations' ? (one('select item_id from annotations where id = ?', key) as string | undefined) : undefined;
    return item ? [['items', item]] : [];
  }
  /** Whoever deletes something without knowing of what it holds, doesn't delete it. */
  function cover(table: string, key: string, has: Seen) {
    for (const [to, id] of holders(table, key)) {
      const k = known(to, id);
      if (!k?.stamps || includes(k.has, has)) continue;
      save(to, id, { ...k, has: together(k.has, has) });
      cover(to, id, has);
    }
  }

  /** It went with something it can't be without: that deletion knew of all it includes. */
  const wentWith = (holding: [string, string][], has: Seen): boolean =>
    holding.some(([to, id]) => {
      const gone = known(to, id)?.gone;
      return (!!gone && includes(gone, has)) || wentWith(holders(to, id), has);
    });

  /** The fields that a change to these columns writes. */
  function fieldsOf(table: string, cols: string[], isNote: boolean): string[] {
    const name = (c: string) => (table === 'items' && c === 'body' && !isNote ? 'file' : (TOGETHER[table]?.[c] ?? c));
    return [...new Set(cols.map(name))];
  }

  function record(request: TableRequest | null) {
    const touched = rowsOf('select * from sync_touched order by n');
    if (!touched.length) return;
    run('delete from sync_touched');
    // Only bringing back a backup gives ids to records and leaves the ones already there alone.
    const restoring = request?.op === 'upsert' && !!request.ignoreDuplicates && request.rows?.[0]?.id != null;
    const last = new Map<string, Row[]>();
    for (const t of touched) {
      if (t.tbl === 'profiles') {
        t.key = SETTINGS_KEY;
        if (t.op !== 'u') continue;
      }
      const id = `${t.tbl}|${t.key}`;
      last.set(id, [...(last.get(id) ?? []), t]);
    }
    // Using something is work on it (a highlight in a text, a text in a project, a tag): deleting it
    // elsewhere, without knowing, won't take it away.
    const reached = new Map<string, [string, string]>();
    const reach = (table: string, key: string) => {
      for (const [to, id] of holders(table, key)) {
        if (reached.has(`${to}|${id}`)) continue;
        reached.set(`${to}|${id}`, [to, id]);
        reach(to, id);
      }
    };
    for (const list of last.values()) {
      const { tbl, key, op } = list[list.length - 1] as { tbl: string; key: string; op: string };
      if (op === 'd') {
        // What leaves along with something else needs no mark of its own.
        if (request?.table !== tbl) forget(tbl, key);
        else {
          const n = next();
          save(tbl, key, { stamps: null, has: null, text: null, gone: seen(), into: null, seq: n });
        }
        continue;
      }
      // (Deleting a project leaves its subprojects without a parent: that is a change to them.)
      const isNew = list.some((t) => t.op === 'i');
      const row = isNew || TABLES[tbl].key.length === 1 ? rowAt(tbl, key)! : null;
      const isNote = row?.kind === 'note';
      const now = known(tbl, key);
      const fields = isNew ? [REST] : changedFields(tbl, list, row, isNote);
      if (!fields.some((f) => f !== 'updated_at')) continue; // only what each device works out
      const n = next();
      const time = restoring ? (row?.updated_at ? Date.parse(row.updated_at as string) : 1) : n;
      const stamps = isNew ? {} : { ...now?.stamps };
      for (const f of fields) stamps[f] = stampOf(n, device, Math.min(time, n));
      const text = isNote && (isNew || fields.includes(writtenIn(row!))) ? { ...(isNew ? {} : now?.text), [device]: n } : (now?.text ?? null);
      save(tbl, key, { stamps, has: { ...(isNew ? {} : now?.has), [device]: n }, text, gone: now?.gone ?? null, into: null, seq: n });
      reach(tbl, key);
      for (const [c, ref] of Object.entries(TABLES[tbl].refs ?? {})) {
        if (ref.optional && row?.[c] && (isNew || fields.includes(c))) reached.set(`${ref.to}|${row[c]}`, [ref.to, row[c] as string]);
      }
    }
    for (const [table, key] of reached.values()) write(table, key, null);
  }

  function changedFields(table: string, list: Row[], row: Row | null, isNote: boolean): string[] {
    const cols = new Set(list.flatMap((t) => String(t.cols ?? '').split(',').filter(Boolean)));
    const out: string[] = [];
    for (const c of DETAILS) {
      if (table !== 'items' || !cols.delete(c)) continue;
      const before = JSON.parse(list.find((t) => t[c] !== null)![c] as string) as Row;
      const after = row![c] as Row;
      for (const k of new Set([...Object.keys(before), ...Object.keys(after)])) if (plain(before[k]) !== plain(after[k])) out.push(`${c}.${k}`);
    }
    return [...fieldsOf(table, [...cols], isNote), ...out];
  }

  /** This device writes a field by itself, to settle something (null: something inside the record). */
  function write(table: string, key: string, name: string | null, text = false) {
    const k = known(table, key);
    if (!k?.stamps) return;
    const n = next();
    save(table, key, { ...k, stamps: name ? { ...k.stamps, [name]: stampOf(n, device) } : k.stamps, has: { ...k.has, [device]: n }, text: text ? { ...k.text, [device]: n } : k.text, seq: n });
  }

  // ── Giving ────────────────────────────────────────────────────────────────
  function changes(since: number | null): Changes {
    const after = since ?? -1;
    const rows: ChangedRow[] = [];
    for (const table of ORDER) {
      const cols = travels.get(table)!;
      if (table === 'profiles') {
        const k = known(table, SETTINGS_KEY);
        const row = k?.stamps && k.seq > after ? rowAt(table, SETTINGS_KEY) : null;
        if (row) rows.push({ t: table, k: SETTINGS_KEY, s: k!.stamps!, h: k!.has!, v: Object.fromEntries(cols.map((c) => [c, row[c]])) });
        continue;
      }
      const values = cols.length ? `, ${cols.map((c) => `r."${c}" as "v_${c}"`).join(', ')}` : '';
      const from = cols.length ? `sync_rows s left join ${table} r on r.id = s.key` : 'sync_rows s';
      for (const r of rowsOf(`select s.*${values} from ${from} where s.tbl = ? and s.seq > ? order by s.key`, [table, after])) {
        const k = read(r)!;
        const out: ChangedRow = { t: table, k: r.key as string };
        if (k.into) out.into = k.into;
        if (k.gone) out.g = k.gone;
        if (k.stamps) {
          out.s = k.stamps;
          out.h = k.has!;
          if (k.text) out.b = k.text;
          out.v = decode(Object.fromEntries(cols.map((c) => [c, r[`v_${c}`]])));
        }
        rows.push(out);
      }
    }
    const { [device]: to, ...others } = seen();
    // Whoever has the whole library has seen all that this device has, also what waits for something else.
    if (since === null) rows.push(...rowsOf('select row from sync_waiting').map((w) => JSON.parse(w.row as string) as ChangedRow));
    return { format: 'qipu-changes', version: CHANGES_VERSION, device, from: since ?? 0, to, seen: { ...(since === null ? others : {}), [device]: to }, rows };
  }

  // ── Combining ──────────────────────────────────────────────────────────────
  function merge(theirs: Changes, names: DeviceNames = {}): ReturnType<Recorder['merge']> {
    const mine = seen();
    const nothing = { needsAll: false, changed: false, copies: [] };
    if (theirs.device === device || includes(mine, theirs.seen)) return nothing;
    // Something of theirs in between was never seen: only their whole library has it.
    if (theirs.from > (mine[theirs.device] ?? 0)) return { ...nothing, needsAll: true };

    const at = new Date().toISOString();
    let changed = false;
    const written = new Set<string>(); // notes whose text came with these changes
    const keysBefore = new Map<string, string | null>();
    const sameAs = new Map<string, string>();
    const texts: { noteId: string; body: string; other: Row; stamp: string; theirs: boolean }[] = [];
    const refs: { table: string; key: string; column: string; to: string; row: ChangedRow }[] = [];
    const uniques: { table: string; key: string }[] = [];
    const waiting: ChangedRow[] = [];
    /** Names that can't repeat, held back until every record is in. */
    const held = new Map<string, Row>();
    const wanted = (table: string, key: string): Row => held.get(`${table}|${key}`) ?? {};
    const hold = (table: string, key: string, names: Row) => {
      held.set(`${table}|${key}`, { ...wanted(table, key), ...names });
      uniques.push({ table, key });
    };

    const all = [...rowsOf('select row from sync_waiting').map((w) => JSON.parse(w.row as string) as ChangedRow), ...theirs.rows];
    run('delete from sync_waiting');
    let clock = Math.max(Number(one('select clock from sync_device')), ...Object.values(theirs.seen));
    for (const r of theirs.rows) for (const s of Object.values(r.s ?? {})) clock = Math.max(clock, readStamp(s).n, readStamp(s).time);
    for (const r of theirs.rows) for (const n of Object.values({ ...r.g, ...r.h })) clock = Math.max(clock, n);
    const others = together(mine, theirs.seen)!;
    delete others[device];
    run('update sync_device set clock = ?, seen = ?', clock, JSON.stringify(others));

    // 1. Each record by itself, first those that others point to.
    for (const table of ORDER) for (const r of all) if (r.t === table && !r.into) combine(r);
    // 2. The same tag, file or highlight added on two devices becomes one.
    for (const r of all) if (r.into) join(r.t, r.k, r.into, r);
    // 3. Names that can't repeat (they were left out until every record was there).
    for (const table of ['tags', 'items', 'annotations']) for (let i = 0; i < uniques.length; i++) if (uniques[i].table === table) settle(table, uniques[i].key);
    for (const key of new Set(uniques.filter((u) => u.table === 'items').map((u) => finalKey('items', u.key)))) settleCitekey(key);
    // 4. What points to something that may have arrived later.
    for (const ref of refs) {
      const [key, to] = [finalKey(ref.table, ref.key), finalKey(TABLES[ref.table].refs![ref.column].to, ref.to)];
      if (!exists(ref.table, key) || key === to) continue;
      if (exists(TABLES[ref.table].refs![ref.column].to, to)) {
        run(`update ${ref.table} set ${ref.column} = ? where id = ?`, to, key);
        if (ref.table === 'projects') openLoop(key);
      } else if (!known(TABLES[ref.table].refs![ref.column].to, to)) waiting.push(ref.row);
    }
    // 5. The other text of a note changed on two devices.
    const copies = texts.flatMap((t) => keepCopy(t) ?? []);
    // 6. Notes of this device follow the citekeys and ids that changed.
    follow();

    for (const r of waiting) run('insert into sync_waiting (row) values (?)', JSON.stringify(r));
    // What left along with something else.
    for (const t of rowsOf("select distinct tbl, key from sync_touched where op = 'd'")) {
      const k = known(t.tbl as string, t.key as string);
      if (k?.stamps && !exists(t.tbl as string, t.key as string)) forget(t.tbl as string, t.key as string);
    }
    changed ||= !!one('select 1 from sync_touched where op <> \'u\' or cols <> \'\' limit 1');
    run('delete from sync_touched');
    return { needsAll: false, changed, copies };

    function combine(r: ChangedRow) {
      const table = r.t;
      const rule = TABLES[table];
      if (!rule) return;
      let key = finalKey(table, r.k);
      const values: Row = { ...r.v };
      // Records that became another one, wherever they are named.
      if (rule.key.length > 1) {
        const ids = r.k.split('|').map((id, i) => (rule.refs?.[rule.key[i]] ? finalKey(rule.refs[rule.key[i]].to, id) : id));
        if (table === 'item_links' && ids[0] === ids[1]) return;
        key = ids.join('|');
        rule.key.forEach((c, i) => (values[c] = ids[i]));
      } else for (const [c, ref] of Object.entries(rule.refs ?? {})) if (typeof values[c] === 'string') values[c] = finalKey(ref.to, values[c] as string);

      const k = known(table, key);
      const gone = together(k?.gone, r.g);
      if (table === 'profiles') return void (r.s && r.v && combineSettings(r.s, r.v));
      const row = k?.stamps ? rowAt(table, key) : null;
      const old = row && { ...row, ...wanted(table, key) };
      if (!r.s) {
        // Deleted there.
        if (!k?.stamps) return save(table, key, { stamps: null, has: null, text: null, gone, into: null, seq: k?.seq ?? 0 });
        if (alive(k.has, gone)) {
          save(table, key, { ...k, gone });
          if (!sameSeen(k.gone, gone)) stays(table, key);
        } else remove(table, key, gone, k.seq);
        return;
      }
      // A record whose text, tag or project is not here: still to come, or deleted.
      for (const [c, ref] of Object.entries(rule.refs ?? {})) {
        if (ref.optional || exists(ref.to, values[c] as string)) continue;
        const parent = known(ref.to, values[c] as string);
        // What its deletion knew of went with it. The rest waits: the deletion may turn out not to hold.
        if (!parent?.gone || !includes(parent.gone, r.h)) waiting.push(r);
        return;
      }
      const holding = table === 'annotations' ? ([['items', values.item_id]] as [string, string][]) : holders(table, key);
      const has = together(k?.has, r.h)!;
      if (wentWith(holding, has)) return old ? run(`delete from ${table} where ${where(table)}`, ...parts(table, key)) : undefined;
      if (!old) {
        if (!alive(r.h, gone)) return save(table, key, { stamps: null, has: null, text: null, gone, into: null, seq: k?.seq ?? 0 });
        if (!put(table, key, values, null, r)) return;
        save(table, key, { stamps: r.s, has: r.h!, text: r.b ?? null, gone, into: null, seq: k?.seq ?? 0 });
        cover(table, key, r.h!);
        if (table === 'items') written.add(key);
        return;
      }

      // Here and there: field by field.
      const [here, there] = [k!.stamps!, r.s];
      const stamps: Record<string, string> = { [REST]: latest(here[REST], there[REST])! };
      const change: Row = {};
      const cols = travels.get(table)!.filter((c) => c in values);
      const isNote = old.kind === 'note';
      const take = (name: string, pairs: [unknown, unknown][]) => {
        const which = later(field(there, name), field(here, name));
        const winner = latest(field(here, name), field(there, name))!;
        if (winner !== stamps[REST]) stamps[name] = winner;
        if (which) return which > 0;
        const different = pairs.find(([a, b]) => plain(a) !== plain(b));
        return !!different && greater(different[0], different[1]);
      };
      for (const name of fieldsOf(table, cols.filter((c) => table !== 'items' || !DETAILS.includes(c)), isNote)) {
        const inside = cols.filter((c) => fieldsOf(table, [c], isNote)[0] === name);
        if (take(name, inside.map((c) => [values[c], old[c]]))) for (const c of inside) if (plain(values[c]) !== plain(old[c])) change[c] = values[c];
      }
      if (table === 'items') {
        for (const c of DETAILS) {
          if (!cols.includes(c)) continue;
          const [ours, others] = [old[c] as Row, values[c] as Row];
          const result: Row = { ...ours };
          const names = Object.keys({ ...here, ...there }).filter((f) => f.startsWith(`${c}.`)).map((f) => f.slice(c.length + 1));
          for (const d of new Set([...Object.keys(ours), ...Object.keys(others), ...names])) {
            if (!take(`${c}.${d}`, [[others[d], ours[d]]])) continue;
            if (others[d] === undefined) delete result[d];
            else result[d] = others[d];
          }
          if (plain(result) !== plain(ours)) change[c] = result;
        }
      }

      if (!alive(has, gone)) return remove(table, key, gone, k!.seq);
      if (isNote) {
        const name = writtenIn(old);
        const [a, b, now] = [old, values, { ...old, ...change }].map((n) => writtenOf(n, name));
        if (plain(a) !== plain(b)) {
          const theirsWins = plain(now) === plain(b);
          const [kept, other] = theirsWins ? [b, a] : [a, b];
          const stamp = field(theirsWins ? here : there, name);
          const { n, device: author } = readStamp(stamp);
          // Whoever wrote the text that stays had not seen the other one.
          const unseen = ((theirsWins ? r.b : k!.text)?.[author] ?? 0) < n;
          const empty = name === 'body' ? !String(other).trim() : !other;
          if (unseen && !empty && !(old.type === 'note' && linesWithin(String(other), String(kept)))) {
            const loser = theirsWins ? old : values;
            texts.push({ noteId: key, body: String(loser.body ?? ''), other: name === 'body' ? {} : { [name.slice('metadata.'.length)]: other }, stamp, theirs: !theirsWins });
          }
        }
        if ('body' in change) written.add(key);
      }
      if (Object.keys(change).length && !put(table, key, change, old, r)) return;
      save(table, key, { stamps, has, text: together(k!.text, r.b), gone, into: null, seq: k!.seq });
      cover(table, key, has);
      if (gone && !sameSeen(k!.gone, gone)) stays(table, key);
    }

    function combineSettings(there: Record<string, string>, values: Row) {
      const old = rowAt('profiles', SETTINGS_KEY);
      if (!old) return void waiting.push({ t: 'profiles', k: SETTINGS_KEY, s: there, h: {}, v: values });
      const k = known('profiles', SETTINGS_KEY);
      const stamps = { ...k?.stamps };
      const change: Row = {};
      for (const c of SETTINGS) {
        if (!there[c] || !(c in values)) continue;
        const which = later(there[c], stamps[c]);
        // The person's own kinds of sources are only ever added.
        if (c === 'source_types') change[c] = [...new Set([...(old[c] as string[]), ...(values[c] as string[])])].sort();
        else if (which > 0) change[c] = values[c];
        stamps[c] = latest(stamps[c], there[c])!;
      }
      for (const c of Object.keys(change)) {
        if (plain([change[c]].flat().sort()) === plain([old[c]].flat().sort()) && c === 'source_types') continue;
        run(`update profiles set ${c} = ?`, encode(c, change[c]));
      }
      save('profiles', SETTINGS_KEY, { stamps, has: k?.has ?? null, text: null, gone: null, into: null, seq: k?.seq ?? 0 });
    }

    /** Write a record. One that breaks a rule of the database waits, and never stops the rest. */
    function put(table: string, key: string, values: Row, old: Row | null, r: ChangedRow): boolean {
      const rule = TABLES[table];
      let row: Row = { ...values };
      for (const [c, ref] of Object.entries(rule.refs ?? {})) {
        if (!ref.optional || !(c in row) || row[c] == null) continue;
        refs.push({ table, key, column: c, to: row[c] as string, row: r });
        delete row[c];
        if (old) row[c] = null;
      }
      if (rule.key.length === 1 && !old) row.id = key;
      if (table === 'items') {
        if ('citekey' in row || (!old && row.kind !== 'note')) keysBefore.set(key, keysBefore.has(key) ? keysBefore.get(key)! : ((old?.citekey as string | null) ?? null));
        if (row.csl !== undefined || !old) row = { ...derive({ ...old, ...row }, false), ...row };
        if (old) row = Object.fromEntries(Object.entries(row).filter(([c]) => c in values || ['year', 'date_precision', 'creators_text', 'sort_creator'].includes(c)));
      }
      // Names that can't repeat wait until every record is in (two tags may have swapped theirs).
      const names: Row = {};
      const later = (c: string, meanwhile: unknown) => {
        if (!(c in row)) return;
        names[c] = row[c];
        if (row[c] != null) row[c] = meanwhile;
      };
      if (table === 'items') {
        later('citekey', null);
        later('drive_file_id', `\u0000${key}`);
      }
      if (table === 'annotations') later('pdf_ref', null);
      if (table === 'tags' && 'path' in row) row.path_key = `\u0000${key}`;
      if (!old && columns(table).has('user_id')) row.user_id = userId;
      if (old && table === 'items') {
        row.revision = Number(old.revision) + 1;
        keepVersion(old, row, at);
      }
      if (!old && columns(table).has('created_at')) row.created_at ??= at;
      const cols = Object.keys(row).filter((c) => columns(table).has(c));
      const bind = cols.map((c) => encode(c, row[c]));
      try {
        run('savepoint one_record');
        if (old) run(`update ${table} set ${cols.map((c) => `"${c}" = ?`).join(', ')} where id = ?`, ...bind, key);
        else run(`insert into ${table} (${cols.map((c) => `"${c}"`).join(', ')}) values (${cols.map(() => '?').join(', ')})`, ...bind);
        run('release one_record');
      } catch (e) {
        run('rollback to one_record');
        run('release one_record');
        console.warn('Qipu could not write a change from another device yet:', table, e);
        waiting.push(r);
        return false;
      }
      if (Object.keys(names).length || (table === 'tags' && 'path' in row)) hold(table, key, names);
      return true;
    }

    /** Give a record its name, or join it with the one that has it. */
    function settle(table: string, first: string) {
      const key = finalKey(table, first);
      if (!exists(table, key)) return;
      const same = (sql: string, ...bind: SqlValue[]) => one(sql, ...bind) as string | undefined;
      if (table === 'tags') {
        const path = one('select path from tags where id = ?', key) as string;
        const other = same('select id from tags where path_key = ? and id <> ?', path.toLowerCase(), key);
        if (other) return settle(table, unite(table, key, other));
        run('update tags set path_key = ? where id = ?', path.toLowerCase(), key);
        return;
      }
      const column = table === 'items' ? 'drive_file_id' : 'pdf_ref';
      const name = wanted(table, key)[column] as string | undefined;
      if (!name) return;
      const other =
        table === 'items'
          ? same('select id from items where drive_file_id = ? and id <> ?', name, key)
          : same('select a.id from annotations a join annotations b on a.item_id = b.item_id where a.pdf_ref = ?1 and b.id = ?2 and a.id <> ?2', name, key);
      if (other) return settle(table, unite(table, key, other));
      run(`update ${table} set ${column} = ? where id = ?`, name, key);
    }

    function settleCitekey(key: string) {
      const name = wanted('items', key).citekey as string | undefined;
      if (!name || !exists('items', key)) return;
      const other = one('select id from items where citekey = ? and id <> ?', name, key) as string | undefined;
      if (!other) return run('update items set citekey = ? where id = ?', name, key);
      // The one that had it first keeps it.
      const [a, b] = [known('items', key)!.stamps!, known('items', other)!.stamps!];
      const order = later(field(a, 'citekey'), field(b, 'citekey')) || (key < other ? -1 : 1);
      const loser = order < 0 ? other : key;
      const row = rowAt('items', loser)!;
      const taken = new Set([...(db.selectValues('select citekey from items where citekey is not null') as string[]), name]);
      for (const names of held.values()) if (names.citekey) taken.add(names.citekey as string);
      const free = nextCitekey(citekeyBase(row.csl as CslData, String(row.title), row.year as number | null), taken);
      if (!keysBefore.has(loser)) keysBefore.set(loser, row.citekey as string | null);
      run('update items set citekey = ? where id = ?', free, loser);
      write('items', loser, 'citekey');
      if (loser !== key) run('update items set citekey = ? where id = ?', name, key);
    }

    /** Two records that are the same thing: the one with the lower id stays, on every device. */
    function unite(table: string, a: string, b: string): string {
      const [stays, leaves] = a < b ? [a, b] : [b, a];
      join(table, leaves, stays, null);
      write(table, stays, null); // so that deleting it elsewhere, without knowing this, doesn't take both
      return stays;
    }

    function join(table: string, leaves: string, into: string, r: ChangedRow | null) {
      const other = finalKey(table, into);
      const now = known(table, leaves);
      if (now?.into) {
        const before = finalKey(table, leaves);
        if (before !== other && exists(table, before) && exists(table, other)) unite(table, before, other);
        return;
      }
      if (leaves === other) return;
      if (!known(table, other)) return void (r && waiting.push(r));
      sameAs.set(leaves, other);
      const row = now?.stamps ? rowAt(table, leaves) : null;
      const names = wanted(table, leaves);
      // What was written in it goes to the other one (which comes back if it had been deleted without knowing).
      if (row) {
        const values = Object.fromEntries(travels.get(table)!.map((c) => [c, names[c] ?? row[c]]));
        combine({ t: table, k: other, s: now!.stamps!, h: now!.has!, v: values, ...(now!.gone ? { g: now!.gone } : {}) });
        sendAgain(table, other);
      }
      // Those who point to it, now point to the other one (also the marks of what was taken from it).
      for (const [child, rule] of Object.entries(TABLES)) {
        for (const [column, ref] of Object.entries(rule.refs ?? {})) {
          if (ref.to !== table) continue;
          if (rule.key.length === 1) {
            if (!row || !exists(table, other)) continue;
            const moved = db.selectValues(`select id from ${child} where ${column} = ? and id <> ?`, [leaves, other]) as string[];
            if (child === 'annotations') {
              for (const c of rowsOf('select id, pdf_ref from annotations where item_id = ? and pdf_ref is not null', [leaves])) {
                hold(child, c.id as string, { pdf_ref: c.pdf_ref });
              }
              run('update annotations set pdf_ref = null where item_id = ?', leaves);
            }
            run(`update ${child} set ${column} = ? where ${column} = ? and id <> ?`, other, leaves, other);
            if (!ref.optional) for (const id of moved) stays(child, id);
            continue;
          }
          const place = rule.key.indexOf(column);
          for (const c of rowsOf('select * from sync_rows where tbl = ? and instr(key, ?)', [child, leaves])) {
            const ids = (c.key as string).split('|');
            if (ids[place] !== leaves) continue;
            const k = read(c)!;
            ids[place] = other;
            run(`delete from ${child} where ${where(child)}`, ...parts(child, c.key as string));
            forget(child, c.key as string);
            if (child !== 'item_links' || ids[0] !== ids[1]) {
              combine({ t: child, k: ids.join('|'), ...(k.stamps ? { s: k.stamps, h: { ...k.has, [device]: next() }, v: {} } : {}), ...(k.gone ? { g: k.gone } : {}) });
              sendAgain(child, ids.join('|'));
            }
          }
        }
      }
      if (row) run(`delete from ${table} where id = ?`, leaves);
      held.delete(`${table}|${leaves}`);
      save(table, leaves, { stamps: null, has: null, text: null, gone: null, into: other, seq: r ? 0 : next() });
    }

    /** Two projects moved one inside the other on two devices: the last move is undone. */
    function openLoop(from: string) {
      const path: string[] = [];
      for (let id: string | null = from; id; id = (one('select parent_id from projects where id = ?', id) as string | null) ?? null) {
        const start = path.indexOf(id);
        if (start < 0) {
          path.push(id);
          continue;
        }
        const loop = path.slice(start);
        const moved = (p: string) => field(known('projects', p)!.stamps!, 'parent_id');
        const lastMoved = loop.reduce((a, b) => (later(moved(a), moved(b)) >= 0 ? a : b));
        run('update projects set parent_id = null where id = ?', lastMoved);
        write('projects', lastMoved, 'parent_id');
        return;
      }
    }

    function keepCopy({ noteId, body, other, stamp, theirs }: (typeof texts)[number]): { noteId: string; copyId: string } | null {
      const copyId = idFrom(`${noteId}|${stamp}`);
      const note = rowAt('items', noteId);
      if (!note || known('items', copyId)) return null;
      const { n, device: author } = readStamp(stamp);
      // "Hau (iPhone)", or "Hau (2)" when nobody knows what that device is called.
      const from = names[author];
      let title = '';
      for (let i = from ? 1 : 2; !title || one("select 1 from items where kind = 'note' and deleted_at is null and qipu_fold(title) = qipu_fold(?)", title); i++) {
        title = `${note.title} (${[from, i > 1 && i].filter(Boolean).join(' ')})`;
      }
      const values: Row = { ...Object.fromEntries(travels.get('items')!.map((c) => [c, note[c]])), title, body, metadata: { ...(note.metadata as Row), ...other, otherVersionOf: noteId, ...(from ? { otherVersionFrom: from } : {}) } };
      const s = { [REST]: stamp };
      const h = { [author]: n };
      combine({ t: 'items', k: copyId, s, h, b: h, v: values });
      if (!exists('items', copyId)) return null;
      if (!theirs) written.delete(copyId); // written here, so its citekeys follow this library's
      if (note.anchor_item_id) run('update items set anchor_item_id = ? where id = ?', note.anchor_item_id as string, copyId);
      for (const [table, place] of [['item_tags', 0], ['item_projects', 0], ['item_links', 0], ['note_annotations', 0]] as const) {
        for (const c of rowsOf(`select * from ${table} where ${TABLES[table].key[place]} = ?`, [noteId])) {
          const ids = TABLES[table].key.map((column) => c[column] as string);
          ids[place] = copyId;
          combine({ t: table, k: ids.join('|'), s, h, v: {} });
          sendAgain(table, ids.join('|'));
        }
      }
      sendAgain('items', copyId);
      return { noteId, copyId };
    }

    function follow() {
      const keys = new Map<string, string>();
      for (const [id, before] of keysBefore) {
        const now = one('select citekey from items where id = ?', finalKey('items', id)) as string | null | undefined;
        if (before && now && before !== now) keys.set(before, now);
      }
      for (const key of keys.keys()) {
        for (const note of rowsOf("select id, body from items where kind = 'note' and instr(body, ?)", [`@${key}`])) if (!written.has(note.id as string)) rewrite(note, renameCitekeys(note.body as string, keys));
      }
      // Links to an item that became another one, also from a canvas' cards.
      for (const [id, now] of sameAs) {
        for (const note of rowsOf("select id, body, metadata from items where kind = 'note' and (instr(body, ?1) or instr(metadata, ?1))", [id])) {
          const other = finalKey('items', now);
          rewrite(note, String(note.body ?? '').replaceAll(id, other), String(note.metadata).replaceAll(id, other));
        }
      }
    }
    function rewrite(note: Row, body: string, metadata = note.metadata) {
      if (body === (note.body ?? '') && metadata === note.metadata) return;
      const key = note.id as string;
      const { type } = rowAt('items', key)!;
      run('update items set body = ?, metadata = coalesce(?, metadata), revision = revision + 1, updated_at = ? where id = ?', body, (metadata as string) ?? null, at, key);
      if (body !== (note.body ?? '')) write('items', key, 'body', !WRITTEN[type as string]);
      if (metadata !== note.metadata) for (const name of Object.values(WRITTEN)) if (writtenIn({ type }) === name) write('items', key, name, true);
      write('items', key, 'updated_at');
    }
  }

  /** Which record this one became, if it turned out to be the same as another. */
  function finalKey(table: string, key: string): string {
    for (let k = key; ; ) {
      const into = one('select into_key from sync_rows where tbl = ? and key = ?', table, k) as string | null | undefined;
      if (!into) return k;
      k = into;
    }
  }

  function remove(table: string, key: string, gone: Seen | null, seq: number) {
    run(`delete from ${table} where ${where(table)}`, ...parts(table, key));
    save(table, key, { stamps: null, has: null, text: null, gone, into: null, seq });
  }

  const sendAgain = (table: string, key: string) => run('update sync_rows set seq = ? where tbl = ? and key = ?', next(), table, key);

  /** Another device had deleted this and will have it again: it stays, with all that is in it here. */
  function stays(table: string, key: string) {
    write(table, key, null);
    cover(table, key, { [device]: next() });
    for (const [child, rule] of Object.entries(TABLES)) {
      for (const [column, ref] of Object.entries(rule.refs ?? {})) {
        if (ref.to !== table) continue;
        for (const c of rowsOf(`select ${rule.key.join(` || '|' || `)} as key from ${child} where ${column} = ?`, [key])) {
          // What only points to it was not deleted there.
          if (ref.optional) sendAgain(child, c.key as string);
          else if (known(child, c.key as string)?.has?.[device] !== next()) stays(child, c.key as string);
        }
      }
    }
  }

  /** Each request takes its own number. */
  const afresh = <A extends unknown[], T>(f: (...args: A) => T) => (...args: A): T => {
    turn = 0;
    return f(...args);
  };
  const state = (): SyncState => ({ device, seen: seen(), empty: !one('select 1 from items union all select 1 from projects union all select 1 from tags limit 1') });

  return { record: afresh(record), changes, merge: afresh(merge), state, step: afresh(() => void next()) };
}
