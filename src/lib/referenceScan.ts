// Reading the library for citations between items: which items to read and against what, and the
// loop that does it (docs/ui-spec.md §11, "Citations between items"). The matching itself is in
// references.ts; this file only plans and runs it, one item at a time, in the browser.

import type { Item, ItemReference, QipuData, ReferenceCheck, ReferenceDraft } from '@/data';
import { findCitations, targetOf, type CitationTarget } from './references';

export interface ScanJob {
  citing: Item;
  /** The items to look for in this one's text. */
  targets: CitationTarget[];
  /** Only some targets: the citations already found to the others are kept. */
  partial: boolean;
  /** No text to read (a scan, or no file): it is only marked as read. */
  noText: boolean;
}

export interface ScanPlanOptions {
  /** Read everything again. */
  all?: boolean;
  /** Only this item: read its text for everything, and every item already read for this one. */
  itemId?: string;
}

const inLibrary = (i: Item) => !i.deletedAt && i.kind !== 'note';

/**
 * What to read. By default only what is new: an item not read yet is read for every item; an item
 * already read is read again only for the items added after it was read; an item that had no text
 * is tried again when it has some.
 */
export function planScan(items: Item[], checks: ReferenceCheck[], options: ScanPlanOptions = {}): ScanJob[] {
  const pool = items.filter(inLibrary);
  const targets = pool.map(targetOf).filter((t): t is CitationTarget => t != null);
  const checkOf = new Map(checks.map((c) => [c.itemId, c]));
  const jobs: ScanJob[] = [];
  for (const citing of pool) {
    const check = checkOf.get(citing.id);
    const hasText = citing.hasTextLayer === true;
    const others = targets.filter((t) => t.id !== citing.id);
    let chosen: CitationTarget[] = [];
    let partial = false;
    if (options.itemId) {
      if (citing.id === options.itemId) chosen = others;
      else if (check?.state === 'done') {
        chosen = others.filter((t) => t.id === options.itemId);
        partial = true;
      }
    } else if (options.all || !check || (check.state === 'no_text' && hasText)) {
      chosen = others;
    } else if (check.state === 'done') {
      const added = new Set(pool.filter((i) => i.createdAt > check.checkedAt).map((i) => i.id));
      chosen = others.filter((t) => added.has(t.id));
      partial = true;
    }
    if (chosen.length === 0) continue;
    if (!hasText && !options.itemId && check?.state === 'no_text') continue;
    jobs.push({ citing, targets: chosen, partial, noText: !hasText });
  }
  return jobs;
}

export interface ScanProgress {
  done: number;
  total: number;
  failed: number;
}

/** A turn for the browser to draw its screen between two items. */
const breathe = () => new Promise<void>((resolve) => setTimeout(resolve, 0));

/**
 * Reads the jobs one by one and saves what each finds. A job that fails (no text could be loaded,
 * say) is counted and the rest go on. `references` is what is saved now, so a partial job keeps
 * the automatic citations it does not look for again.
 */
export async function runScan(
  data: Pick<QipuData, 'loadPageTexts' | 'saveReferences'>,
  jobs: ScanJob[],
  references: ItemReference[],
  onProgress?: (p: ScanProgress) => void,
  signal?: AbortSignal,
): Promise<ScanProgress> {
  const progress: ScanProgress = { done: 0, total: jobs.length, failed: 0 };
  onProgress?.({ ...progress });
  for (const job of jobs) {
    if (signal?.aborted) break;
    try {
      const pages = job.noText ? [] : await data.loadPageTexts(job.citing.id);
      const empty = pages.every((p) => !p.trim());
      if (empty) {
        // Nothing to read: an item not read before is marked; one read before keeps what it has.
        if (!job.partial) await data.saveReferences(job.citing.id, [], 'no_text');
      } else {
        const found = findCitations(pages, job.targets, job.citing.id).map<ReferenceDraft>((c) => ({
          citedItemId: c.targetId, page: c.page, confidence: c.confidence, via: c.via, doi: null, isbn: null, snippet: c.snippet,
        }));
        const searched = new Set(job.targets.map((t) => t.id));
        const kept = job.partial
          ? references
              .filter((r) => r.citingItemId === job.citing.id && r.status === 'auto' && r.citedItemId != null && !searched.has(r.citedItemId))
              .map<ReferenceDraft>((r) => ({ citedItemId: r.citedItemId, page: r.page, confidence: r.confidence, via: r.via, doi: r.doi, isbn: r.isbn, snippet: r.snippet }))
          : [];
        await data.saveReferences(job.citing.id, [...kept, ...found], 'done');
      }
    } catch {
      progress.failed++;
    }
    progress.done++;
    onProgress?.({ ...progress });
    await breathe();
  }
  return progress;
}

/** Items counted as not read yet: what a default pass would read. */
export function unreadCount(items: Item[], checks: ReferenceCheck[]): number {
  return planScan(items, checks).length;
}
