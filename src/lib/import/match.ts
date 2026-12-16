// Matching imported references to PDF files (spec §5), most reliable clue first:
//   1. the file path written in the reference (Paperpile/Zotero exports may include it)
//   2. the file name ("Alberti and Mayer 1974 - Reciprocidad e intercambio.pdf")
//   3. inside the PDF: its DOI, or the title and author on the first pages (needs reading the file)
// Plus duplicates: references already in the library (same DOI, or same title and year).

import type { CslData, Item } from '@/data/types';
import { foldText } from '@/lib/format';
import type { BibEntry } from './bibtex';

export interface ImportFile {
  id: string;
  name: string;
  /** Folder path when known ("All Papers/A/…"). */
  path?: string;
}

export type MatchLevel = 'sure' | 'unsure';
export type MatchReason = 'drive' | 'path' | 'name' | 'doi' | 'content';

export interface Match {
  fileId: string;
  level: MatchLevel;
  reason: MatchReason;
  score: number;
}

/** What was found inside a PDF (from processing it). */
export interface FileContent {
  dois: string[];
  frontText: string;
}

// ── Text helpers ──────────────────────────────────────────────────────────────

const STOP = new Set(['the', 'and', 'for', 'del', 'los', 'las', 'una', 'por', 'con', 'des', 'les', 'und', 'der', 'die', 'von', 'from', 'with']);

export function wordSet(text: string): Set<string> {
  return new Set(
    foldText(text)
      .replace(/[^a-z0-9]+/g, ' ')
      .split(' ')
      .filter((w) => w.length > 2 && !STOP.has(w)),
  );
}

/** Share of `a`'s words that are in `b` (0–1). */
function covered(a: Set<string>, b: Set<string>): number {
  if (a.size === 0) return 0;
  let n = 0;
  for (const w of a) if (b.has(w)) n++;
  return n / a.size;
}

const baseName = (p: string) => p.split(/[\\/]/).pop() ?? p;
const sameName = (a: string, b: string) => foldText(baseName(a)) === foldText(baseName(b));

function firstSurname(csl: CslData): string | null {
  const p = [...(csl.author ?? []), ...(csl.editor ?? [])][0];
  const name = p?.family ?? p?.literal;
  if (!name) return null;
  // The last word of compound surnames is enough to recognise it in a file name ("de la Cadena" → cadena).
  const words = [...wordSet(name)];
  return words.at(-1) ?? null;
}

function yearOf(csl: CslData): string | null {
  const y = csl.issued?.['date-parts']?.[0]?.[0];
  return y !== undefined && y !== null ? String(y) : null;
}

// ── 1 + 2: path and file name ─────────────────────────────────────────────────

interface Prepared {
  title: Set<string>;
  surname: string | null;
  year: string | null;
}

function prepare(e: BibEntry): Prepared {
  return { title: wordSet(e.title), surname: firstSurname(e.csl), year: yearOf(e.csl) };
}

/** How well a file name fits a reference, 0–1. */
export function nameScore(entry: Prepared, fileName: string): number {
  const name = fileName.replace(/\.pdf$/i, '');
  const all = wordSet(name);
  // Paperpile: "Author(s) Year - Title"; the title part may be cut short.
  const dash = name.indexOf(' - ');
  const titlePart = dash >= 0 ? wordSet(name.slice(dash + 3)) : all;
  const surname = entry.surname && all.has(entry.surname) ? 1 : 0;
  const year = entry.year && new RegExp(`(^|\\D)${entry.year}(\\D|$)`).test(name) ? 1 : 0;
  // Words of the file's title that are in the reference's title (titles in names are often shortened).
  const title = Math.min(covered(titlePart, entry.title), titlePart.size >= 2 ? 1 : 0.6);
  return 0.3 * surname + 0.2 * year + 0.5 * title;
}

const SURE = 0.85;
const UNSURE = 0.5;

/**
 * Pair references and files by path and file name. One file per reference and vice versa;
 * the best pairs are taken first. Returns entry index → match.
 */
