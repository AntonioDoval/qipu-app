// A note as a document to export to Word or Google Docs (spec §8, Citations in notes):
//   [@mauss1925, p. 81]   → the citation in the chosen style, or a footnote in note styles
//   [[Another note]]      → the note's title in italics (or the shown text of [[Title|text]])
//   #tag                  → the plain word ("#Tesis_grado" → "Tesis grado")
//   a citation of a key that matches nothing stays as written, so nothing is lost
// and, at the end, the reference list of the works cited. The rest of the Markdown (headings, bold,
// italics, lists, quotes, tables, code) keeps its meaning. Two steps, because formatting the
// citations needs the style engine: `prepareNote` finds the citations, `noteDocument` builds the
// document once they are formatted. Pure functions; the Word file itself is made in noteDocx.ts.

import type { CitationCluster, DocumentCitation } from '../citations';
import { markdownBlocks, type Block, type Inline } from '../markdownBlocks';
import { parseCitations } from '../pandocCite';

export type DocInline =
  | { t: 'text'; v: string }
  | { t: 'br' }
  | { t: 'code'; v: string }
  | { t: 'em' | 'strong' | 'del'; c: DocInline[] }
  | { t: 'link'; href: string; c: DocInline[] }
  /** A picture: its destination as written in the note ("../Feria_2026.jpg") and description. */
  | { t: 'image'; src: string; alt: string }
  /** A footnote, at this place in the text. */
  | { t: 'note'; c: DocInline[] };

export type DocBlock =
  | { t: 'p'; c: DocInline[] }
  | { t: 'h'; level: number; c: DocInline[] }
  | { t: 'quote'; c: DocBlock[] }
  | { t: 'list'; ordered: boolean; start: number; items: DocBlock[][] }
  | { t: 'code'; v: string }
  | { t: 'hr' }
  | { t: 'table'; head: DocInline[][]; rows: DocInline[][][] };

export interface NoteDocument {
  title: string;
  blocks: DocBlock[];
  /** The works cited, sorted and formatted by the style; null when nothing is cited (or the style has no list). */
  references: { heading: string; entries: DocInline[][]; hangingIndent: boolean } | null;
}

/** What stands in each placeholder of the prepared text. */
type Piece = { kind: 'cite'; n: number; raw: string } | { kind: 'raw'; text: string } | { kind: 'link'; shown: string };

export interface PreparedNote {
  /** The Markdown with each citation and [[link]] replaced by a placeholder. */
  source: string;
  pieces: Piece[];
  /** The citations whose works are all known, in order, for the style engine. */
  clusters: CitationCluster[];
  /** The ids of the works cited, in order of first citation. */
  citedIds: string[];
}

// Placeholders: private-use characters the Markdown parser reads as plain text.
const OPEN = '';
const CLOSE = '';
const PLACEHOLDER = /(\d+)/g;

