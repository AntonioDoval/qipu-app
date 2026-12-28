// What the window and the card say about a reference's PDF.

import type { PdfOutcome } from '@/lib/extension/protocol';
import { fill, type Words } from './words';

export type PdfState =
  | { state: 'coming' }
  /** `urls`: where it may be, if the browser allowed it. */
  | { state: 'none'; urls: string[] }
  | PdfOutcome;

export function sayPdf(t: Words['extension'], pdf: PdfState): { text: string; doubt: boolean; /** To open by hand. */ url?: string } {
  switch (pdf.state) {
    case 'coming':
      return { text: t.pdfState.coming, doubt: false };
    case 'none':
      return { text: pdf.urls.length ? t.pdfState.permission : t.noPdf, doubt: false };
    case 'attached':
      return { text: pdf.other ? t.pdfState.other : t.pdfState.attached, doubt: pdf.other };
    case 'failed':
      return { text: fill(t.pdfState[pdf.why], { error: pdf.error ?? '' }).replace(' ()', ''), doubt: true, url: pdf.why === 'site' ? pdf.url : undefined };
  }
}
