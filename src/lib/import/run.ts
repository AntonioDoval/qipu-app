// Carrying out an import after the review screen: one item per row, its tags, its PDF
// (uploaded from the computer, or copied inside Drive without downloading), then the PDF's text.
// Safe to run again: references already imported are recognised by their export key.

import type { QipuData } from '@/data/repository';
import type { CslData, Item, Project } from '@/data/types';
import { foldText } from '@/lib/format';
import { toTagPath } from '@/lib/tags';
import { storedFileName } from '@/lib/fileName';
import type { PdfExtraction } from '@/lib/pdf/extract';
import type { BibEntry } from './bibtex';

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
}

export interface ImportReport {
  created: Item[];
  /** Existing items that got their PDF. */
  attached: number;
  /** Items brought back from the Trash instead of imported again. */
  restored: number;
  failed: { title: string; error: string }[];
  /** Items whose PDF could not be read (they are imported; "Process" can be tried later). */
  unprocessed: number;
  stopped: boolean;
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
 * Paperpile writes subfolders and names that contain "/" the same way. Guess: "A/B" is a
 * subfolder when "A" is itself one of the export's folders; otherwise "/" is part of the name.
 */
export function guessFolderNames(paths: string[]): Set<string> {
  const all = new Set(paths.map((p) => foldText(p)));
  const names = new Set<string>();
  for (const p of paths) {
    if (!p.includes('/')) continue;
    const parent = p.slice(0, p.lastIndexOf('/'));
    if (!all.has(foldText(parent))) names.add(p);
  }
  return names;
}

/**
 * Projects for folder paths ("🍎 sem grado/Unidad tecnologias" → "Unidad tecnologias" inside
 * "🍎 sem grado"), reusing projects with the same name at the same level.
 */
export function projectResolver(data: QipuData) {
  let known: Project[] | null = null;
  const key = (name: string, parentId: string | null) => `${parentId ?? ''}\u0000${foldText(name)}`;
  const byKey = new Map<string, Project>();
  /** `asOneName`: the "/" is part of the folder's name ("Sem doc Palermo/Perelman"), not a level. */
  return async (path: string, asOneName = false): Promise<string | null> => {
    if (!known) {
      known = await data.listProjects();
      for (const p of known) byKey.set(key(p.name, p.parentId), p);
    }
    let parentId: string | null = null;
    const names = asOneName ? [path.trim()] : path.split('/').map((s) => s.trim()).filter(Boolean);
    for (const name of names) {
      let p = byKey.get(key(name, parentId));
      if (!p) {
        p = await data.createProject({ name, parentId });
        byKey.set(key(name, parentId), p);
      }
      parentId = p.id;
    }
    return parentId;
  };
}

export async function runImport(
  data: QipuData,
  rows: PlanRow[],
  options: {
    /** Read the PDF's text (left out in tests). */
    process?: (item: Item, source: ImportSource, extraction?: PdfExtraction) => Promise<Item>;
    /** Folder paths whose "/" belongs to the name (not a subfolder). */
    folderNames?: ReadonlySet<string>;
    onProgress?: (done: number, total: number, current: string) => void;
    shouldStop?: () => boolean;
  } = {},
): Promise<ImportReport> {
  const report: ImportReport = { created: [], attached: 0, restored: 0, failed: [], unprocessed: 0, stopped: false };
  const project = projectResolver(data);
  for (const [n, row] of rows.entries()) {
    if (options.shouldStop?.()) {
      report.stopped = true;
      break;
    }
    const fromName = row.source && !row.entry ? detailsFromFileName(row.source.name) : null;
    const title = row.entry?.title || fromName?.title || row.source?.name || '—';
    options.onProgress?.(n, rows.length, title);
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

      const tags = (row.entry?.tags ?? []).map(labelToTag).filter((t): t is string => !!t);
      if (tags.length && !row.attachTo) await data.setItemTags(item.id, tags);

      // Folders of the reference manager become projects (the item goes into each of them).
      if (row.entry?.folders?.length && !row.attachTo) {
        const ids: string[] = [];
        for (const f of row.entry.folders) {
          const id = await project(f, options.folderNames?.has(f) ?? false);
          if (id && !ids.includes(id)) ids.push(id);
        }
        if (ids.length) await data.setItemProjects(item.id, ids);
      }

      if (row.source) {
        const name = storedFileName(item, 'pdf');
        const drive =
          row.source.kind === 'local' ? await data.storeFile(row.source.file, name.name) : await data.copyIntoStorage(row.source.id, name.name);
        item = await data.updateItem(item.id, {
          drive,
          contentSource: 'drive_pdf',
          metadata: { ...item.metadata, fileNamePlain: name.plain, originalFileName: row.source.name },
        });
        await data.labelStoredFile(drive.fileId, 'pdf', item.id).catch(() => undefined);
        if (options.process) {
          try {
            item = await options.process(item, row.source, row.extraction);
          } catch {
            report.unprocessed++;
          }
        }
      }
      if (row.attachTo && row.restore) {
        await data.restoreItems([row.attachTo.id]);
        report.restored++;
      }
      if (row.attachTo && row.source) report.attached++;
      else if (!row.attachTo) report.created.push(item);
    } catch (e) {
      report.failed.push({ title, error: e instanceof Error ? e.message : String(e) });
    }
  }
  options.onProgress?.(report.created.length + report.attached + report.failed.length, rows.length, '');
  return report;
}
