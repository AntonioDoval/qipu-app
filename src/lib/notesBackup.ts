// Notes as files (file over app): what each note's Markdown copy in Drive should be, and which
// copies need writing. A copy is the note's text exactly, after a minimal header that Obsidian
// reads as properties:
//
//   ---
//   qipu-id: 5c0e…           (to find the note again; makes two-way sync possible later)
//   created: 2026-12-08T14:58
//   updated: 2026-12-08T15:02
//   projects:                (only when the note is in a project)
//     - Thesis
//   ---
//
// Tags are not repeated (they are #tags in the text); the passages a note was made from are already
// in the text as citations with links.

import type { Item, NoteFile, NoteFileDraft } from '@/data/types';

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

export function noteMarkdown(note: Pick<Item, 'id' | 'body' | 'createdAt' | 'updatedAt'>, projects: string[]): string {
  const p = noteProperties(note, projects);
  const header = [
    '---',
    `qipu-id: ${p['qipu-id']}`,
    `created: ${localStamp(p.created)}`,
    `updated: ${localStamp(p.updated)}`,
    ...(p.projects ? ['projects:', ...p.projects.map((name) => `  - ${yamlText(name)}`)] : []),
    '---',
    '',
  ].join('\n');
  const body = (note.body ?? '').replace(/\r\n?/g, '\n');
  return body ? `${header}\n${body}${body.endsWith('\n') ? '' : '\n'}` : header;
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
  note: Pick<Item, 'id' | 'title' | 'body' | 'createdAt' | 'updatedAt' | 'deletedAt'>,
  projects: string[],
  untitled: string,
): NoteFileDraft {
  const content = noteMarkdown(note, projects);
  return { noteId: note.id, name: noteFileName(note.title, untitled), content, hash: fingerprint(content), trashed: !!note.deletedAt };
}

/** The copies to write: missing ones, and those whose text, name or place (trash or not) is out of date. */
export function backupPlan(drafts: NoteFileDraft[], files: NoteFile[]): { draft: NoteFileDraft; existing: NoteFile | null }[] {
  const byNote = new Map<string, NoteFile>();
  // If a note somehow has two copies, keep using the first one found.
  for (const f of files) if (!byNote.has(f.noteId)) byNote.set(f.noteId, f);
  return drafts
    .map((draft) => ({ draft, existing: byNote.get(draft.noteId) ?? null }))
    .filter(({ draft, existing }) => !existing || existing.hash !== draft.hash || existing.name !== draft.name || existing.trashed !== draft.trashed);
}
