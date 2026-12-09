// Carrying out an import after the review screen: one item per row, its tags, its PDF
// (uploaded from the computer, or copied inside Drive without downloading), several rows at a time.
// The PDFs' text is read afterwards, in the background (see ToRead).
// Safe to run again: references already imported are recognised by their export key.

import type { QipuData } from '@/data/repository';
import type { CslData, Item, Project } from '@/data/types';
import { foldText } from '@/lib/format';
import { toTagPath } from '@/lib/tags';
import { storedFileName } from '@/lib/fileName';
import type { PdfExtraction } from '@/lib/pdf/extract';
import type { HighlightColorChoice } from '@/lib/pdfColors';
import type { BibEntry } from './bibtex';
import { STARRED_TAG } from './paperpile';
import { TAG_COLORS } from '@/lib/tokens';

/** Yellow ("mustard" among the tag colors). */
const STARRED_COLOR = TAG_COLORS.find((c) => c.key === 'mustard')!.hex;

export type ImportSource = { kind: 'local'; file: File; name: string } | { kind: 'drive'; id: string; name: string };

export interface PlanRow {
  entry: BibEntry | null;
  source: ImportSource | null;
  /** The PDF's text, when it was already read while matching. */
  extraction?: PdfExtraction;
  /** The reference is already in the library without a PDF: only add the PDF to that item. */
  attachTo?: Item;
  /** That item is in the Trash: bring it back (instead of importing it again). */
  restore?: boolean;
  /**
   * The reference is already in the library: give it what it lacks from the export — its comment
   * (only when it has none) and its full new list of tags (e.g. with "starred" added).
   */
  fill?: { annote?: string; tags?: string[] };
}

export interface ImportReport {
  created: Item[];
  /** Existing items that got their PDF. */
  attached: number;
  /** Items brought back from the Trash instead of imported again. */
  restored: number;
  /** References already in the library that got their comment or star from the export. */
  filled: number;
  failed: { title: string; error: string }[];
  /** Imported PDFs whose text is still to be read (done in the background afterwards). */
  toRead: ToRead[];
  stopped: boolean;
}

/** A PDF to read: the item, and the file itself when it came from this computer (no download). */
export interface ToRead {
  item: Item;
  file?: Blob;
  /** Already read while matching the import. */
  extraction?: PdfExtraction;
  /** Bring in the annotations already in the PDF, with these colors (spec §6). */
  highlights?: HighlightColorChoice;
  /** Only look for annotations (the PDF's text was read before), unless it was never read. */
  onlyHighlights?: boolean;
}

/** Paperpile labels may contain spaces; Qipu stores them as "_" and shows them as spaces. */
export function labelToTag(label: string): string | null {
  return toTagPath(label);
}

/**
 * Details from a Paperpile-style file name, for PDFs without a reference:
 * "Alberti and Mayer 1974 - Reciprocidad e intercambio.pdf".
 */
export function detailsFromFileName(name: string): { title: string; csl: CslData } {
  const base = name.replace(/\.pdf$/i, '').replace(/_/g, ' ').trim();
  const m = base.match(/^(.+?)\s+(\d{4})[a-z]?\s+-\s+(.+)$/);
  if (!m) return { title: base || name, csl: {} };
  const authors = m[1]
    .replace(/\s+et al\.?$/i, '')
    .split(/\s+(?:and|y|&)\s+|,\s*/)
    .map((s) => s.trim())
    .filter(Boolean)
    .map((family) => ({ family }));
  const title = m[3].trim();
  return { title: title.charAt(0).toUpperCase() + title.slice(1), csl: { author: authors, issued: { 'date-parts': [[Number(m[2])]] } } };
}

/**
 * Paperpile writes subfolders and names that contain "/" the same way. Guess: "A/B/C" is a
 * subfolder path when "A" or "A/B" is itself one of the export's folders (the export can leave
 * out an in-between folder that holds no references); otherwise "/" is part of the name.
 */
