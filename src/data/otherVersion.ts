import { freeTitle, noteTitles } from '@/lib/noteFrom';
import type { QipuData } from './repository';
import type { Item } from './types';

/** Keep this version of a canvas or matrix as a copy, "Title (1)", before another takes its place. */
export function keepOtherVersion(data: QipuData, note: Item, items: Item[]): Promise<Item> {
  return data.createItem({
    kind: 'note',
    type: note.type,
    title: freeTitle(note.title, noteTitles(items)),
    body: note.body ?? '',
    metadata: { ...note.metadata, otherVersionOf: note.id },
  });
}
