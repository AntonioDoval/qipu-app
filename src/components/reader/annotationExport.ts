// What "Download annotated PDF" writes for each annotation (shared by the reader's toolbar and the
// Download buttons in the library): its pieces on the page, color and color name, and its comment
// (notes attached to it and its tags; a comment's own words).

import type { Annotation, PaletteSlot } from '@/data';
import type { ExportAnnotation } from '@/lib/pdf/annotatedExport';
import { commentAt, fragmentsOf, type Point, type Rect } from './geometry';
import { annotationColor } from '@/lib/pdfColors';

export interface AnnotationExportContext {
  palette: PaletteSlot[];
  /** Notes attached to one annotation, as "Title\n\nbody". */
  notesOn: (annotationId: string) => string[];
  /** The annotation's own tags (paths). */
  ownTags: (annotationId: string) => string[];
}

export function exportAnnotations(annotations: Annotation[], ctx: AnnotationExportContext): ExportAnnotation[] {
  const colors = ctx.palette.map((p) => p.color);
  return annotations
    .filter((a) => !a.deletedAt && !(a.kind === 'comment' && !a.text?.trim()))
    .map((a) => {
      const own = ctx.ownTags(a.id);
      const hashtags = own.length ? own.map((p) => `#${p}`).join(' ') : '';
      const place = commentAt(a);
      // A comment's own words are its PDF comment (a text box shows exactly those words).
      const comment = place
        ? [a.text ?? '', place.show === 'icon' ? hashtags : ''].filter(Boolean).join('\n\n')
        : [...ctx.notesOn(a.id), hashtags].filter(Boolean).join('\n\n—\n\n');
      const position = (a.position ?? {}) as { box?: Rect; paths?: Point[][] };
      const pieces =
        a.kind === 'highlight'
          ? fragmentsOf(a).map((f) => ({ page: f.page, rects: f.rects as Rect[] }))
          : a.page && place
            ? [{ page: a.page, at: place.at, show: place.show }]
            : a.page
              ? [{ page: a.page, box: position.box, paths: position.paths }]
              : [];
      return {
        id: a.id,
        kind: a.kind,
        color: annotationColor(a, colors),
        replaces: a.pdfRef?.replace(/#note$/, '') || undefined,
        colorName: ctx.palette[a.color - 1]?.name ?? null,
        pieces,
        comment,
        words: place ? (a.text ?? '') : undefined,
        createdAt: a.createdAt,
      };
    });
}

/** A note as it goes into a PDF comment. */
export const noteAsComment = (n: { title: string; body: string | null }) => [n.title, n.body?.trim()].filter(Boolean).join('\n\n');
