// Reading a BibTeX export (Paperpile, Zotero, Mendeley, JabRef…) into Qipu's CSL-JSON.
// Written for Qipu from the BibTeX format itself (no code taken from Zotero's translators, AGPL).
// Handles @string macros, "#" concatenation, braces and quotes, LaTeX accents, author lists,
// labels/keywords (→ tags) and attached file paths (used to find the PDF).

import type { CslData, CslName } from '@/data/types';

export interface BibEntry {
  /** The export's own key ("Mayer2002-ab"). */
  key: string;
  /** CSL type (book, article-journal…). */
  type: string;
  title: string;
  csl: CslData;
  /** Labels/keywords from the export (become Qipu tags). */
  tags: string[];
  /** File paths given in the entry, if any ("All Papers/M/Mayer 2002 - ….pdf"). */
  files: string[];
  /** Folders of the reference manager, with their hierarchy ("🍎 sem grado/Unidad tecnologias"): become projects. */
  folders?: string[];
  /** Google Drive ids of the entry's PDFs (Paperpile JSON): exact match with picked files. */
  driveIds?: string[];
  /** When the reference was added in the reference manager (ISO date). */
  addedAt?: string;
}

export interface BibParseResult {
  entries: BibEntry[];
  /** Entries that could not be read (shown, not imported). */
  problems: { key: string | null; message: string }[];
}

// ── Low-level parsing ─────────────────────────────────────────────────────────

const MONTHS: Record<string, string> = {
  jan: '1', feb: '2', mar: '3', apr: '4', may: '5', jun: '6',
  jul: '7', aug: '8', sep: '9', oct: '10', nov: '11', dec: '12',
};

interface RawEntry {
  type: string;
  key: string;
  fields: Record<string, string>;
}

