'use client';

// Export a note (spec §8, Citations in notes), from its Info panel: download it as Markdown (the
// same file as its copy in Drive) or as a Word file, or make a Google Doc in the Qipu folder's
// "Exportaciones" subfolder. In Word and Docs, citations come out in the chosen style (footnotes for
// note styles), with the list of works cited at the end; [[links to notes]] become the note's title
// in italics. The Word maker is large, so it loads only when exporting.

import { useState } from 'react';
import { useTranslations } from 'next-intl';
import { useCitations } from '@/components/citation/CitationProvider';
import { useLibrary } from '@/components/library/LibraryProvider';
import { saveFile, useDownload } from '@/components/library/useDownload';
import { Popover } from '@/components/ui/Popover';
import { useToast } from '@/components/ui/Toaster';
import { Loader2, Upload } from '@/components/ui/icons';
import { getData, StorageNotSetUpError, type Item } from '@/data';
import { DriveNotConnectedError } from '@/lib/google/driveAuth';
import type { DocPicture } from '@/lib/export/noteDocx';
import { imageForDocument } from '@/lib/images';
import { imageFileName, noteImageFiles } from '@/lib/noteImages';

type Target = 'md' | 'word' | 'docs';
const TARGETS: Target[] = ['md', 'word', 'docs'];

/** `note` carries the latest title and text (the editor's, even before they are saved). */
export function NoteExport({ note, className, align = 'left' }: { note: Item; className: string; align?: 'left' | 'right' }) {
  const t = useTranslations('note');
  const lib = useLibrary();
  const citations = useCitations();
  const download = useDownload();
  const { toast } = useToast();
  const [working, setWorking] = useState(false);
  const busy = working || download.busy;

  /** The note as a Word file. */
  const build = async () => {
    const [{ prepareNote, noteDocument }, { noteDocx, docxFileName, DOCX_MIME }] = await Promise.all([
      import('@/lib/export/noteDocument'),
      import('@/lib/export/noteDocx'),
    ]);
    const works = lib.items.filter((i) => !i.deletedAt && i.kind !== 'note' && i.citekey);
    const byKey = new Map(works.map((i) => [i.citekey!, i]));
    const byId = new Map(works.map((i) => [i.id, i]));
    const prepared = prepareNote(note.body ?? '', (key) => byKey.get(key)?.id ?? null);
    const cited = prepared.citedIds.map((id) => byId.get(id)).filter((i): i is Item => !!i);
    const { cites, bibliography } = await citations.document(cited, prepared.clusters);
    const name = note.title.trim() || t('untitled');
    const doc = noteDocument(name, prepared, cites, bibliography, { references: t('exportReferences') });
    // The images the note shows (![…](../File.jpg)), read from the library's image files.
    const pictures = new Map<string, DocPicture>();
    await Promise.all(
      noteImageFiles(note.body ?? '').map(async (fileName) => {
        const image = lib.items.find((i) => i.contentSource === 'drive_image' && i.drive?.fileName === fileName && !i.deletedAt);
        if (!image?.drive) return;
        const pic = await getData()
          .readFile(image.drive)
          .then((blob) => imageForDocument(blob, fileName))
          .catch(() => null);
        if (pic) pictures.set(fileName, pic);
      }),
    );
    const blob = await noteDocx(doc, (src) => {
      const fileName = imageFileName(src);
      return fileName ? pictures.get(fileName) : undefined;
    });
    return { name, file: new Blob([blob], { type: DOCX_MIME }), fileName: docxFileName(name, t('untitled')) };
  };

  const run = async (to: Target) => {
    if (busy) return;
    if (to === 'md') {
      await download.run([note], false);
      return;
    }
    setWorking(true);
    try {
      const { name, file, fileName } = await build();
      if (to === 'word') {
        saveFile(file, fileName);
        return;
      }
      const { url } = await getData().saveAsGoogleDoc(name, file, t('exportsFolder'));
      // Opened from the message's button: a tab opened after waiting would be blocked as a pop-up.
      toast(t('exportDocsDone'), url ? { label: t('exportOpen'), onClick: () => window.open(url, '_blank', 'noopener') } : undefined);
    } catch (e) {
      toast(
        e instanceof DriveNotConnectedError
          ? t('exportNoDrive')
          : e instanceof StorageNotSetUpError
            ? t('exportNoFolder')
            : t('exportFailed', { message: e instanceof Error ? e.message : String(e) }),
      );
    } finally {
      setWorking(false);
    }
  };

  const option = 'flex w-full flex-col items-start rounded-md px-2.5 py-1.5 text-left hover:bg-sand disabled:opacity-50';
  return (
    <Popover
      buttonLabel={busy ? t('exporting') : t('export')}
      title={busy ? t('exporting') : t('export')}
      buttonClassName={className}
      button={() => (busy ? <Loader2 size={14} className="animate-spin" /> : <Upload size={14} />)}
      panelClassName="w-72 p-1"
      align={align}
    >
      {(close) => (
        <div className="flex flex-col">
          {TARGETS.map((to) => (
            <button
              key={to}
              type="button"
              disabled={busy}
              className={option}
              onClick={() => {
                close();
                void run(to);
              }}
            >
              <span className="text-[13px]">{t(to === 'md' ? 'exportMd' : to === 'word' ? 'exportWord' : 'exportDocs')}</span>
              <span className="text-[12px] text-sage">{t(to === 'md' ? 'exportMdHint' : to === 'word' ? 'exportWordHint' : 'exportDocsHint')}</span>
            </button>
          ))}
        </div>
      )}
    </Popover>
  );
}
