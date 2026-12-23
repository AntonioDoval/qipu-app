// Library backups (file over app): the whole library as open files, in Drive/Qipu/Backup/<date>/:
//   qipu.json     everything, to restore it in Qipu (or read it with any tool)
//   library.json  the references in CSL-JSON (Zotero, Paperpile, Pandoc…)
//   library.bib   the same in BibTeX
// Notes, matrices and pasted texts are also in Drive as Markdown, and PDFs stay where they are.
//
// Restoring adds back what is missing and leaves everything already in the library as it is.

import { citekeyBase, nextCitekey } from '@/data/derive';
import { renameCitekeys } from './pandocCite';
import type { BackupFile, BackupFolder, Item, LibrarySnapshot } from '@/data/types';
import { toBibtex } from './export/bibtex';
import { cslItem } from './export/csl';
import { foldText } from './format';

export const BACKUP_FORMAT = 'qipu-backup';
export const BACKUP_VERSION = 1;
/** Backups kept in Drive; older ones go to Drive's own trash (kept there 30 days). */
export const BACKUPS_KEPT = 14;
export const BACKUP_FILE = { qipu: 'qipu.json', csl: 'library.json', bibtex: 'library.bib' } as const;

export interface QipuBackup {
  format: typeof BACKUP_FORMAT;
  version: number;
  createdAt: string;
  library: LibrarySnapshot;
}

/** The references (bibliography and sources) in CSL-JSON; the id is the citekey when there is one. */
export function cslJson(items: Item[]): Record<string, unknown>[] {
  return items
    .filter((i) => i.kind !== 'note' && !i.deletedAt)
    .map((i) => cslItem(i, i.citekey ?? i.id));
}

/** The three files of a backup. */
export function backupFiles(library: LibrarySnapshot, createdAt: Date): BackupFile[] {
  const backup: QipuBackup = { format: BACKUP_FORMAT, version: BACKUP_VERSION, createdAt: createdAt.toISOString(), library };
  const live = library.items.filter((i) => !i.deletedAt);
  return [
    { name: BACKUP_FILE.qipu, content: JSON.stringify(backup, null, 1), type: 'application/json' },
    { name: BACKUP_FILE.csl, content: JSON.stringify(cslJson(live), null, 2), type: 'application/json' },
    { name: BACKUP_FILE.bibtex, content: toBibtex(live), type: 'application/x-bibtex' },
  ];
}

const pad = (n: number) => String(n).padStart(2, '0');

/** "2026-12-14 18.30" in local time (sorts by date); " (2)"… when that name is taken. */
export function backupFolderName(date: Date, taken: Iterable<string> = []): string {
  const base = `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())} ${pad(date.getHours())}.${pad(date.getMinutes())}`;
  const names = new Set(taken);
  let name = base;
  for (let n = 2; names.has(name); n++) name = `${base} (${n})`;
  return name;
}

const localDay = (d: Date) => `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`;

/**
 * Browser library: the backup to bring up to date after a change, which must be from today and made by
 * this same browser. Anything else gets a new backup, so a browser whose data was erased, or another
 * computer, never writes over a good one.
 */
export function backupToUpdate(existing: BackupFolder[], madeHere: string | null, now: Date = new Date()): BackupFolder | null {
  const mine = existing.find((b) => b.folderId === madeHere);
  return mine && !backupDue(mine, now) ? mine : null;
}

/** A backup is due once a day: when there is none from today (local time). */
export function backupDue(newest: BackupFolder | undefined, now: Date = new Date()): boolean {
  return !newest || localDay(new Date(newest.createdAt)) !== localDay(now);
}

/** The backups beyond the newest `keep`, to move to Drive's trash. */
export function backupsToTrash(backups: BackupFolder[], keep = BACKUPS_KEPT): BackupFolder[] {
  return [...backups].sort((a, b) => b.createdAt.localeCompare(a.createdAt)).slice(keep);
}

export type BackupReadError = 'notJson' | 'notQipu' | 'tooNew';

export class BackupFormatError extends Error {
  constructor(public readonly code: BackupReadError) {
    super(`Not a Qipu backup (${code})`);
    this.name = 'BackupFormatError';
  }
}

const LISTS = ['items', 'annotations', 'tags', 'itemTags', 'annotationTags', 'projects', 'itemProjects', 'links', 'noteAnnotations'] as const;

