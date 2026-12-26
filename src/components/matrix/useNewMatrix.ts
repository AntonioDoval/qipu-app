'use client';

// A new matrix (spec §7C): empty, from the library's search, or from chosen annotations; and a
// search added as a column to a matrix. It is a
// note of type matrix, named "Matriz", "Matriz (1)"… It opens on its Info panel.

import { useCallback, useRef } from 'react';
import { useNavigation } from '@/components/shell/NavigationProvider';
import { useTranslations } from 'next-intl';
import { getData } from '@/data';
import { useLibrary } from '@/components/library/LibraryProvider';
import { useToast } from '@/components/ui/Toaster';
import { addSearchColumn, EMPTY_MATRIX, MATRIX_TYPE, matrixSettings, typeKeysOf, type MatrixSearch, type MatrixSettings } from '@/lib/matrix';
import { freeTitle, noteTitles } from '@/lib/noteFrom';
import { itemHref } from '@/lib/itemHref';

export function useNewMatrix() {
  const t = useTranslations('matrix');
  const lib = useLibrary();
  const nav = useNavigation();
  const { toast } = useToast();
  const { items, upsertItem, track } = lib;
  const creating = useRef(false);

  return useCallback(
    async (settings: MatrixSettings = EMPTY_MATRIX) => {
      if (creating.current) return null;
      creating.current = true;
      try {
        const title = freeTitle(t('untitled'), noteTitles(items));
        nav.start('creatingMatrix', title);
        const note = await track(getData().createItem({ kind: 'note', type: MATRIX_TYPE, title, body: '', metadata: { matrix: settings } }));
        upsertItem(note);
        nav.go(itemHref(note.id));
        return note;
      } catch (e) {
        nav.stop();
        toast(e instanceof Error ? e.message : String(e));
        return null;
      } finally {
        creating.current = false;
      }
    },
    [t, items, upsertItem, track, nav, toast],
  );
}

/**
 * The library's search as a column of a matrix: of an existing one (`matrixId`), or of a new one
 * (`forNew`: the search's sources as rows). Opens the matrix.
 */
export function useAddSearchColumn() {
  const lib = useLibrary();
  const nav = useNavigation();
  const { toast } = useToast();
  const newMatrix = useNewMatrix();
  const { upsertItem, track } = lib;

  return useCallback(
    async (matrixId: string | null, search: MatrixSearch, forNew: MatrixSettings) => {
      if (!matrixId) return newMatrix(addSearchColumn(forNew, search).settings);
      nav.start('opening', lib.itemById(matrixId)?.title);
      try {
        const updated = await track(
          (async () => {
            const item = await getData().getItem(matrixId);
            if (!item) throw new Error('Matrix not found.');
            const settings = addSearchColumn(matrixSettings(item, typeKeysOf(lib.items)), search).settings;
            return getData().updateItem(matrixId, { metadata: { ...item.metadata, matrix: settings } }, item.revision);
          })(),
        );
        upsertItem(updated);
        nav.go(itemHref(matrixId));
        return updated;
      } catch (e) {
        nav.stop();
        toast(e instanceof Error ? e.message : String(e));
        return null;
      }
    },
    [newMatrix, track, upsertItem, nav, toast, lib],
  );
}
