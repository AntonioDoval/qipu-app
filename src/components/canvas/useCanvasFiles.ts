'use client';

// What keeps a canvas's item and highlight cards current (lib/canvas.ts, refreshCards): the library
// as it is now, the highlight colors and the folder names, for the .canvas copy and the board.

import { useMemo } from 'react';
import { useTranslations } from 'next-intl';
import { useLibrary } from '@/components/library/LibraryProvider';
import { usePalette } from '@/components/reader/usePalette';
import type { Annotation } from '@/data';
import type { CanvasCopyContext } from '@/lib/canvas';

export function useCanvasFiles(): CanvasCopyContext {
  const t = useTranslations('backup');
  const lib = useLibrary();
  const { palette } = usePalette();
  return useMemo(() => {
    const annotations = new Map(lib.annotations.map((a) => [a.id, a]));
    return {
      item: lib.itemById,
      annotation: (id) => annotations.get(id),
      color: (a) => {
        const full = annotations.get(a.id);
        return full ? highlightColor(full, palette.map((p) => p.color)) : null;
      },
      folders: { notes: t('notesFolder'), references: t('referencesFolder') },
      untitled: t('untitled'),
    };
  }, [lib.annotations, lib.itemById, palette, t]);
}

/** A highlight's color as shown: its original color (brought in from the PDF), or its palette slot's. */
export function highlightColor(a: Pick<Annotation, 'color' | 'originalColor'>, colors: string[]): string | null {
  return a.originalColor ?? colors[a.color - 1] ?? null;
}
