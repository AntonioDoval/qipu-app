// Notes and pasted texts as files (file over app): what each Markdown copy in Drive should be, and
// which copies need writing. A copy is the item's text exactly, after a minimal header that
// Obsidian reads as properties.
//
// A note (in Qipu/Notas):
//   ---
//   qipu-id: 5c0e…           (to find the item again; makes two-way sync possible later)
//   created: 2026-12-08T14:58
//   updated: 2026-12-08T15:02
//   projects:                (only when the note is in a project)
//     - Thesis
//   ---
// Tags are not repeated (they are #tags in the text); the passages a note was made from are already
// in the text as citations with links. A matrix (§7C) also carries `qipu-type: matrix` and its row,
// column and cell settings, and its text is the table, made fresh each time (see `matrix.ts`).
// A canvas (§7D) is not Markdown: it is `<title>.canvas`, its board as JSON Canvas (see `canvas.ts`).
//
// A pasted text (next to the PDFs in the Qipu folder). Both kinds wait in Qipu/Papelera while the
// item is in Qipu's trash. A pasted text's details are not in its text, so the
// header carries them: qipu-id, title, type, authors and date (when set), created, updated, and
// tags and projects (when it has any), google-doc (the Doc's address) when it came from one, and
// comment (the person's general comment on it) when it has one.
//
// A reference or source that has highlights, a comment or is cited by a note gets @citekey.md in
// Qipu/Referencias (once made, it is kept up to date): its details as properties, the reference in
// the person's citation style, the comment, the highlights and comments with page, color and #tags,
// and the notes that cite it as [[links]]. Obsidian finds it as [[@mauss1925]].
//
// The library (every reference and source) is library.json in the Qipu folder: CSL-JSON, with the
// citekey as id, the file Pandoc, Zotero and Obsidian's citation plugins read.

import { itemComment, postText, type Annotation, type CslName, type Item, type MarkdownCopy, type MarkdownCopyDraft } from '@/data/types';
import { cslItem } from './export/csl';
import { canvasFile, canvasOf, isCanvas, refreshCards, type CanvasCopyContext } from './canvas';
import { isMatrix, matrixSettings, matrixYaml } from './matrix';
import { storedFileName } from './fileName';
import { docsUrl, googleDocLink } from './googleDocs';