class Reader {
  i = 0;
  constructor(readonly s: string) {}
  get done() {
    return this.i >= this.s.length;
  }
  peek() {
    return this.s[this.i];
  }
  skipSpace() {
    while (!this.done && /\s/.test(this.s[this.i])) this.i++;
  }
  /** A name: letters, digits and the usual punctuation of keys and field names. */
  word(): string {
    const start = this.i;
    while (!this.done && /[^\s,={}()"#%]/.test(this.s[this.i])) this.i++;
    return this.s.slice(start, this.i);
  }
  expect(c: string) {
    this.skipSpace();
    if (this.s[this.i] !== c) throw new Error(`Expected "${c}" at position ${this.i}`);
    this.i++;
  }
  /** {…} with nested braces; returns the inside, braces kept. */
  braced(): string {
    let depth = 0;
    const start = this.i;
    for (; this.i < this.s.length; this.i++) {
      const c = this.s[this.i];
      if (c === '\\') {
        this.i++;
        continue;
      }
      if (c === '{') depth++;
      else if (c === '}' && --depth === 0) {
        this.i++;
        return this.s.slice(start + 1, this.i - 1);
      }
    }
    throw new Error('A "{" is never closed');
  }
  /** "…" (braces inside may contain quotes). */
  quoted(): string {
    let depth = 0;
    const start = ++this.i;
    for (; this.i < this.s.length; this.i++) {
      const c = this.s[this.i];
      if (c === '\\') {
        this.i++;
        continue;
      }
      if (c === '{') depth++;
      else if (c === '}') depth--;
      else if (c === '"' && depth === 0) {
        this.i++;
        return this.s.slice(start, this.i - 1);
      }
    }
    throw new Error('A quote is never closed');
  }
  /** value ( # value )* */
  value(macros: Record<string, string>): string {
    const parts: string[] = [];
    for (;;) {
      this.skipSpace();
      const c = this.peek();
      if (c === '{') parts.push(this.braced());
      else if (c === '"') parts.push(this.quoted());
      else {
        const w = this.word();
        if (!w) throw new Error(`Missing value at position ${this.i}`);
        parts.push(/^\d+$/.test(w) ? w : macros[w.toLowerCase()] ?? w);
      }
      this.skipSpace();
      if (this.peek() !== '#') break;
      this.i++;
    }
    return parts.join('');
  }
}

function readRaw(text: string, problems: BibParseResult['problems']): RawEntry[] {
  const r = new Reader(text);
  const macros: Record<string, string> = { ...MONTHS };
  const entries: RawEntry[] = [];
  while (!r.done) {
    const at = text.indexOf('@', r.i);
    if (at < 0) break;
    r.i = at + 1;
    const type = r.word().toLowerCase();
    r.skipSpace();
    const open = r.peek();
    if (open !== '{' && open !== '(') continue;
    const close = open === '{' ? '}' : ')';
    if (type === 'comment' || type === 'preamble') {
      if (open === '{') r.braced();
      continue;
    }
    const entryStart = at;
    r.i++;
    try {
      if (type === 'string') {
        r.skipSpace();
        const name = r.word().toLowerCase();
        r.expect('=');
        macros[name] = r.value(macros);
        r.skipSpace();
        if (r.peek() === close) r.i++;
        continue;
      }
      r.skipSpace();
      const key = r.word();
      const fields: Record<string, string> = {};
      r.skipSpace();
      while (!r.done && r.peek() === ',') {
        r.i++;
        r.skipSpace();
        if (r.peek() === close) break;
        const name = r.word().toLowerCase();
        if (!name) throw new Error(`Unexpected "${r.peek()}" at position ${r.i}`);
        r.expect('=');
        fields[name] = r.value(macros);
        r.skipSpace();
      }
      r.expect(close);
      entries.push({ type, key, fields });
    } catch (e) {
      const key = text.slice(entryStart, entryStart + 200).match(/^@\w+\s*[{(]\s*([^,\s]+)/)?.[1] ?? null;
      problems.push({ key, message: e instanceof Error ? e.message : String(e) });
      // Continue after this entry: next line that starts with "@".
      const next = text.indexOf('\n@', r.i > entryStart ? entryStart + 1 : r.i);
      r.i = next < 0 ? text.length : next + 1;
    }
  }
  return entries;
}

// ── LaTeX to plain text ───────────────────────────────────────────────────────

const ACCENTS: Record<string, string> = {
  "'": '́', '`': '̀', '^': '̂', '"': '̈', '~': '̃', '=': '̄', '.': '̇',
  u: '̆', v: '̌', H: '̋', c: '̧', k: '̨', r: '̊', d: '̣', b: '̱',
};
const LETTERS: Record<string, string> = {
  ss: 'ß', o: 'ø', O: 'Ø', ae: 'æ', AE: 'Æ', oe: 'œ', OE: 'Œ', aa: 'å', AA: 'Å', l: 'ł', L: 'Ł', i: 'ı', j: 'ȷ',
  textendash: '–', textemdash: '—', textquoteleft: '‘', textquoteright: '’', textquotedblleft: '“', textquotedblright: '”',
  dots: '…', ldots: '…', textellipsis: '…', S: '§', P: '¶', copyright: '©', textregistered: '®', euro: '€', pounds: '£',
};

export function latexToText(input: string): string {
  const dotless = (x: string) => (x === '\\i' ? 'i' : x === '\\j' ? 'j' : x);
  let s = input;
  // Symbol accents: \'{e}  \'e  {\'e}  \'{\i}  \~n  \"u
  s = s.replace(/\\([`'^"~=.])\s*(?:\{\s*(\\?[A-Za-z])\s*\}|(\\?[A-Za-z]))/g, (_m, acc: string, a?: string, b?: string) => dotless(a ?? b ?? '') + ACCENTS[acc]);
  // Letter accents need braces or a space: \c{c}  \c c  \v{s}
  s = s.replace(/\\([uvHckrdb])(?:\s*\{\s*(\\?[A-Za-z])\s*\}|\s+(\\?[A-Za-z]))/g, (_m, acc: string, a?: string, b?: string) => dotless(a ?? b ?? '') + ACCENTS[acc]);
  // Special letters and symbols: \ss  \o  {\aa}  \textendash
  // A command ends at "{}" or at one space ("\ss{} x" keeps the space, "\ss x" does not).
  s = s.replace(/\\([A-Za-z]+)(?:\{\}|\s)?/g, (m, name: string) => (name in LETTERS ? LETTERS[name] : m));
  // Formatting commands keep their content: \emph{x}, \textit{x}…; other commands are dropped.
  s = s.replace(/\\(?:emph|textit|textbf|textsc|textrm|textsf|texttt|textup|textnormal|mkbibitalic|mkbibemph|enquote|url|mbox|uppercase|lowercase)\s*\{/g, '{');
  s = s.replace(/\\([&%$#_{}])/g, '$1');
  s = s.replace(/\\[A-Za-z]+\s?/g, '');
  s = s.replace(/---/g, '—').replace(/--/g, '–');
  s = s.replace(/(?<!\\)~/g, '\u00a0');
  s = s.replace(/\\\\/g, ' ');
  s = s.replace(/[{}]/g, '');
  return s.normalize('NFC').replace(/[\s\u00a0]+/g, ' ').trim();
}

// ── Names ─────────────────────────────────────────────────────────────────────

/** Split at a separator word ("and") only outside braces. */
function splitTopLevel(text: string, separator: RegExp): string[] {
  const out: string[] = [];
  let depth = 0;
  let start = 0;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (c === '{') depth++;
    else if (c === '}') depth--;
    else if (depth === 0) {
      const m = text.slice(i).match(separator);
      if (m && m.index === 0) {
        out.push(text.slice(start, i));
        i += m[0].length - 1;
        start = i + 1;
      }
    }
  }
  out.push(text.slice(start));
  return out.map((s) => s.trim()).filter(Boolean);
}

export function parseNames(value: string): CslName[] {
  // "Fran\c cois": brace the accented letter first, so splitting at spaces keeps the word whole.
  value = value.replace(/\\([uvHckrdb])\s+([A-Za-z])/g, '\\$1{$2}');
  return splitTopLevel(value, /^\s+and\s+/i).map(parseName).filter((n): n is CslName => n !== null);
}

/** "{World Health Organization}": the first brace closes at the very end. */
function wholeBraced(t: string): boolean {
  if (!t.startsWith('{')) return false;
  let depth = 0;
  for (let i = 0; i < t.length; i++) {
    if (t[i] === '{') depth++;
    else if (t[i] === '}' && --depth === 0) return i === t.length - 1;
  }
  return false;
}

function parseName(raw: string): CslName | null {
  const t = raw.trim();
  if (!t || /^others$/i.test(t)) return null;
  // {World Health Organization}: one literal name.
  if (wholeBraced(t)) {
    const literal = latexToText(t);
    return /^others$/i.test(literal) ? null : { literal };
  }
  const parts = splitTopLevel(t, /^,/);
  if (parts.length >= 2) {
    // "von Last, First" or "von Last, Jr, First"
    const family = latexToText(parts[0]);
    const given = latexToText(parts.length === 3 ? parts[2] : parts[1]);
    const suffix = parts.length === 3 ? latexToText(parts[1]) : '';
    return { family, ...(given ? { given } : {}), ...(suffix ? { suffix } : {}) };
  }
  // "First von Last": the last word is the surname; lower-case words before it are particles.
  const words = splitTopLevel(t, /^\s+/);
  if (words.length === 1) return { family: latexToText(words[0]) };
  let i = words.length - 1;
  while (i > 1 && /^[a-z]/.test(latexToText(words[i - 1]))) i--;
  return { given: latexToText(words.slice(0, i).join(' ')), family: latexToText(words.slice(i).join(' ')) };
}

// ── Entry → CSL ───────────────────────────────────────────────────────────────

const TYPES: Record<string, string> = {
  article: 'article-journal',
  book: 'book',
  mvbook: 'book',
  booklet: 'book',
  collection: 'book',
  inbook: 'chapter',
  incollection: 'chapter',
  inproceedings: 'paper-conference',
  conference: 'paper-conference',
  phdthesis: 'thesis',
  mastersthesis: 'thesis',
  thesis: 'thesis',
  techreport: 'report',
  report: 'report',
  manual: 'report',
  unpublished: 'manuscript',
  online: 'webpage',
  electronic: 'webpage',
  www: 'webpage',
  misc: 'document',
};

function issued(fields: Record<string, string>): CslData['issued'] | undefined {
  const date = fields.date?.trim();
  if (date) {
    const m = date.match(/^(\d{4})(?:-(\d{1,2})(?:-(\d{1,2}))?)?/);
    if (m) return { 'date-parts': [[Number(m[1]), ...(m[2] ? [Number(m[2])] : []), ...(m[3] ? [Number(m[3])] : [])]] };
  }
  const year = fields.year?.match(/-?\d{1,4}/)?.[0];
  if (!year) return fields.year ? { literal: latexToText(fields.year) } : undefined;
  const monthRaw = fields.month?.trim().toLowerCase();
  const month = monthRaw ? Number(MONTHS[monthRaw.slice(0, 3)] ?? monthRaw) : NaN;
  return { 'date-parts': [[Number(year), ...(month >= 1 && month <= 12 ? [month] : [])]] };
}

/** Paperpile/Mendeley "a;b", Zotero/JabRef "desc:path:type;…", or plain paths. */
export function parseFileField(value: string): string[] {
  return value
    .split(/;(?![^{]*\})/)
    .map((part) => {
      const p = part.trim();
      const pieces = p.split(/(?<!\\):/);
      // desc:path:type (the drive letter "C:" also contains a colon, so join the middle back)
      const path = pieces.length >= 3 && /^[a-z/.-]*$/i.test(pieces.at(-1) ?? '') && !/\.pdf$/i.test(p) ? pieces.slice(1, -1).join(':') : p;
      return path.replace(/\\:/g, ':').replace(/^\{|\}$/g, '').trim();
    })
    .filter((p) => /\.pdf$/i.test(p));
}

export function toEntry(raw: RawEntry): BibEntry {
  const f = raw.fields;
  const text = (name: string) => (f[name] !== undefined ? latexToText(f[name]) : undefined);
  const type = TYPES[raw.type] ?? 'document';
  const container =
    type === 'chapter' || type === 'paper-conference' ? text('booktitle') ?? text('journal') : text('journal') ?? text('journaltitle') ?? text('booktitle');
  const publisher = text('publisher') ?? (type === 'thesis' ? text('school') : undefined) ?? text('institution') ?? text('organization') ?? text('school');
  const csl: CslData = {
    author: f.author ? parseNames(f.author) : undefined,
    editor: f.editor ? parseNames(f.editor) : undefined,
    issued: issued(f),
    'container-title': container,
    'collection-title': text('series'),
    publisher,
    'publisher-place': text('address') ?? text('location'),
    volume: text('volume'),
    issue: text('number') ?? text('issue'),
    page: text('pages')?.replace(/\s*[–—-]+\s*/g, '-'),
    edition: text('edition'),
    DOI: text('doi')?.replace(/^https?:\/\/(dx\.)?doi\.org\//i, ''),
    ISBN: text('isbn'),
    ISSN: text('issn'),
    // Paperpile puts links of web documents in howpublished = "\url{…}".
    URL: f.url?.trim() ?? f.howpublished?.match(/\\url\{([^}]+)\}/)?.[1].replace(/\\_/g, '_') ?? (/^https?:\/\//.test(f.howpublished?.trim() ?? '') ? f.howpublished!.trim() : undefined),
    language: text('language') ?? text('langid'),
    abstract: text('abstract'),
    note: text('note'),
    annote: text('annote') ?? text('annotation'),
    genre: type === 'thesis' ? (raw.type === 'mastersthesis' ? "Master's thesis" : raw.type === 'phdthesis' ? 'PhD thesis' : text('type')) : undefined,
  };
  for (const k of Object.keys(csl)) {
    const v = csl[k];
    if (v === undefined || v === '' || (Array.isArray(v) && v.length === 0)) delete csl[k];
  }
  const list = (v: string | undefined) => [...new Set(v ? latexToText(v).split(/[;,]/).map((s) => s.trim()).filter(Boolean) : [])];
  // The document's own keywords (from the authors or the journal) are kept as CSL "keyword", not as tags.
  const keywords = list(f.keywords);
  if (keywords.length) csl.keyword = keywords.join(', ');
  // Tags the user gave in their reference manager: Mendeley tags, JabRef groups.
  const tags = list([f['mendeley-tags'], f.groups].filter(Boolean).join(','));
  const files = [f.file, f.pdf, f.local_url].filter(Boolean).flatMap((v) => parseFileField(v!));
  return { key: raw.key, type, title: text('title') ?? '', csl, tags, files };
}

export function parseBibtex(text: string): BibParseResult {
  const problems: BibParseResult['problems'] = [];
  const entries = readRaw(text.replace(/^﻿/, ''), problems).map(toEntry);
  return { entries, problems };
}