export function matchByName(entries: BibEntry[], files: ImportFile[]): Map<number, Match> {
  const result = new Map<number, Match>();
  const usedFiles = new Set<string>();

  // 0. The Drive id of the reference's PDF (Paperpile JSON) is one of the picked files: certain.
  const byId = new Map(files.map((f) => [f.id, f]));
  entries.forEach((e, i) => {
    for (const id of e.driveIds ?? []) {
      const f = byId.get(id);
      if (f && !usedFiles.has(f.id)) {
        result.set(i, { fileId: f.id, level: 'sure', reason: 'drive', score: 1 });
        usedFiles.add(f.id);
        return;
      }
    }
  });

  // 1. Paths written in the reference.
  entries.forEach((e, i) => {
    if (result.has(i)) return;
    for (const p of e.files) {
      const f = files.find((x) => !usedFiles.has(x.id) && (sameName(p, x.name) || (x.path && foldText(x.path).endsWith(foldText(p)))));
      if (f) {
        result.set(i, { fileId: f.id, level: 'sure', reason: 'path', score: 1 });
        usedFiles.add(f.id);
        return;
      }
    }
  });

  // 2. File names: score every plausible pair, then take the best ones first.
  const prepared = entries.map(prepare);
  const pairs: { i: number; fileId: string; score: number }[] = [];
  const secondBest = new Map<number, number>();
  // The same from the file's side: two references that fit one file equally well make it unsure.
  const fileScores = new Map<string, number[]>();
  entries.forEach((_, i) => {
    if (result.has(i)) return;
    const scores: { fileId: string; score: number }[] = [];
    for (const f of files) {
      if (usedFiles.has(f.id)) continue;
      const score = nameScore(prepared[i], f.name);
      if (score >= UNSURE) {
        scores.push({ fileId: f.id, score });
        fileScores.set(f.id, [...(fileScores.get(f.id) ?? []), score].sort((x, y) => y - x).slice(0, 2));
      }
    }
    scores.sort((a, b) => b.score - a.score);
    secondBest.set(i, scores[1]?.score ?? 0);
    for (const s of scores.slice(0, 3)) pairs.push({ i, ...s });
  });
  pairs.sort((a, b) => b.score - a.score);
  for (const { i, fileId, score } of pairs) {
    if (result.has(i) || usedFiles.has(fileId)) continue;
    const otherEntry = fileScores.get(fileId)?.[1] ?? 0;
    const clear = score - Math.max(secondBest.get(i) ?? 0, otherEntry) >= 0.15;
    result.set(i, { fileId, level: score >= SURE && clear ? 'sure' : 'unsure', reason: 'name', score });
    usedFiles.add(fileId);
  }
  return result;
}

// ── 3: inside the PDF ─────────────────────────────────────────────────────────

/** Find the reference a PDF belongs to from what is written in it. */
export function matchByContent(
  entries: BibEntry[],
  candidates: number[],
  content: FileContent,
): { entry: number; level: MatchLevel; reason: MatchReason; score: number } | null {
  const dois = new Set(content.dois.map((d) => d.toLowerCase()));
  for (const i of candidates) {
    const doi = entries[i].csl.DOI?.toLowerCase();
    if (doi && dois.has(doi)) return { entry: i, level: 'sure', reason: 'doi', score: 1 };
  }
  const text = wordSet(content.frontText);
  let best: { entry: number; score: number } | null = null;
  for (const i of candidates) {
    const p = prepare(entries[i]);
    if (p.title.size < 2) continue;
    const title = covered(p.title, text);
    const surname = p.surname && text.has(p.surname) ? 1 : 0;
    const score = 0.75 * title + 0.25 * surname;
    if (!best || score > best.score) best = { entry: i, score };
  }
  if (!best || best.score < 0.6) return null;
  return { entry: best.entry, level: best.score >= 0.9 ? 'sure' : 'unsure', reason: 'content', score: best.score };
}

// ── Duplicates ────────────────────────────────────────────────────────────────

export interface Duplicate {
  /** The library item it repeats (null: it repeats an earlier reference of the same export). */
  itemId: string | null;
  why: 'imported' | 'doi' | 'title' | 'repeated';
  /** That item is in the Trash (it can be restored instead of imported again). */
  inTrash: boolean;
}

/**
 * Is this reference already in the library, or in its Trash? Pass the items in the Trash too:
 * importing again what was trashed would otherwise make a second item ("mayer2002b").
 * An item outside the Trash wins over one inside it.
 */
export function findDuplicates(entries: BibEntry[], library: Item[]): Map<number, Duplicate> {
  const byImportKey = new Map<string, string>();
  const byDoi = new Map<string, string>();
  const byTitleYear = new Map<string, string>();
  const trashed = new Set(library.filter((i) => i.deletedAt).map((i) => i.id));
  for (const item of [...library].sort((a, b) => Number(!!b.deletedAt) - Number(!!a.deletedAt))) {
    if (item.kind !== 'bibliography') continue;
    const key = item.metadata.importKey;
    if (typeof key === 'string') byImportKey.set(key, item.id);
    if (item.csl.DOI) byDoi.set(item.csl.DOI.toLowerCase(), item.id);
    byTitleYear.set(`${foldText(item.title)}|${item.year ?? ''}`, item.id);
  }
  const out = new Map<number, Duplicate>();
  const seen = new Set<string>();
  entries.forEach((e, i) => {
    const titleKey = `${foldText(e.title)}|${yearOf(e.csl) ?? ''}`;
    const doiKey = e.csl.DOI?.toLowerCase();
    const imported = byImportKey.get(e.key);
    const doi = doiKey && byDoi.get(doiKey);
    const same = e.title.trim() ? byTitleYear.get(titleKey) : undefined;
    const found = (itemId: string, why: Duplicate['why']) => out.set(i, { itemId, why, inTrash: trashed.has(itemId) });
    if (imported) found(imported, 'imported');
    else if (doi) found(doi, 'doi');
    else if (same) found(same, 'title');
    else if ((doiKey && seen.has(`doi:${doiKey}`)) || (e.title.trim() && seen.has(`t:${titleKey}`))) out.set(i, { itemId: null, why: 'repeated', inTrash: false });
    if (doiKey) seen.add(`doi:${doiKey}`);
    if (e.title.trim()) seen.add(`t:${titleKey}`);
  });
  return out;
}
