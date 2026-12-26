// A note, canvas or matrix changed on two devices, neither knowing of the other's change: the later
// one stays in the note and the other is a copy that says whose it is (`otherVersionOf`; browser/changes.ts).
// Here the person decides what to keep. What is not kept goes to Qipu's trash, never away.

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

/** A note and one of the copies that hold another version of it. */
export interface Versions {
  note: Item;
  copy: Item;
}

/** The versions still to decide on in which this note takes part, as the note or as the copy. */
export function versionsWith(item: Pick<Item, 'id'>, items: Item[]): Versions[] {
  return items.flatMap((copy) => {
    const of = copy.kind === 'note' && !copy.deletedAt ? copy.metadata.otherVersionOf : null;
    if (!of || (copy.id !== item.id && of !== item.id)) return [];
    const note = items.find((i) => i.id === of && i.kind === 'note' && !i.deletedAt);
    return note ? [{ note, copy }] : [];
  });
}

/** The device it was written on, when known. */
export const versionFrom = (copy: Item) => (typeof copy.metadata.otherVersionFrom === 'string' ? copy.metadata.otherVersionFrom : null);

/** 'this': as the note is now. 'other': the copy's. 'both': two notes. Or a text made of both. */
export type Choice = 'this' | 'other' | 'both' | { body: string };

/** What a person makes in each type of note (its text is made from it), and the text. */
const MADE_IN: Record<string, string> = { canvas: 'canvas', matrix: 'matrix' };

/**
 * Do what the person chose. Gives how to undo it: it fails with ConflictError if the note was changed
 * after choosing.
 */
export async function settleVersions(data: QipuData, { note, copy }: Versions, choice: Choice, items: Item[]): Promise<() => Promise<void>> {
  /** The words, the board or the table of `from`, in the note `id`. */
  const write = async (id: string, from: Pick<Item, 'body' | 'metadata' | 'type'>, title: string, revision: number): Promise<number> => {
    const made = MADE_IN[from.type ?? ''];
    if (made) {
      const { metadata } = (await data.getItem(id))!;
      revision = (await data.updateItem(id, { metadata: { ...metadata, [made]: from.metadata[made] } }, revision)).revision;
    }
    return (await data.saveNote(id, { title, body: from.body ?? '' }, revision)).revision;
  };
  // Decided: the copy is a note like any other, also if it comes back from the trash.
  const metadata = { ...copy.metadata };
  delete metadata.otherVersionOf;
  delete metadata.otherVersionFrom;
  const copyAt = (await data.updateItem(copy.id, { metadata }, copy.revision)).revision;
  let noteAt = note.revision;

  if (choice === 'other') {
    // They change places, so what the note said is what goes to the trash.
    noteAt = await write(note.id, copy, note.title, noteAt);
    await write(copy.id, note, freeTitle(note.title, noteTitles(items)), copyAt);
  } else if (typeof choice === 'object') noteAt = await write(note.id, { ...note, body: choice.body }, note.title, noteAt);
  if (choice !== 'both') await data.trashItems([copy.id]);

  return async () => {
    if (noteAt !== note.revision) await write(note.id, note, note.title, noteAt);
    if (choice !== 'both') await data.restoreItems([copy.id]);
    const now = (await data.getItem(copy.id))!;
    if (choice === 'other') await write(copy.id, copy, copy.title, now.revision);
    await data.updateItem(copy.id, { metadata: copy.metadata });
  };
}
