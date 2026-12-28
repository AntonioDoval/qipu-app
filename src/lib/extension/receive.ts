// Qipu's side of the browser extension: saving what it hands over, by the same way in as + Add (the
// data layer). No React here, so it is tested (receive.test.ts) on Qipu's own data layers.

import type { Item, Project, QipuData } from '@/data';
import { toTagPath } from '@/lib/tags';
import { findByKeys, hasPdf, itemKeys, workKeys } from './known';
import type { Capture, CaptureKeys, Outcome, Same } from './protocol';

/** The item that is this same work, or undefined (known.ts says when two are the same). */
export const findCaptured = (items: Item[], what: CaptureKeys): Item | undefined => findByKeys(items, itemKeys, workKeys(what));

/** In the library, or else in its trash. */
export function findSame(library: Item[], trash: Item[], what: CaptureKeys): Same | null {
  const here = findCaptured(library, what);
  const item = here ?? findCaptured(trash, what);
  return item ? sameAs(item, !here) : null;
}
export const sameAs = (item: Item, inTrash: boolean): Same => ({ itemId: item.id, title: item.title, inTrash, hasPdf: hasPdf(item) });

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
    if (capture.projectIds.length || capture.tags.length) await arrange(data, item.id, capture);
  } catch (e) {
    console.error('Qipu: the reference was saved, but not its project or tags.', e);
  }
  return { outcome: { state: 'saved', itemId: item.id, title: item.title }, item };
}

/** Its projects and tags, in place of the ones it has. */
export async function arrange(data: Data, itemId: string, { projectIds, tags }: Pick<Capture, 'projectIds' | 'tags'>): Promise<void> {
  const known = new Set((await data.listProjects()).map((p) => p.id));
  await data.setItemProjects(itemId, projectIds.filter((id) => known.has(id)));
  await data.setItemTags(itemId, [...new Set(tags.map(toTagPath).filter((t): t is string => t !== null))]);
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
