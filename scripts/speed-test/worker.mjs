// The speed test's work, away from the page so the screen never freezes: a SQLite database kept on
// disk by the browser (OPFS), filled with made-up text. Nothing real, nothing sent anywhere.
import sqlite3InitModule from './sqlite/index.mjs';

const WORDS_PER_PAGE = 400;
const VOCABULARY = 200_000;
const DB = '/speed-test.db';
let sqlite3, pool, db;

const now = () => performance.now();
const round = (n) => Math.round(n * 10) / 10;

// Same words every time (seeded), so runs in different browsers compare.
let seed = 1;
const random = () => {
  seed = (seed + 0x6d2b79f5) | 0;
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};
// Like real language: a few short words are everywhere, most words are rare and longer.
const letters = 'aaaaeeeeeiiiooosnrltdcmupbgvqhfzjáéíóñ';
const vocabulary = (() => {
  const words = [];
  for (let i = 0; i < VOCABULARY; i++) {
    let n = Math.max(2, Math.round(1.5 + Math.log10(i + 1) * 1.5 + random() * 2));
    let w = '';
    while (n--) w += letters[Math.floor(random() * letters.length)];
    words.push(w);
  }
  return words;
})();
const word = () => vocabulary[Math.floor(Math.pow(VOCABULARY, random())) - 1] ?? vocabulary[0];
const text = (n) => Array.from({ length: n }, word).join(' ');

async function open() {
  sqlite3 ??= await sqlite3InitModule({ print: () => {}, printErr: () => {} });
  pool ??= await sqlite3.installOpfsSAHPoolVfs({ name: 'qipu-speed-test' });
  db = new pool.OpfsSAHPoolDb(DB);
  // At most 32 MB of the database in memory at once.
  db.exec('pragma cache_size = -32768; pragma temp_store = memory; pragma synchronous = normal;');
}
const value = (sql, bind) => db.selectValue(sql, bind);
const memoryMB = () => Math.round(sqlite3.wasm.memory.buffer.byteLength / 1e6);

function build({ items, pages, annotations }) {
  seed = 42;
  db.exec(`
    create table item_pages (id integer primary key, item_id integer not null, page integer not null, text text not null);
    create virtual table pages_fts using fts5(text, content='item_pages', content_rowid='id',
      tokenize="unicode61 remove_diacritics 2");
    create table items (id integer primary key, data text not null);
    create table annotations (id integer primary key, item_id integer not null, data text not null);`);
  let making = 0;
  let saving = 0;
  let characters = 0;
  let id = 0;
  const addPage = db.prepare('insert into item_pages values (?,?,?,?)');
  const index = db.prepare('insert into pages_fts(rowid, text) values (?,?)');
  for (let item = 1; item <= items; item++) {
    const count = Math.floor((pages * item) / items) - Math.floor((pages * (item - 1)) / items);
    let t = now();
    const texts = Array.from({ length: count }, () => text(WORDS_PER_PAGE));
    making += now() - t;
    t = now();
    db.exec('begin');
    texts.forEach((page, i) => {
      id++;
      characters += page.length;
      addPage.bind([id, item, i + 1, page]).stepReset();
      index.bind([id, page]).stepReset();
    });
    db.exec('commit'); // one save per PDF, as the app would
    saving += now() - t;
    if (item % 5 === 0 || item === items) postMessage({ progress: item / items, label: `${item} of ${items} PDFs` });
  }
  addPage.finalize();
  index.finalize();

  db.exec('begin');
  const addItem = db.prepare('insert into items values (?,?)');
  for (let i = 1; i <= items * 4; i++) {
    addItem.bind([i, JSON.stringify({ title: text(10), authors: [text(2)], body: i % 4 === 0 ? text(300) : null })]).stepReset();
  }
  addItem.finalize();
  const addAnnotation = db.prepare('insert into annotations values (?,?,?)');
  for (let i = 1; i <= annotations; i++) {
    addAnnotation.bind([i, 1 + (i % items), JSON.stringify({ text: text(40), color: i % 5, rects: [[1, 2, 3, 4]] })]).stepReset();
  }
  addAnnotation.finalize();
  db.exec('commit');
  return { 'Text (million characters)': round(characters / 1e6), 'Making the made-up text (s, not counted)': round(making / 1000), 'Saving and indexing the text (s)': round(saving / 1000) };
}

// The same two steps as the app: the matching pages (first three of each item, and how many), then
// the passages of the first 100.
function search(query) {
  const t = now();
  const found = db.selectArrays(
    `with hits as (select p.item_id, p.page, p.id,
         count(*) over (partition by p.item_id) as total,
         row_number() over (partition by p.item_id order by p.page) as best
       from pages_fts f join item_pages p on p.id = f.rowid where pages_fts match ?)
     select item_id, page, id, total from hits where best <= 3 order by item_id, page`,
    [query],
  );
  const listed = now();
  const first = found.slice(0, 100).map((r) => r[2]);
  let passages = 0;
  if (first.length) {
    passages = db.selectArrays(
      `select rowid, snippet(pages_fts, 0, '[', ']', '…', 28) from pages_fts where pages_fts match ? and rowid in (${first.join(',')})`,
      [query],
    ).length;
  }
  return { items: new Set(found.map((r) => r[0])).size, pages: [...new Map(found.map((r) => [r[0], r[3]])).values()].reduce((a, b) => a + b, 0), listMs: round(listed - t), passagesMs: round(now() - listed), passages };
}

function searches() {
  const w = (rank) => vocabulary[rank];
  return Object.entries({
    'A very common word': `"${w(30)}"`,
    'An ordinary word': `"${w(3000)}"`,
    'A rare word': `"${w(120000)}"`,
    'Two words': `"${w(100)}" AND "${w(400)}"`,
    'A phrase': `"${w(5)} ${w(20)}"`,
    'Words that start with…': `"${w(3000).slice(0, 3)}" *`,
  }).map(([name, query]) => ({ name, ...search(query) }));
}

function loadLibrary() {
  const t = now();
  const items = db.selectValues('select data from items').map((d) => JSON.parse(d));
  const annotations = db.selectValues('select data from annotations').map((d) => JSON.parse(d));
  return { ms: round(now() - t), items: items.length, annotations: annotations.length };
}

function report(extra = {}) {
  return {
    ...extra,
    'Database on disk (MB)': Math.round((Number(value('pragma page_count')) * Number(value('pragma page_size'))) / 1e6),
    'Memory used by the database (MB)': memoryMB(),
  };
}

self.onmessage = async ({ data }) => {
  try {
    if (data.action === 'delete') {
      db?.close();
      db = undefined;
      if (!pool) await open().then(() => db.close());
      db = undefined;
      await pool.removeVfs();
      return postMessage({ deleted: true });
    }
    const t = now();
    if (!db) await open();
    const opening = round(now() - t);
    if (data.action === 'build') {
      db.close();
      await pool.wipeFiles();
      await open();
      const built = build(data);
      return postMessage({ done: report(built), library: loadLibrary(), searches: searches() });
    }
    // 'reopen': after closing or reloading the page, with nothing in memory yet.
    if (!value("select count(*) from sqlite_schema where name = 'items'")) return postMessage({ empty: true });
    const first = searches();
    postMessage({ done: report({ 'Opening the database again (ms)': opening }), library: loadLibrary(), searches: first });
  } catch (error) {
    postMessage({ error: String(error?.message ?? error) });
  }
};