export function guessFolderNames(paths: string[]): Set<string> {
  const all = new Set(paths.map((p) => foldText(p)));
  const names = new Set<string>();
  for (const p of paths) {
    const parts = p.split('/');
    if (parts.length < 2) continue;
    const ancestorListed = parts.slice(1).some((_, i) => all.has(foldText(parts.slice(0, i + 1).join('/'))));
    if (!ancestorListed) names.add(p);
  }
  return names;
}

/**
 * Projects for folder paths ("🍎 sem grado/Unidad tecnologias" → "Unidad tecnologias" inside
 * "🍎 sem grado"), reusing projects with the same name at the same level.
 */
export function projectResolver(data: QipuData) {
  let known: Promise<void> | null = null;
  const key = (name: string, parentId: string | null) => `${parentId ?? ''}\u0000${foldText(name)}`;
  // One promise per project: references imported at the same time never create the same project twice.
  const byKey = new Map<string, Promise<Project>>();
  /** `asOneName`: the "/" is part of the folder's name ("Sem doc Palermo/Perelman"), not a level. */
  return async (path: string, asOneName = false): Promise<string | null> => {
    known ??= data.listProjects().then((list) => {
      for (const p of list) byKey.set(key(p.name, p.parentId), Promise.resolve(p));
    });
    await known;
    let parentId: string | null = null;
    const names = asOneName ? [path.trim()] : path.split('/').map((s) => s.trim()).filter(Boolean);
    for (const name of names) {
      const k = key(name, parentId);
      let p = byKey.get(k);
      if (!p) {
        const parent: string | null = parentId;
        p = data.createProject({ name, parentId: parent });
        byKey.set(k, p);
        p.catch(() => byKey.delete(k)); // a failed creation can be tried again
      }
      parentId = (await p).id;
    }
    return parentId;
  };
}

/** The "starred" tag is yellow, unless the person already gave it a color. */
async function colorStarredTag(data: QipuData, rows: PlanRow[]): Promise<void> {
  const starred = rows.some((r) => (!r.attachTo && r.entry?.tags.includes(STARRED_TAG)) || r.fill?.tags?.includes(STARRED_TAG));
  if (!starred) return;
  try {
    const tag = (await data.listTags()).find((t) => t.path.toLowerCase() === STARRED_TAG);
    if (!tag?.color) await data.setTagColorByPath(STARRED_TAG, STARRED_COLOR);
  } catch {
    // Only the color: the import goes on.
  }
}

/** How many references are imported at the same time (each waits mostly on Drive and the database). */
export const IMPORT_AT_ONCE = 4;

/**
 * Import the rows: references, tags, projects and PDFs (copied in Drive, or uploaded), several at a
 * time. The PDFs' text is not read here: `report.toRead` lists them, to be read in the background,
 * so the library can be used right away.
 */
