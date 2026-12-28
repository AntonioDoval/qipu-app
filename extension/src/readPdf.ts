// The PDF open in the browser: what its first pages say about which work it is, as + Add does. Only
// DOIs, ISBNs and a title go to the catalogues, never its text.

import { getDocument, GlobalWorkerOptions } from 'pdfjs-dist';
import type { Clues } from '@/lib/lookup';
import { PDF_ASSETS, PDF_WORKER } from '@/lib/pdf/assets';
import { guessTitle, itemsToText } from '@/lib/pdf/extract';
import { findDois, findIsbns } from '@/lib/pdf/identifiers';

const FRONT = 8;

export async function cluesOf(file: Blob, address: string): Promise<Clues> {
  GlobalWorkerOptions.workerSrc = PDF_WORKER;
  const task = getDocument({ data: new Uint8Array(await file.arrayBuffer()), ...PDF_ASSETS });
  try {
    const doc = await task.promise;
    const pages: string[] = [];
    let titleGuess: string | null = null;
    for (let n = 1; n <= Math.min(FRONT, doc.numPages); n++) {
      const { items } = await (await doc.getPage(n)).getTextContent();
      pages.push(itemsToText(items));
      if (n === 1) titleGuess = guessTitle(items);
    }
    const front = pages.join('\n');
    const info = ((await doc.getMetadata().catch(() => null))?.info ?? {}) as { Title?: string; Author?: string };
    return {
      dois: findDois(front),
      isbns: findIsbns(front),
      titleGuess,
      pdfTitle: info.Title?.trim() || null,
      pdfAuthor: info.Author?.trim() || null,
      frontText: pages.slice(0, 2).join('\n').slice(0, 6000),
      fileName: decodeURIComponent(new URL(address).pathname.split('/').pop() ?? ''),
    };
  } finally {
    await task.destroy();
  }
}
