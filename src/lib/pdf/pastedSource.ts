// "+ Add → Source → Paste text" (decided 2026-12-17): the pasted text becomes a PDF and then goes the
// same way as a PDF added from this computer: stored in the Qipu folder in Drive, labelled, read
// (text of each page for search, plain-text copy) and named from its details, like a reviewed upload.
// Everything happens in the browser.

import { getData, saveItemDetails, type Item, type ItemDetailsInput } from '@/data';
import { authorsFull } from '@/lib/format';
import { dateText } from '@/components/details/detailsDraft';
import { processPdf } from './process';
import { loadPdfFonts, textToPdf } from './textToPdf';

export type PasteStage = 'making' | 'storing' | 'reading' | 'naming';

export async function addPastedText(
  text: string,
  input: ItemDetailsInput,
  options: { typeLabel: string; textFolderName: string; onStage?: (stage: PasteStage) => void },
): Promise<{ item: Item; renameFailed: boolean }> {
  const data = getData();
  const stage = options.onStage ?? (() => undefined);

  stage('making');
  const interviewee = typeof input.metadata.interviewee === 'string' ? input.metadata.interviewee.trim() : '';
  const header = {
    type: options.typeLabel,
    title: input.title,
    authors: authorsFull(input.csl) || interviewee,
    date: dateText(input.csl),
  };
  const bytes = await textToPdf(text, header, await loadPdfFonts());
  const name = `${input.title.replace(/[\\/:*?"<>|]/g, '-').slice(0, 120) || 'Qipu'}.pdf`;
  const file = new File([bytes.slice().buffer], name, { type: 'application/pdf' });

  stage('storing');
  const drive = await data.storeFile(file, name);
  const created = await data.createItem({ kind: 'source', type: input.type, title: input.title, contentSource: 'drive_pdf', drive });
  await data.labelStoredFile(drive.fileId, 'pdf', created.id).catch(() => undefined);

  stage('reading');
  // A failed reading leaves a PDF that can still be read later with "Process".
  const processed = await processPdf(created, { file, textFolderName: options.textFolderName }).catch(() => null);

  stage('naming');
  // As when an upload's details are saved: citekey, details, and the file renamed (Mayer_2002.pdf).
  return saveItemDetails(data, processed?.item ?? created, input);
}