export async function runImport(
  data: QipuData,
  rows: PlanRow[],
  options: {
    /** Folder paths whose "/" belongs to the name (not a subfolder). */
    folderNames?: ReadonlySet<string>;
    onProgress?: (done: number, total: number, current: string) => void;
    shouldStop?: () => boolean;
    atOnce?: number;
  } = {},
): Promise<ImportReport> {
  const report: ImportReport = { created: [], attached: 0, restored: 0, filled: 0, failed: [], toRead: [], stopped: false };
  await colorStarredTag(data, rows);
  const project = projectResolver(data);
  // Results in the rows' order, whatever order they finish in.
  const results: ({ created?: Item; attached?: boolean; restored?: boolean; filled?: boolean; toRead?: ToRead; failed?: { title: string; error: string } } | undefined)[] = [];
  let next = 0;
  let done = 0;

  const one = async (row: PlanRow): Promise<NonNullable<(typeof results)[number]>> => {
    const fromName = row.source && !row.entry ? detailsFromFileName(row.source.name) : null;
    const title = row.entry?.title || fromName?.title || row.source?.name || '—';
    try {
      let item =
        row.attachTo ??
        (await data.createItem({
          kind: 'bibliography',
          type: row.entry?.type ?? 'article-journal',
          title,
          csl: row.entry?.csl ?? fromName?.csl ?? {},
          metadata: row.entry ? { importKey: row.entry.key, importedFrom: row.entry.driveIds ? 'paperpile' : 'bibtex' } : { importedFrom: 'pdf', needsDetails: true },
          ...(row.entry?.addedAt ? { createdAt: row.entry.addedAt } : {}),
        }));
      const out: NonNullable<(typeof results)[number]> = {};

      const tags = (row.entry?.tags ?? []).map(labelToTag).filter((t): t is string => !!t);
      if (tags.length && !row.attachTo) await data.setItemTags(item.id, tags);

      // Folders of the reference manager become projects (the item goes into each of them).
      const projectIds = async () => {
        const ids: string[] = [];
        for (const f of row.entry?.folders ?? []) {
          const id = await project(f, options.folderNames?.has(f) ?? false);
          if (id && !ids.includes(id)) ids.push(id);
        }
        return ids;
      };
      if (row.entry?.folders?.length && !row.attachTo) {
        const ids = await projectIds();
        if (ids.length) await data.setItemProjects(item.id, ids);
      }

      if (row.source) {
        const name = storedFileName(item, 'pdf');
        // A copy made in Drive carries its label from the start (one request instead of two).
        const drive =
          row.source.kind === 'local'
            ? await data.storeFile(row.source.file, name.name)
            : await data.copyIntoStorage(row.source.id, name.name, { label: 'pdf', itemId: item.id });
        item = await data.updateItem(item.id, {
          drive,
          contentSource: 'drive_pdf',
          metadata: { ...item.metadata, fileNamePlain: name.plain, originalFileName: row.source.name },
        });
        if (row.source.kind === 'local') await data.labelStoredFile(drive.fileId, 'pdf', item.id).catch(() => undefined);
        out.toRead = { item, file: row.source.kind === 'local' ? row.source.file : undefined, extraction: row.extraction };
      }
      if (row.attachTo && row.fill) {
        if (row.fill.annote) item = await data.updateItem(item.id, { csl: { ...item.csl, annote: row.fill.annote } });
        if (row.fill.tags) await data.setItemTags(item.id, row.fill.tags);
        out.filled = true;
      }
      if (row.attachTo && row.restore) {
        await data.restoreItems([row.attachTo.id]);
        // Back from the trash with the export's tags and folders too (added to what it has, e.g.
        // after "Clear all data" removed every tag and project).
        for (const tag of tags) await data.addTagToItems([item.id], tag);
        for (const id of await projectIds()) await data.addItemsToProject([item.id], id);
        out.restored = true;
      }
      if (row.attachTo && row.source) out.attached = true;
      else if (!row.attachTo) out.created = item;
      return out;
    } catch (e) {
      return { failed: { title, error: e instanceof Error ? e.message : String(e) } };
    }
  };

  const worker = async () => {
    while (next < rows.length) {
      if (options.shouldStop?.()) {
        report.stopped = true;
        return;
      }
      const n = next++;
      const row = rows[n];
      options.onProgress?.(done, rows.length, row.entry?.title || row.source?.name || '—');
      results[n] = await one(row);
      done++;
      options.onProgress?.(done, rows.length, '');
    }
  };
  await Promise.all(Array.from({ length: Math.max(1, Math.min(options.atOnce ?? IMPORT_AT_ONCE, rows.length)) }, worker));

  for (const r of results) {
    if (!r) continue;
    if (r.created) report.created.push(r.created);
    if (r.attached) report.attached++;
    if (r.restored) report.restored++;
    if (r.filled) report.filled++;
    if (r.toRead) report.toRead.push(r.toRead);
    if (r.failed) report.failed.push(r.failed);
  }
  options.onProgress?.(done, rows.length, '');
  return report;
}
