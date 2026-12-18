'use client';

// "Download" for one item or several (library selection bar, Info panel): each item's own file —
// a PDF as it is in Drive, or with its annotations written in (a copy; the file in Drive is not
// changed); a note or a pasted text as its Markdown file, the same as its copy in Drive. One item
// downloads as its file, several as one .zip. References without a file are left out.

import { useState } from 'react';
import { useTranslations } from 'next-intl';
import { getData, itemComment, type Item } from '@/data';
import { useToast } from '@/components/ui/Toaster';
import { DEFAULT_PALETTE } from '@/components/reader/usePalette';
import { exportAnnotations, noteAsComment } from '@/components/reader/annotationExport';
import { storedFileName } from '@/lib/fileName';
import { imageAsPdf, storedExtension } from '@/lib/images';
import { noteDraft, pastedTextDraft } from '@/lib/markdownCopies';
import { zip } from '@/lib/zip';
import { useLibrary } from './LibraryProvider';
import { useTypeLabel } from './labels';
import { useMatrixFiles } from '@/components/matrix/useMatrixFiles';
import { useCanvasFiles } from '@/components/canvas/useCanvasFiles';

/** How many files are fetched from Drive at once. */
const AT_ONCE = 4;

const isPdf = (i: Item) => i.contentSource === 'drive_pdf' && !!i.drive?.fileId;
/** An image is downloaded as it is; "with annotations", as a PDF of the image with its marks (spec §11). */
const isImage = (i: Item) => i.contentSource === 'drive_image' && !!i.drive?.fileId;
const isText = (i: Item) => i.kind !== 'note' && i.contentSource === 'pasted';

export function canDownload(item: Item): boolean {
  return item.kind === 'note' || isText(item) || isPdf(item) || isImage(item);
}

export function saveFile(blob: Blob, name: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}

function today(): string {
  const d = new Date();
  const p = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

export function useDownload() {
  const t = useTranslations('download');
  const tReader = useTranslations('reader');
  const tBackup = useTranslations('backup');
  const lib = useLibrary();
  const typeLabel = useTypeLabel();
  const matrixFiles = useMatrixFiles();
  const canvasFiles = useCanvasFiles();
  const { toast } = useToast();
  const [busy, setBusy] = useState(false);

  /** PDFs among these that would change "with annotations" (they have annotations or a comment). */
  const annotatable = (items: Item[]) => items.filter((i) => (isPdf(i) || isImage(i)) && ((lib.facts.annotationCount.get(i.id) ?? 0) > 0 || !!itemComment(i)));

  const projectsOf = (id: string) => {
    const names = new Map(lib.projects.map((p) => [p.id, p.name]));
    return [...(lib.facts.projectIdsByItem.get(id) ?? [])].map((p) => names.get(p)).filter((x): x is string => !!x);
  };

  const run = async (items: Item[], annotated: boolean) => {
    const chosen = items.filter(canDownload);
    const left = items.length - chosen.length;
    if (!chosen.length) {
      toast(t('nothing'));
      return;
    }
    setBusy(true);
    if (chosen.length > 1) toast(t('preparing', { count: chosen.length }));
    try {
      const withNotes = annotated ? annotatable(chosen) : [];
      // What the annotated copies need, loaded once.
      const extra = withNotes.length
        ? await (async () => {
            const [profile, annotationTags] = await Promise.all([getData().getProfile().catch(() => null), getData().listAnnotationTags()]);
            const tagPath = new Map(lib.tags.map((tg) => [tg.id, tg.path]));
            const notes = [...new Map(withNotes.flatMap((i) => lib.notesAbout(i.id)).map((n) => [n.id, n])).values()];
            const links = new Map(await Promise.all(notes.map(async (n) => [n.id, await getData().listNoteAnnotations(n.id)] as const)));
            return {
              author: profile?.fullName || 'Qipu',
              palette: profile?.palette.length === 5 ? profile.palette : DEFAULT_PALETTE,
              notesOn: (annotationId: string) => notes.filter((n) => links.get(n.id)?.includes(annotationId)).map(noteAsComment),
              ownTags: (annotationId: string) =>
                annotationTags
                  .filter((r) => r.annotationId === annotationId)
                  .map((r) => tagPath.get(r.tagId))
                  .filter((p): p is string => !!p),
            };
          })()
        : null;
      const annotateIds = new Set(withNotes.map((i) => i.id));
      const encoder = new TextEncoder();

      const fileOf = async (item: Item): Promise<{ name: string; data: Uint8Array }> => {
        if (item.kind === 'note') {
          const d = noteDraft(item, projectsOf(item.id), tBackup('untitled'), { ...matrixFiles, canvas: canvasFiles });
          return { name: d.name, data: encoder.encode(d.content) };
        }
        if (isText(item)) {
          const d = pastedTextDraft(item, {
            typeLabel: typeLabel(item),
            tags: (lib.facts.tagPathsByItem.get(item.id) ?? []).filter(Boolean),
            projects: projectsOf(item.id),
          });
          return { name: d.name, data: encoder.encode(d.content) };
        }
        const name = item.drive!.fileName || storedFileName(item, storedExtension(item)).name;
        const stored = await getData().readFile(item.drive!);
        const original = new Uint8Array(await stored.arrayBuffer());
        if (!extra || !annotateIds.has(item.id)) return { name, data: original };
        // An image's marks go on a PDF of the image (its own size, as in the reader).
        const page = isImage(item) ? await imageAsPdf(stored, name) : original;
        const { annotatedPdf } = await import('@/lib/pdf/annotatedExport');
        const list = exportAnnotations(
          lib.annotations.filter((a) => a.itemId === item.id),
          extra,
        );
        const bytes = await annotatedPdf(page, list, { author: extra.author, documentComment: itemComment(item) });
        return { name: `${name.replace(/\.(pdf|jpe?g|png|webp)$/i, '')}${tReader('annotatedSuffix')}.pdf`, data: bytes };
      };

      const files: ({ name: string; data: Uint8Array } | null)[] = new Array(chosen.length).fill(null);
      const failed: string[] = [];
      let next = 0;
      const worker = async () => {
        while (next < chosen.length) {
          const i = next++;
          try {
            files[i] = await fileOf(chosen[i]);
          } catch {
            failed.push(chosen[i].title);
          }
        }
      };
      await Promise.all(Array.from({ length: Math.min(AT_ONCE, chosen.length) }, worker));
      const ready = files.filter((f): f is { name: string; data: Uint8Array } => !!f);
      if (!ready.length) throw new Error(failed.slice(0, 3).join('; '));

      if (ready.length === 1 && chosen.length === 1) {
        const [f] = ready;
        saveFile(new Blob([f.data as Uint8Array<ArrayBuffer>], { type: f.name.endsWith('.pdf') ? 'application/pdf' : 'text/markdown;charset=utf-8' }), f.name);
      } else {
        saveFile(zip(ready), `Qipu_${today()}.zip`);
      }
      const parts = [t('done', { count: ready.length })];
      if (left) parts.push(t('leftOut', { count: left }));
      if (failed.length) parts.push(t('failed', { count: failed.length, titles: failed.slice(0, 3).join('; ') }));
      toast(parts.join(' '));
    } catch (e) {
      toast(t('error', { error: e instanceof Error ? e.message : String(e) }));
    } finally {
      setBusy(false);
    }
  };

  return { busy, run, annotatable };
}
