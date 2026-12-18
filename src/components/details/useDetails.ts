'use client';

// Shared pieces for the details form: the user's source types, the clues used to look up details,
// and the file name the details will give the PDF.

import { useCallback, useEffect, useState } from 'react';
import { citekeyFits, getData, type Item } from '@/data';
import { citekeyBase, deriveFromCsl } from '@/data/derive';
import { storedFileName } from '@/lib/fileName';
import { storedExtension } from '@/lib/images';
import type { Clues } from '@/lib/lookup';
import type { DetectedDetails } from '@/lib/pdf/process';
import { draftToInput, type DetailsDraft } from './detailsDraft';

/** The user's own source types ("Price list"), and a way to add one. */
export function useSourceTypes(): [string[], (label: string) => void] {
  const [types, setTypes] = useState<string[]>([]);
  useEffect(() => {
    let alive = true;
    getData()
      .getProfile()
      .then((p) => alive && setTypes(p.sourceTypes))
      .catch(() => undefined);
    return () => {
      alive = false;
    };
  }, []);
  const add = useCallback((label: string) => {
    setTypes((t) => (t.includes(label) ? t : [...t, label]));
    void getData().addSourceType(label).catch(() => undefined);
  }, []);
  return [types, add];
}

/** What can be sent to look up details: identifiers and a title. Never the text of a document. */
export function cluesFor(item: Item, draft: DetailsDraft | null, frontText?: string): Clues {
  const detected = item.metadata.detected as DetectedDetails | undefined;
  const typedDoi = draft?.fields.DOI?.trim();
  const typedIsbn = draft?.fields.ISBN?.trim();
  return {
    dois: [...new Set([typedDoi, ...(detected?.dois ?? [])].filter((x): x is string => !!x))],
    isbns: [...new Set([typedIsbn, ...(detected?.isbns ?? [])].filter((x): x is string => !!x))],
    titleGuess: detected?.titleGuess ?? (draft?.title || item.title),
    pdfTitle: detected?.pdfTitle ?? null,
    pdfAuthor: detected?.pdfAuthor ?? null,
    frontText,
    fileName: item.drive?.fileName ?? undefined,
  };
}

/** The PDF's name in Drive once these details are saved (the citekey letter is a best guess). */
export function previewFileName(item: Item, draft: DetailsDraft): string | null {
  if (!item.drive) return null;
  const input = draftToInput(draft, item);
  const { year } = deriveFromCsl(input.csl);
  const base = citekeyBase(input.csl, input.title, year);
  const citekey = input.kind === 'bibliography' && item.kind === 'bibliography' && citekeyFits(item.citekey, base) ? item.citekey : null;
  return storedFileName({ kind: input.kind, title: input.title, csl: input.csl, year, citekey }, storedExtension(item)).name;
}