/** A file name from the note title; characters that file systems refuse become "-". A canvas is a .canvas file. */
export function noteFileName(title: string, untitled: string, extension: 'md' | 'canvas' = 'md'): string {
  const clean = title
    .replace(/[\\/:*?"<>|\u0000-\u001f]/g, '-')
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/^\.+/, '')
    .slice(0, 180)
    .trim();
  return `${clean || untitled}.${extension}`;
}

/** "2026-12-08T14:58" in the person's own time zone (what Obsidian shows as a date and time). */
export function localStamp(iso: string): string {
  const d = new Date(iso);
  const two = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${two(d.getMonth() + 1)}-${two(d.getDate())}T${two(d.getHours())}:${two(d.getMinutes())}`;
}

/** A YAML value: plain when it is safe to write plainly, quoted otherwise. */
const yamlText = (s: string) => (/^[\p{L}\p{N}][\p{L}\p{N} _.()-]*$/u.test(s) && !/^(true|false|null|yes|no|on|off|~)$/i.test(s) ? s : JSON.stringify(s));

/**
 * A note's properties: the header of its file, and what the note editor shows under the title.
 * One definition for both, so they always match.
 */
export interface NoteProperties {
  'qipu-id': string;
  created: string;
  updated: string;
  /** Only present when the note is in a project. */
  projects?: string[];
}

export function noteProperties(note: Pick<Item, 'id' | 'createdAt' | 'updatedAt'>, projects: string[]): NoteProperties {
  return {
    'qipu-id': note.id,
    created: note.createdAt,
    updated: note.updatedAt,
    ...(projects.length ? { projects: [...projects].sort((a, b) => a.localeCompare(b)) } : {}),
  };
}

/** A header line, or a list; nothing when the value is missing or an empty list. */
const field = (key: string, value: string | string[] | null | undefined, raw = false): string[] =>
  value === null || value === undefined || value === '' || (Array.isArray(value) && !value.length)
    ? []
    : Array.isArray(value)
      ? [`${key}:`, ...value.map((v) => `  - ${yamlText(v)}`)]
      : [`${key}: ${raw ? value : yamlText(value)}`];

/** The header and the text, with Unix line ends and a final newline. */
function withHeader(lines: string[], text: string | null): string {
  const header = ['---', ...lines, '---', ''].join('\n');
  const body = (text ?? '').replace(/\r\n?/g, '\n');
  return body ? `${header}\n${body}${body.endsWith('\n') ? '' : '\n'}` : header;
}

type NoteForCopy = Pick<Item, 'id' | 'body' | 'createdAt' | 'updatedAt'> & Partial<Pick<Item, 'kind' | 'type' | 'metadata'>>;

/** What a matrix's copy needs besides the note: its table now (null: not computed, so the note's own text), and project names. */
export interface MatrixCopyContext {
  table: (note: Item) => string | null;
  projectName: (id: string) => string | null;
}

export function noteMarkdown(note: NoteForCopy, projects: string[], matrix?: MatrixCopyContext): string {
  const p = noteProperties(note, projects);
  const asMatrix = !!matrix && !!note.kind && !!note.type && isMatrix({ kind: note.kind, type: note.type });
  const settings = matrix && asMatrix ? matrixSettings({ metadata: note.metadata ?? {} }) : null;
  return withHeader(
    [
      ...field('qipu-id', p['qipu-id'], true),
      ...(settings && matrix ? matrixYaml(settings, settings.rows.projectId ? matrix.projectName(settings.rows.projectId) : null) : []),
      ...field('created', localStamp(p.created), true),
      ...field('updated', localStamp(p.updated), true),
      ...field('projects', p.projects),
    ],
    (settings && matrix ? matrix.table(note as Item) : null) ?? note.body,
  );
}

/** "Mayer, Enrique" (as in the item's details); institutions as written. */
const personName = (p: CslName) => (p.family ? [p.family, p.given].filter(Boolean).join(', ') : (p.literal ?? ''));

/** The item's date as set: "2026", "2026-03" or "2026-03-14". */
function itemDate(item: Pick<Item, 'csl'>): string | null {
  const parts = item.csl.issued?.['date-parts']?.[0];
  if (!parts?.length) return null;
  return parts.map((p, i) => (i === 0 ? String(p) : String(p).padStart(2, '0'))).join('-');
}

export type PastedText = Pick<Item, 'id' | 'kind' | 'title' | 'body' | 'csl' | 'year' | 'citekey' | 'createdAt' | 'updatedAt' | 'deletedAt'> &
  Partial<Pick<Item, 'metadata'>>;

export interface PastedTextContext {
  /** The type as the person sees it ("Entrevista", "Fieldnotes"…). */
  typeLabel: string;
  tags: string[];
  projects: string[];
}

export function pastedTextMarkdown(item: PastedText, ctx: PastedTextContext): string {
  const sorted = (list: string[]) => [...list].sort((a, b) => a.localeCompare(b));
  const people = [...(item.csl.author ?? []), ...(item.csl.editor ?? [])].map(personName).filter(Boolean);
  const googleDoc = googleDocLink({ metadata: item.metadata ?? {} });
  return withHeader(
    [
      ...field('qipu-id', item.id, true),
      ...field('title', item.title),
      ...field('type', ctx.typeLabel),
      ...field('authors', people),
      ...field('date', itemDate(item), true),
      ...field('created', localStamp(item.createdAt), true),
      ...field('updated', localStamp(item.updatedAt), true),
      ...field('tags', sorted(ctx.tags)),
      ...field('projects', sorted(ctx.projects)),
      ...field('google-doc', googleDoc ? docsUrl(googleDoc.fileId) : ''),
      ...field('comment', itemComment(item)),
    ],
    item.body,
  );
}

/** A short fingerprint of a text (cyrb53), to tell whether a copy is current without reading it. */
export function fingerprint(text: string): string {
  let h1 = 0xdeadbeef;
  let h2 = 0x41c6ce57;
  for (let i = 0; i < text.length; i++) {
    const c = text.charCodeAt(i);
    h1 = Math.imul(h1 ^ c, 2654435761);
    h2 = Math.imul(h2 ^ c, 1597334677);
  }
  h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
  h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
  return (4294967296 * (2097151 & h2) + (h1 >>> 0)).toString(36);
}

export function noteDraft(
  note: NoteForCopy & Pick<Item, 'title' | 'deletedAt'>,
  projects: string[],
  untitled: string,
  matrix?: MatrixCopyContext & { canvas?: CanvasCopyContext },
): MarkdownCopyDraft {
  // A canvas is its board as JSON Canvas (Obsidian opens it); Drive keeps its Qipu id, not the file.
  // Its item and highlight cards are brought up to date first (file names, highlights' text).
  if (note.kind && note.type && isCanvas({ kind: note.kind, type: note.type })) {
    const board = canvasOf({ metadata: note.metadata ?? {} });
    const content = canvasFile(matrix?.canvas ? refreshCards(board, matrix.canvas) : board);
    return { kind: 'note', itemId: note.id, name: noteFileName(note.title, untitled, 'canvas'), content, hash: fingerprint(content), trashed: !!note.deletedAt };
  }
  const content = noteMarkdown(note, projects, matrix);
  return { kind: 'note', itemId: note.id, name: noteFileName(note.title, untitled), content, hash: fingerprint(content), trashed: !!note.deletedAt };
}

/** A pasted text's copy: named like its PDF would be (Mayer_2002.md, Diario de campo_2026.md). */
export function pastedTextDraft(item: PastedText, ctx: PastedTextContext): MarkdownCopyDraft {
  const content = pastedTextMarkdown(item, ctx);
  const kind = item.kind === 'bibliography' ? 'bibliography' : 'source';
  const name = storedFileName({ kind, title: item.title, csl: item.csl, year: item.year, citekey: item.citekey }, 'md').name;
  return { kind: 'text', itemId: item.id, name, content, hash: fingerprint(content), trashed: !!item.deletedAt };
}

export type ReferenceForCopy = Pick<Item, 'id' | 'kind' | 'type' | 'title' | 'csl' | 'citekey' | 'deletedAt'> & { metadata?: Item['metadata'] };

/** One highlight or comment, as it goes in a reference's file. */
export interface ReferenceHighlight {
  annotation: Pick<Annotation, 'id' | 'kind' | 'page' | 'locator' | 'text' | 'quote' | 'createdAt'>;
  /** The color's name ("Key argument", or "Color 2" when it has none). */
  color: string;
  tags: string[];
}

export interface ReferenceCopyContext {
  /** The type as the person sees it ("Artículo de revista", "Entrevista"…). */
  typeLabel: string;
  tags: string[];
  projects: string[];
  /** The reference in the person's citation style, as Markdown; null when the style cannot make it. */
  reference: string | null;
  highlights: ReferenceHighlight[];
  /** The notes that cite it, by file name (without ".md"), so the [[links]] open them in Obsidian. */
  notes: string[];
  /** Section headings, in the person's language. */
  headings: { comment: string; highlights: string; notes: string; postText?: string };
}

/** "@mauss1925.md". */
export const referenceFileName = (citekey: string) => `@${citekey}.md`;

/** Reading order: by page, then by place in the text, then by when it was made. */
function readingOrder(a: ReferenceHighlight['annotation'], b: ReferenceHighlight['annotation']): number {
  const page = (x: typeof a) => x.page ?? 0;
  const at = (x: typeof a) => x.quote?.start ?? Number.MAX_SAFE_INTEGER;
  return page(a) - page(b) || at(a) - at(b) || a.createdAt.localeCompare(b.createdAt);
}

/** "#Tesis_grado/don": as tags are written in notes (no spaces, which Obsidian reads too). */
const hashTag = (path: string) => `#${path.trim().replace(/\s+/g, '_')}`;

export function referenceMarkdown(item: ReferenceForCopy, ctx: ReferenceCopyContext): string {
  const sorted = (list: string[]) => [...list].sort((a, b) => a.localeCompare(b));
  const people = [...(item.csl.author ?? []), ...(item.csl.editor ?? [])].map(personName).filter(Boolean);
  const text = (v: unknown) => (typeof v === 'string' ? v.trim() : '');
  const header = [
    ...field('qipu-id', item.id, true),
    ...field('citekey', item.citekey ?? ''),
    ...field('title', item.title),
    ...field('type', ctx.typeLabel),
    ...field('authors', people),
    ...field('date', itemDate(item), true),
    ...field('container', text(item.csl['container-title'])),
    ...field('doi', text(item.csl.DOI)),
    ...field('url', text(item.csl.URL)),
    ...field('tags', sorted(ctx.tags)),
    ...field('projects', sorted(ctx.projects)),
  ];
  const parts: string[] = [`# ${item.title.replace(/\s+/g, ' ').trim()}`];
  if (ctx.reference?.trim()) parts.push(ctx.reference.trim());
  // A post's own words (file over app: they are kept outside Qipu too), quoted as written.
  const words = postText(item);
  if (words && ctx.headings.postText) parts.push(`## ${ctx.headings.postText}`, words.replace(/\r\n?/g, '\n').split('\n').map((l) => (l ? `> ${l}` : '>')).join('\n'));
  const comment = itemComment(item);
  if (comment) parts.push(`## ${ctx.headings.comment}`, comment.replace(/\r\n?/g, '\n'));
  const marks = ctx.highlights.filter((h) => h.annotation.text?.trim()).sort((a, b) => readingOrder(a.annotation, b.annotation));
  if (marks.length) {
    parts.push(`## ${ctx.headings.highlights}`);
    for (const h of marks) {
      const words = h.annotation.text!.trim().replace(/\r\n?/g, '\n');
      const place = h.annotation.locator?.trim() || (h.annotation.page !== null ? `p. ${h.annotation.page}` : '');
      const about = [place, h.color, [...h.tags].sort((a, b) => a.localeCompare(b)).map(hashTag).join(' ')].filter(Boolean).join(' · ');
      // A highlight is a quotation; a comment is the person's own words.
      const body = h.annotation.kind === 'comment' ? words : words.split('\n').map((l) => (l ? `> ${l}` : '>')).join('\n');
      parts.push(about ? `${body}\n${h.annotation.kind === 'comment' ? '' : '\n'}— ${about}` : body);
    }
  }
  if (ctx.notes.length) parts.push(`## ${ctx.headings.notes}`, sorted(ctx.notes).map((n) => `- [[${n}]]`).join('\n'));
  return withHeader(header, parts.join('\n\n'));
}

export function referenceDraft(item: ReferenceForCopy & { citekey: string }, ctx: ReferenceCopyContext): MarkdownCopyDraft {
  const content = referenceMarkdown(item, ctx);
  return { kind: 'reference', itemId: item.id, name: referenceFileName(item.citekey), content, hash: fingerprint(content), trashed: !!item.deletedAt };
}

/** The library's item id and file name. */
export const LIBRARY_FILE = { itemId: 'library', name: 'library.json' } as const;

/** library.json: every reference and source not in the trash, as CSL-JSON (id = citekey), in a steady order. */
export function libraryDraft(items: Pick<Item, 'id' | 'kind' | 'type' | 'title' | 'csl' | 'citekey' | 'deletedAt'>[]): MarkdownCopyDraft {
  const list = items
    .filter((i) => i.kind !== 'note' && !i.deletedAt)
    .map((i) => cslItem(i, i.citekey ?? i.id))
    .sort((a, b) => String(a.id).localeCompare(String(b.id)));
  const content = `${JSON.stringify(list, null, 2)}\n`;
  return { kind: 'library', itemId: LIBRARY_FILE.itemId, name: LIBRARY_FILE.name, content, hash: fingerprint(content), trashed: false };
}

/** Copies are told apart by kind and item: a pasted text has its own copy and, once annotated, a reference file. */
export const copyKey = (c: Pick<MarkdownCopy, 'kind' | 'itemId'>) => `${c.kind}:${c.itemId}`;

/**
 * The copies to write: missing ones, and those whose text, name or place (trash or not) is out of date.
 * `settled` (browser library): the text this device last saw as current, by copy. One that hasn't
 * changed here since then, but is different in Drive, was written by another of the person's devices,
 * maybe in another language: it stays, or the two would write over each other forever.
 */
export function backupPlan(drafts: MarkdownCopyDraft[], files: MarkdownCopy[], settled?: ReadonlyMap<string, string>): { draft: MarkdownCopyDraft; existing: MarkdownCopy | null }[] {
  const byItem = new Map<string, MarkdownCopy>();
  // If an item somehow has two copies of a kind, keep using the first one found.
  for (const f of files) if (!byItem.has(copyKey(f))) byItem.set(copyKey(f), f);
  return drafts
    .map((draft) => ({ draft, existing: byItem.get(copyKey(draft)) ?? null }))
    .filter(({ draft, existing }) => !existing || (existing.hash !== draft.hash && settled?.get(copyKey(draft)) !== draft.hash) || existing.name !== draft.name || existing.trashed !== draft.trashed);
}