/** Read a qipu.json; throws BackupFormatError when it is not one Qipu can restore. */
export function parseBackup(text: string): QipuBackup {
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    throw new BackupFormatError('notJson');
  }
  const b = raw as Partial<QipuBackup> | null;
  if (!b || typeof b !== 'object' || b.format !== BACKUP_FORMAT || typeof b.library !== 'object' || !b.library) throw new BackupFormatError('notQipu');
  if (typeof b.version !== 'number' || b.version > BACKUP_VERSION) throw new BackupFormatError('tooNew');
  const lib = b.library as Partial<LibrarySnapshot>;
  for (const key of LISTS) if (lib[key] !== undefined && !Array.isArray(lib[key])) throw new BackupFormatError('notQipu');
  return {
    format: BACKUP_FORMAT,
    version: b.version,
    createdAt: typeof b.createdAt === 'string' ? b.createdAt : '',
    library: {
      ...emptySnapshot(),
      ...Object.fromEntries(LISTS.map((key) => [key, lib[key] ?? []])),
      sourceTypes: Array.isArray(lib.sourceTypes) ? lib.sourceTypes.filter((s): s is string => typeof s === 'string') : [],
      palette: Array.isArray(lib.palette) ? lib.palette : [],
    } as LibrarySnapshot,
  };
}

export function emptySnapshot(): LibrarySnapshot {
  return { items: [], annotations: [], tags: [], itemTags: [], annotationTags: [], projects: [], itemProjects: [], links: [], noteAnnotations: [], sourceTypes: [], palette: [] };
}

export interface RestoreCounts {
  bibliography: number;
  source: number;
  note: number;
  annotations: number;
  tags: number;
  projects: number;
  /** Things in the backup that are already in the library (left as they are). */
  alreadyThere: number;
  /** Restored items with a PDF: their text has to be read again (Process). */
  pdfs: number;
}

export interface RestorePlan {
  /** Only what is missing, ready to add (ids kept; references to things already there adjusted). */
  records: LibrarySnapshot;
  counts: RestoreCounts;
}

/**
 * What restoring `backup` into `current` adds. Nothing in `current` changes. An item or annotation
 * comes back with its own id, so links, tags and notes made from it find it again. Where the
 * library already has the same thing under another id (a tag with the same name, the same PDF
 * added again), the backup's links point to that one. A reference whose citekey is taken gets a
 * new one, and a note whose title is taken gets "(1)", as in the app.
 */
