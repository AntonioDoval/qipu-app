'use client';

// A matrix as files (file over app): its Markdown table for the .md copy in Drive and for
// downloads, and its CSV. Made from the library as it is now, so the copy follows new tags.

import { useMemo } from 'react';
import { useTranslations } from 'next-intl';
import type { Item } from '@/data';
import { useLibrary } from '@/components/library/LibraryProvider';
import { buildMatrix, matrixCsv, matrixMarkdown, matrixRowLabel, matrixSettings, type MatrixExportContext } from '@/lib/matrix';
import type { MatrixCopyContext } from '@/lib/markdownCopies';
import { linkableTitle } from '@/lib/noteFrom';

export function useMatrixFiles(): MatrixCopyContext & { csv: (note: Item) => string; markdown: (note: Item) => string } {
  const t = useTranslations('matrix');
  const lib = useLibrary();
  return useMemo(() => {
    const ctx: MatrixExportContext = {
      rowLabel: matrixRowLabel,
      linkTarget: (item) => linkableTitle(item.title),
      orphansLabel: t('orphans'),
      sourceLabel: t('source'),
    };
    const projectName = (id: string) => lib.projects.find((p) => p.id === id)?.name ?? null;
    const built = (note: Item) => {
      const settings = matrixSettings(note);
      return { settings, ...buildMatrix(settings, lib) };
    };
    const markdown = (note: Item) => {
      const { settings, rows, cells } = built(note);
      return matrixMarkdown(settings, rows, cells, ctx);
    };
    const csv = (note: Item) => {
      const { settings, rows, cells } = built(note);
      return matrixCsv(settings, rows, cells, ctx);
    };
    return { table: markdown, markdown, csv, projectName };
  }, [t, lib]);
}