// [[Title]] or [[Title|shown text]], as in notes.ts.
const LINK_IN_TEXT = /\[\[([^[\]\n|]+?)(?:\|([^[\]\n]*))?\]\]/g;
const blankCode = (md: string) => md.replace(/```[\s\S]*?```/g, (m) => m.replace(/[^\n]/g, ' ')).replace(/`[^`\n]*`/g, (m) => ' '.repeat(m.length));

/** Find the citations and links. `idOf` gives the id of the reference or source with a citekey (null: none). */
export function prepareNote(markdown: string, idOf: (key: string) => string | null): PreparedNote {
  const md = markdown.replace(/\r\n?/g, '\n');
  const spans: { from: number; to: number; piece: Piece }[] = [];
  const clusters: CitationCluster[] = [];
  const cited: string[] = [];
  for (const c of parseCitations(md)) {
    const raw = md.slice(c.from, c.to);
    const ids = c.items.map((i) => idOf(i.key));
    if (ids.some((id) => !id)) {
      spans.push({ from: c.from, to: c.to, piece: { kind: 'raw', text: raw } });
      continue;
    }
    spans.push({ from: c.from, to: c.to, piece: { kind: 'cite', n: clusters.length, raw } });
    clusters.push({
      mode: c.mode,
      parts: c.items.map((i, k) => ({ id: ids[k]!, locator: i.suffix || null, prefix: i.prefix || undefined, suppressAuthor: i.suppressAuthor || undefined })),
    });
    for (const id of ids) if (!cited.includes(id!)) cited.push(id!);
  }
  for (const m of blankCode(md).matchAll(LINK_IN_TEXT)) {
    const shown = (m[2]?.trim() || m[1]).trim();
    spans.push({ from: m.index, to: m.index + m[0].length, piece: { kind: 'link', shown } });
  }
  spans.sort((a, b) => a.from - b.from);
  const pieces: Piece[] = [];
  let source = '';
  let at = 0;
  for (const s of spans) {
    if (s.from < at) continue; // never overlap (citations skip [[links]] already)
    source += md.slice(at, s.from) + OPEN + pieces.length + CLOSE;
    pieces.push(s.piece);
    at = s.to;
  }
  source += md.slice(at);
  return { source, pieces, clusters, citedIds: cited };
}

const ENTITIES: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ' };
const decode = (s: string) =>
  s.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (whole, code: string) => {
    if (code[0] !== '#') return ENTITIES[code.toLowerCase()] ?? whole;
    const n = code[1] === 'x' || code[1] === 'X' ? parseInt(code.slice(2), 16) : Number(code.slice(1));
    return Number.isFinite(n) ? String.fromCodePoint(n) : whole;
  });

/** citeproc's HTML (<i>, <b>, <br>, spans) as runs: italics and bold kept, other tags dropped. */
export function htmlInlines(html: string): DocInline[] {
  const root: DocInline[] = [];
  const stack: { tag: string; c: DocInline[] }[] = [{ tag: '', c: root }];
  const top = () => stack[stack.length - 1].c;
  for (const part of html.split(/(<[^>]+>)/)) {
    if (!part) continue;
    const tag = /^<(\/?)([a-z]+)[^>]*?(\/?)>$/i.exec(part);
    if (!tag) {
      const v = decode(part).replace(/\s+/g, ' ');
      if (v) top().push({ t: 'text', v });
      continue;
    }
    const [, closing, nameRaw] = tag;
    const name = nameRaw.toLowerCase();
    if (name === 'br') top().push({ t: 'br' });
    else if (['i', 'em', 'b', 'strong'].includes(name)) {
      if (!closing) {
        const run: DocInline = { t: name === 'i' || name === 'em' ? 'em' : 'strong', c: [] };
        top().push(run);
        stack.push({ tag: name, c: run.c });
      } else if (stack.length > 1 && stack[stack.length - 1].tag === name) stack.pop();
    }
  }
  return root;
}

// "#tag" at the start or after a space or bracket, as in notes.ts; "# Heading" is not a tag.
const TAG_IN_TEXT = /(^|[\s(\[])#([^\s#()[\]{},;:!?"'«»“”]+)/g;
/** A #tag as a plain word: "#Tesis_grado" → "Tesis grado". */
const untag = (text: string) => text.replace(TAG_IN_TEXT, (_m, before: string, tag: string) => `${before}${tag.replace(/_/g, ' ')}`);

export interface DocumentLabels {
  /** The reference list's heading ("Referencias", "References"). */
  references: string;
}

/** The document: the note's blocks with citations, links and tags resolved, and the reference list. */
export function noteDocument(
  title: string,
  prepared: PreparedNote,
  cites: DocumentCitation[],
  bibliography: { entries: string[]; hangingIndent: boolean } | null,
  labels: DocumentLabels,
): NoteDocument {
  const piece = (n: number): DocInline[] => {
    const p = prepared.pieces[n];
    if (!p) return [];
    if (p.kind === 'raw') return [{ t: 'text', v: p.text }];
    if (p.kind === 'link') return [{ t: 'em', c: [{ t: 'text', v: p.shown }] }];
    const c = cites[p.n];
    if (!c || (!c.text && !c.note)) return [{ t: 'text', v: p.raw }];
    const out: DocInline[] = c.text ? htmlInlines(c.text.html) : [];
    if (c.note) out.push({ t: 'note', c: htmlInlines(c.note.html) });
    return out;
  };

  const text = (v: string): DocInline[] => {
    const out: DocInline[] = [];
    let at = 0;
    for (const m of v.matchAll(PLACEHOLDER)) {
      if (m.index > at) out.push({ t: 'text', v: untag(v.slice(at, m.index)) });
      const parts = piece(Number(m[1]));
      // A footnote mark goes right after the word, without the space before the citation.
      const last = out[out.length - 1];
      if (parts[0]?.t === 'note' && last?.t === 'text') last.v = last.v.replace(/\s+$/, '');
      out.push(...parts);
      at = m.index + m[0].length;
    }
    if (at < v.length) out.push({ t: 'text', v: untag(v.slice(at)) });
    return out.filter((x) => x.t !== 'text' || x.v);
  };

  /** Neighbouring plain runs as one. */
  const joined = (list: DocInline[]): DocInline[] =>
    list.reduce<DocInline[]>((acc, x) => {
      const last = acc[acc.length - 1];
      if (x.t === 'text' && last?.t === 'text') acc[acc.length - 1] = { t: 'text', v: last.v + x.v };
      else acc.push(x);
      return acc;
    }, []);

  const inlines = (list: Inline[]): DocInline[] =>
    joined(list.flatMap((x): DocInline[] => {
      switch (x.t) {
        case 'text':
          return text(x.v);
        case 'br':
          return [x];
        case 'code':
          // Code is shown as written (a placeholder in it is put back).
          return [{ t: 'code', v: x.v.replace(PLACEHOLDER, (_m, n: string) => rawOf(Number(n))) }];
        case 'em':
        case 'strong':
        case 'del':
          return [{ t: x.t, c: inlines(x.c) }];
        case 'img':
          return [{ t: 'image', src: x.src, alt: x.alt }];
        case 'link':
          // Links inside Qipu (old "qipu:" links to highlights) keep only their words.
          return /^https?:|^mailto:/i.test(x.href) ? [{ t: 'link', href: x.href, c: inlines(x.c) }] : inlines(x.c);
      }
    }));
  const rawOf = (n: number) => {
    const p = prepared.pieces[n];
    return !p ? '' : p.kind === 'raw' ? p.text : p.kind === 'cite' ? p.raw : `[[${p.shown}]]`;
  };

  const blocks = (list: Block[]): DocBlock[] =>
    list.map((b): DocBlock => {
      switch (b.t) {
        case 'p':
          return { t: 'p', c: inlines(b.c) };
        case 'h':
          return { t: 'h', level: b.level, c: inlines(b.c) };
        case 'quote':
          return { t: 'quote', c: blocks(b.c) };
        case 'list':
          return { t: 'list', ordered: b.ordered, start: b.start, items: b.items.map(blocks) };
        case 'code':
          return { t: 'code', v: b.v.replace(PLACEHOLDER, (_m, n: string) => rawOf(Number(n))) };
        case 'hr':
          return b;
        case 'table':
          return { t: 'table', head: b.head.map(inlines), rows: b.rows.map((r) => r.map(inlines)) };
      }
    });

  const entries = bibliography?.entries.map(htmlInlines).filter((e) => e.length) ?? [];
  return {
    title: title.trim(),
    blocks: blocks(markdownBlocks(prepared.source)),
    references: entries.length ? { heading: labels.references, entries, hangingIndent: !!bibliography?.hangingIndent } : null,
  };
}
