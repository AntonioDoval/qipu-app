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
//
// A pasted text (next to the PDFs in the Qipu folder). Both kinds wait in Qipu/Papelera while the
// item is in Qipu's trash. A pasted text's details are not in its text, so the
// header carries them: qipu-id, title, type, authors and date (when set), created, updated, and
// tags and projects (when it has any), google-doc (the Doc's address) when it came from one, and
// comment (the person's general comment on it) when it has one.

import { itemComment, type CslName, type Item, type MarkdownCopy, type MarkdownCopyDraft } from '@/data/types';
import { isMatrix, matrixSettings, matrixYaml } from './matrix';
import { storedFileName } from './fileName';
import { docsUrl, googleDocLink } from './googleDocs';

/** A file name from the note title; characters that file systems refuse become "-". */
export function noteFileName(title: string, untitled: string): string {
  const clean = title
    .replace(/[\\/:*?"<>|\u0000-\u001f]/g, '-')
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/^\.+/, '')
    .slice(0, 180)
    .trim();
  return `${clean || untitled}.md`;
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

export function noteDraft(note: NoteForCopy & Pick<Item, 'title' | 'deletedAt'>, projects: string[], untitled: string, matrix?: MatrixCopyContext): MarkdownCopyDraft {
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

/** The copies to write: missing ones, and those whose text, name or place (trash or not) is out of date. */
export function backupPlan(drafts: MarkdownCopyDraft[], files: MarkdownCopy[]): { draft: MarkdownCopyDraft; existing: MarkdownCopy | null }[] {
  const byItem = new Map<string, MarkdownCopy>();
  // If an item somehow has two copies, keep using the first one found.
  for (const f of files) if (!byItem.has(f.itemId)) byItem.set(f.itemId, f);
  return drafts
    .map((draft) => ({ draft, existing: byItem.get(draft.itemId) ?? null }))
    .filter(({ draft, existing }) => !existing || existing.hash !== draft.hash || existing.name !== draft.name || existing.trashed !== draft.trashed);
}