export function restorePlan(backup: LibrarySnapshot, current: LibrarySnapshot): RestorePlan {
  const records = emptySnapshot();
  let alreadyThere = 0;

  // Items.
  const itemIds = new Set(current.items.map((i) => i.id));
  const byDriveFile = new Map(current.items.filter((i) => i.drive?.fileId).map((i) => [i.drive!.fileId, i.id]));
  const citekeys = new Set(current.items.map((i) => i.citekey).filter((k): k is string => !!k));
  const currentKey = new Map(current.items.map((i) => [i.id, i.citekey]));
  // Keys that are different here than in the backup: restored notes that cite them follow.
  const keyMap = new Map<string, string>();
  const follow = (from: string | null, to: string | null | undefined) => {
    if (from && to && from !== to) keyMap.set(from, to);
  };
  const noteTitles = new Set(current.items.filter((i) => i.kind === 'note' && !i.deletedAt).map((i) => foldText(i.title)));
  const itemMap = new Map<string, string>();
  for (const b of backup.items) {
    if (itemIds.has(b.id)) {
      itemMap.set(b.id, b.id);
      follow(b.citekey, currentKey.get(b.id));
      alreadyThere++;
      continue;
    }
    const sameFile = b.drive?.fileId ? byDriveFile.get(b.drive.fileId) : undefined;
    if (sameFile) {
      itemMap.set(b.id, sameFile);
      follow(b.citekey, currentKey.get(sameFile));
      alreadyThere++;
      continue;
    }
    const item: Item = { ...b };
    if (item.citekey && citekeys.has(item.citekey)) item.citekey = nextCitekey(citekeyBase(item.csl, item.title, item.year), citekeys);
    if (item.citekey) citekeys.add(item.citekey);
    follow(b.citekey, item.citekey);
    if (item.kind === 'note' && !item.deletedAt) {
      let title = item.title;
      for (let n = 1; noteTitles.has(foldText(title)); n++) title = `${item.title} (${n})`;
      item.title = title;
      noteTitles.add(foldText(title));
    }
    // Its PDF's text is not in the backup: read it again with Process.
    if (item.contentSource === 'drive_pdf') {
      item.pageCount = null;
      item.hasTextLayer = null;
    }
    records.items.push(item);
    itemIds.add(item.id);
    itemMap.set(b.id, b.id);
  }
  // A note keeps the text it comments on only if that item is there.
  for (const item of records.items) {
    if (item.kind === 'note' && item.body && keyMap.size) item.body = renameCitekeys(item.body, keyMap);
    const anchor = item.anchorItemId ? itemMap.get(item.anchorItemId) : null;
    item.anchorItemId = anchor && anchor !== item.id ? anchor : null;
  }

  // Tags: by id, else by name (path).
  const tagIds = new Set(current.tags.map((t) => t.id));
  const tagByPath = new Map(current.tags.map((t) => [t.path.toLowerCase(), t.id]));
  const tagMap = new Map<string, string>();
  for (const b of backup.tags) {
    const same = tagIds.has(b.id) ? b.id : tagByPath.get(b.path.toLowerCase());
    if (same) {
      tagMap.set(b.id, same);
      alreadyThere++;
      continue;
    }
    records.tags.push({ ...b });
    tagIds.add(b.id);
    tagByPath.set(b.path.toLowerCase(), b.id);
    tagMap.set(b.id, b.id);
  }

  // Projects (parents before their subprojects).
  const projectIds = new Set(current.projects.map((p) => p.id));
  const missing = backup.projects.filter((p) => {
    if (!projectIds.has(p.id)) return true;
    alreadyThere++;
    return false;
  });
  for (const p of missing) projectIds.add(p.id);
  const depth = (id: string, seen = new Set<string>()): number => {
    const p = missing.find((m) => m.id === id);
    if (!p?.parentId || seen.has(id) || !missing.some((m) => m.id === p.parentId)) return 0;
    seen.add(id);
    return 1 + depth(p.parentId, seen);
  };
  for (const p of [...missing].sort((a, b) => depth(a.id) - depth(b.id))) {
    records.projects.push({ ...p, parentId: p.parentId && projectIds.has(p.parentId) ? p.parentId : null });
  }

  // Annotations: by id; one brought in from a PDF only once per item.
  const annotationIds = new Set(current.annotations.map((a) => a.id));
  const pdfRefs = new Set(current.annotations.filter((a) => a.pdfRef).map((a) => `${a.itemId}|${a.pdfRef}`));
  for (const b of backup.annotations) {
    if (annotationIds.has(b.id)) {
      alreadyThere++;
      continue;
    }
    const itemId = itemMap.get(b.itemId);
    if (!itemId) continue;
    if (b.pdfRef && pdfRefs.has(`${itemId}|${b.pdfRef}`)) {
      alreadyThere++;
      continue;
    }
    records.annotations.push({ ...b, itemId });
    annotationIds.add(b.id);
    if (b.pdfRef) pdfRefs.add(`${itemId}|${b.pdfRef}`);
  }

  // Links between them: only when both sides are there, and not already linked.
  const join = <T, K extends keyof T>(list: T[], have: T[], map: { [P in K]: (id: string) => string | undefined }): T[] => {
    const keys = Object.keys(map) as K[];
    const key = (x: T) => JSON.stringify(Object.entries(x as object).sort(([a], [b]) => a.localeCompare(b)));
    const seen = new Set(have.map(key));
    const out: T[] = [];
    for (const b of list) {
      const mapped = { ...b };
      let ok = true;
      for (const k of keys) {
        const to = map[k](String(b[k]));
        if (!to) ok = false;
        else (mapped as Record<K, unknown>)[k] = to;
      }
      if (!ok || seen.has(key(mapped))) continue;
      seen.add(key(mapped));
      out.push(mapped);
    }
    return out;
  };
  const item = (id: string) => itemMap.get(id);
  const tag = (id: string) => tagMap.get(id);
  const annotation = (id: string) => (annotationIds.has(id) ? id : undefined);
  const project = (id: string) => (projectIds.has(id) ? id : undefined);
  records.itemTags = join(backup.itemTags, current.itemTags, { itemId: item, tagId: tag });
  records.annotationTags = join(backup.annotationTags, current.annotationTags, { annotationId: annotation, tagId: tag });
  records.itemProjects = join(backup.itemProjects, current.itemProjects, { itemId: item, projectId: project });
  records.links = join(backup.links, current.links, { fromItemId: item, toItemId: item }).filter((l) => l.fromItemId !== l.toItemId);
  records.noteAnnotations = join(backup.noteAnnotations, current.noteAnnotations, { noteId: item, annotationId: annotation });
  records.sourceTypes = backup.sourceTypes.filter((s) => !current.sourceTypes.some((c) => foldText(c) === foldText(s)));

  const count = (kind: Item['kind']) => records.items.filter((i) => i.kind === kind).length;
  return {
    records,
    counts: {
      bibliography: count('bibliography'),
      source: count('source'),
      note: count('note'),
      annotations: records.annotations.length,
      tags: records.tags.length,
      projects: records.projects.length,
      alreadyThere,
      pdfs: records.items.filter((i) => i.contentSource === 'drive_pdf').length,
    },
  };
}

/** True when restoring would add nothing. */
export function nothingToRestore(plan: RestorePlan): boolean {
  const r = plan.records;
  return [r.items, r.annotations, r.tags, r.projects, r.itemTags, r.annotationTags, r.itemProjects, r.links, r.noteAnnotations, r.sourceTypes].every((l) => !l.length);
}
