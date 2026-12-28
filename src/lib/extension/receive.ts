// Qipu's side of the browser extension: saving what it hands over, by the same way in as + Add (the
// data layer). No React here, so it is tested (receive.test.ts) on Qipu's own data layers.

import type { Item, Project, QipuData } from '@/data';
import { deriveFromCsl } from '@/data/derive';
import { foldText } from '@/lib/format';
import { sameLink } from '@/lib/links';
import { cleanDoi, isbn13 } from '@/lib/lookup/identify';
import { toTagPath } from '@/lib/tags';
import type { Capture, CaptureKeys, Outcome, Same } from './protocol';

const doiOf = (doi: string | undefined) => (doi ? (cleanDoi(doi) ?? doi).toLowerCase() : '');
const isbnsOf = (isbn: string | undefined) => (isbn ?? '').split(/[,;]|\s{2,}/).filter((x) => x.trim()).map(isbn13);

/**
 * The item that is this same work, or undefined: the same DOI; the same ISBN, between whole books (a
 * chapter carries its book's); the same page; or the same title and year, unless both have a DOI.
 * Web pages and posts saved as sources count by their link.
 */
export function findCaptured(items: Item[], what: CaptureKeys): Item | undefined {
  const doi = doiOf(what.csl.DOI);
  const isbns = what.type === 'book' ? isbnsOf(what.csl.ISBN) : [];
  const title = foldText(what.title);
  const year = deriveFromCsl(what.csl).year;
  const works = items.filter((i) => i.kind === 'bibliography');
  return (
    works.find((i) => doi && doiOf(i.csl.DOI) === doi) ??
    works.find((i) => i.type === 'book' && isbnsOf(i.csl.ISBN).some((x) => isbns.includes(x))) ??
    items.find((i) => i.kind !== 'note' && !(doi && i.csl.DOI) && sameLink(i.csl.URL, what.csl.URL)) ??
    works.find((i) => title && !(doi && i.csl.DOI) && foldText(i.title) === title && i.year === year)
  );
}

/** In the library, or else in its trash. */
export function findSame(library: Item[], trash: Item[], what: CaptureKeys): Same | null {
  const here = findCaptured(library, what);
  const item = here ?? findCaptured(trash, what);
  return item ? { itemId: item.id, title: item.title, inTrash: !here } : null;
}

/** The captures already saved, by number (kept in this browser, so a repeated one is not saved again). */
export interface Saved {
  get: (captureId: string) => string | undefined;
  set: (captureId: string, itemId: string) => void;
  has: (itemId: string) => boolean;
}

type Data = Pick<QipuData, 'listItems' | 'getItem' | 'createItem' | 'setItemProjects' | 'setItemTags' | 'listProjects'>;

/** Saves one capture. Throws only when nothing was saved. */
export async function receive(data: Data, saved: Saved, capture: Capture): Promise<{ outcome: Outcome; item?: Item }> {
  const before = saved.get(capture.id);
  const existing = before ? await data.getItem(before) : null;
  if (existing) return { outcome: { state: 'saved', itemId: existing.id, title: existing.title } };

  if (!capture.anyway) {
    const [library, trash] = await Promise.all([data.listItems(), data.listItems({ trash: true })]);
    const same = findSame(library, trash, capture);
    if (same) return { outcome: { state: 'already', ...same } };
  }

  const item = await data.createItem({ kind: 'bibliography', type: capture.type, title: capture.title, csl: capture.csl });
  saved.set(capture.id, item.id);
  // The reference is safe: a project or a tag that fails doesn't make it look unsaved.
  try {
    if (capture.projectIds.length) {
      const known = new Set((await data.listProjects()).map((p) => p.id));
      const ids = capture.projectIds.filter((id) => known.has(id));
      if (ids.length) await data.setItemProjects(item.id, ids);
    }
    const tags = [...new Set(capture.tags.map(toTagPath).filter((t): t is string => t !== null))];
    if (tags.length) await data.setItemTags(item.id, tags);
  } catch (e) {
    console.error('Qipu: the reference was saved, but not its project or tags.', e);
  }
  return { outcome: { state: 'saved', itemId: item.id, title: item.title }, item };
}

/** The projects to choose from, each with its parents ("Thesis / Chapter 2"), in alphabetical order. */
export function projectNames(projects: Project[]): { id: string; name: string }[] {
  const byId = new Map(projects.map((p) => [p.id, p]));
  const path = (p: Project): string => {
    const names = [p.name];
    const seen = new Set([p.id]);
    for (let up = p.parentId ? byId.get(p.parentId) : undefined; up && !seen.has(up.id); up = up.parentId ? byId.get(up.parentId) : undefined) {
      seen.add(up.id);
      names.unshift(up.name);
    }
    return names.join(' / ');
  };
  return projects
    .filter((p) => !p.archived)
    .map((p) => ({ id: p.id, name: path(p) }))
    .sort((a, b) => a.name.localeCompare(b.name));
}
