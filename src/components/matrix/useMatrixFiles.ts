'use client';

// A matrix as files (file over app): its Markdown table for the .md copy in Drive and for
// downloads, and its CSV. Made from the library as it is now, so the copy follows new tags.
// Text passages from PDFs come from what the matrix view fetched; until it has, the copy keeps the
// table last saved in the note.

import { useMemo } from 'react';
import { useTranslations } from 'next-intl';
import type { Item, PagePassage } from '@/data';
import { useLibrary } from '@/components/library/LibraryProvider';
import { printedPageOf } from '@/components/library/Passages';
import { annotationTop } from '@/components/reader/geometry';
import { matrixCells, matrixCsv, matrixMarkdown, matrixRowLabel, matrixRows, matrixSettings, typeKeysOf, type MatrixExportContext } from '@/lib/matrix';
import type { MatrixCopyContext } from '@/lib/markdownCopies';
import { linkableTitle } from '@/lib/noteFrom';
import { pagesFromCache } from './matrixPages';

type Pages = Map<string, PagePassage[]>;

export function useMatrixFiles(): MatrixCopyContext & { csv: (note: Item, pages?: Pages) => string; markdown: (note: Item, pages?: Pages) => string } {
  const t = useTranslations('matrix');
  const tLib = useTranslations('library');
  const lib = useLibrary();
  return useMemo(() => {
    const ctx: MatrixExportContext = {
      rowLabel: matrixRowLabel,
      linkTarget: (item) => linkableTitle(item.title),
      pageLabel: (item, page) => tLib('page', { page: printedPageOf(item, page) }),
      orphansLabel: t('orphans'),
      sourceLabel: t('source'),
    };
    const typeKeys = typeKeysOf(lib.items);
    const projectName = (id: string) => lib.projects.find((p) => p.id === id)?.name ?? null;
    const built = (note: Item, pages: Pages | undefined, strict: boolean) => {
      const settings = matrixSettings(note, typeKeys);
      const rows = matrixRows(settings, lib.items, lib.facts);
      const known = pages ?? pagesFromCache(settings, rows);
      if (!known && strict) return null;
      return { settings, rows, cells: matrixCells(settings, rows, lib, known ?? new Map(), annotationTop) };
    };
    const markdown = (note: Item, pages?: Pages) => {
      const { settings, rows, cells } = built(note, pages, false)!;
      return matrixMarkdown(settings, rows, cells, ctx);
    };
    const csv = (note: Item, pages?: Pages) => {
      const { settings, rows, cells } = built(note, pages, false)!;
      return matrixCsv(settings, rows, cells, ctx);
    };
    /** For the copy in Drive: null while text passages are not known (then the note's own text). */
    const table = (note: Item) => {
      const b = built(note, undefined, true);
      return b && matrixMarkdown(b.settings, b.rows, b.cells, ctx);
    };
    return { table, markdown, csv, projectName };
  }, [t, tLib, lib]);
}
