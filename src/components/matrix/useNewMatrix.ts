'use client';

// A new matrix (spec §7C): empty, from the library's search, or from chosen annotations; and a
// search added as a column to a matrix. It is a
// note of type matrix, named "Matriz", "Matriz (1)"… and opens with its setup panel.

import { useCallback, useRef } from 'react';
import { useRouter } from 'next/navigation';
import { useTranslations } from 'next-intl';
import { getData } from '@/data';
import { useLibrary } from '@/components/library/LibraryProvider';
import { useToast } from '@/components/ui/Toaster';
import { addSearchColumn, EMPTY_MATRIX, MATRIX_TYPE, matrixSettings, type MatrixSearch, type MatrixSettings } from '@/lib/matrix';
import { freeTitle, noteTitles } from '@/lib/noteFrom';

export function useNewMatrix() {
  const t = useTranslations('matrix');
  const lib = useLibrary();
  const router = useRouter();
  const { toast } = useToast();
  const { items, upsertItem, track } = lib;
  const creating = useRef(false);

  return useCallback(
    async (settings: MatrixSettings = EMPTY_MATRIX) => {
      if (creating.current) return null;
      creating.current = true;
      try {
        const title = freeTitle(t('untitled'), noteTitles(items));
        const note = await track(getData().createItem({ kind: 'note', type: MATRIX_TYPE, title, body: '', metadata: { matrix: settings } }));
        upsertItem(note);
        router.push(`/item/${note.id}`);
        return note;
      } catch (e) {
        toast(e instanceof Error ? e.message : String(e));
        return null;
      } finally {
        creating.current = false;
      }
    },
    [t, items, upsertItem, track, router, toast],
  );
}

/**
 * The library's Annotations search as a column of a matrix: of an existing one (`matrixId`), or of a
 * new one whose rows are the search's sources. Opens the matrix.
 */
export function useAddSearchColumn() {
  const lib = useLibrary();
  const router = useRouter();
  const { toast } = useToast();
  const newMatrix = useNewMatrix();
  const { upsertItem, track } = lib;

  return useCallback(
    async (matrixId: string | null, search: MatrixSearch, rowsForNew: MatrixSettings['rows']) => {
      if (!matrixId) return newMatrix(addSearchColumn({ ...EMPTY_MATRIX, rows: rowsForNew }, search).settings);
      try {
        const updated = await track(
          (async () => {
            const item = await getData().getItem(matrixId);
            if (!item) throw new Error('Matrix not found.');
            const settings = addSearchColumn(matrixSettings(item), search).settings;
            return getData().updateItem(matrixId, { metadata: { ...item.metadata, matrix: settings } }, item.revision);
          })(),
        );
        upsertItem(updated);
        router.push(`/item/${matrixId}`);
        return updated;
      } catch (e) {
        toast(e instanceof Error ? e.message : String(e));
        return null;
      }
    },
    [newMatrix, track, upsertItem, router, toast],
  );
}
