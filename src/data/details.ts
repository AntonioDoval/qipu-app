// Saving an item's details (upload dialog and "Edit details"): title, kind, type, CSL fields and
// source fields; then the citekey and the Drive file names follow the new details.
// Built only from QipuData methods, so it works the same with every backend.

import { storedFileName } from '@/lib/fileName';
import { storedExtension } from '@/lib/images';
import { citekeyBase, deriveFromCsl } from './derive';
import type { QipuData } from './repository';
import type { CslData, DriveFile, Item } from './types';

export interface ItemDetailsInput {
  kind: 'bibliography' | 'source';
  type: string;
  title: string;
  csl: CslData;
  /** Merged into the item's metadata; a key set to undefined is removed. */
  metadata: Record<string, unknown>;
}

export interface SavedDetails {
  item: Item;
  /** Drive refused to rename the file(s); the details were saved anyway. */
  renameFailed: boolean;
}

/** Keep the current citekey while it still fits the details ("mayer2002b" fits base "mayer2002"). */
export function citekeyFits(citekey: string | null, base: string): boolean {
  return !!citekey && (citekey === base || new RegExp(`^${base}[b-z][a-z]?$`).test(citekey));
}

export async function saveItemDetails(data: QipuData, item: Item, input: ItemDetailsInput): Promise<SavedDetails> {
  const title = input.title.trim() || item.title;
  let current = item;
  // Renaming goes through renameItem so notes that link to this item are updated too.
  if (title !== item.title) current = await data.renameItem(item.id, title);

  const { year } = deriveFromCsl(input.csl);
  // References and sources both have a citekey (notes cite them as [@key]).
  const base = citekeyBase(input.csl, title, year);
  const citekey = citekeyFits(current.citekey, base) ? current.citekey : await data.freeCitekey(base);

  const metadata: Record<string, unknown> = { ...current.metadata };
  for (const [k, v] of Object.entries(input.metadata)) {
    if (v === undefined || v === null || v === '') delete metadata[k];
    else metadata[k] = v;
  }

  // Files follow the details: Mayer_2002b.pdf and Mayer_2002b.txt (accents kept; plain version stored).
  let drive = current.drive;
  let renameFailed = false;
  const naming = { kind: input.kind, title, csl: input.csl, year, citekey };
  if (drive) {
    // Its own extension: a PDF's .pdf, an image's .jpg / .png / .webp.
    const pdf = storedFileName(naming, storedExtension(current));
    metadata.fileNamePlain = pdf.plain;
    if (drive.fileName !== pdf.name) {
      try {
        drive = await data.renameStoredFile(drive, pdf.name);
      } catch {
        renameFailed = true;
      }
    }
    const text = metadata.plainText as DriveFile | undefined;
    const txt = storedFileName(naming, 'txt');
    if (text && text.fileName !== txt.name) {
      try {
        metadata.plainText = await data.renameStoredFile(text, txt.name);
      } catch {
        renameFailed = true;
      }
    }
  }

  const saved = await data.updateItem(current.id, {
    kind: input.kind,
    type: input.type,
    csl: input.csl,
    citekey,
    metadata,
    drive,
  });
  return { item: saved, renameFailed };
}
