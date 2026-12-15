'use client';

// Export a note (spec §8, Citations in notes): as a Word file, or as a Google Doc in the Qipu
// folder's "Exportaciones" subfolder. Citations come out in the chosen style (footnotes for note
// styles), with the list of works cited at the end; [[links to notes]] become the note's title in
// italics. The Word maker is large, so it loads only when exporting.

import { useState } from 'react';
import { useTranslations } from 'next-intl';
import { useCitations } from '@/components/citation/CitationProvider';
import { useLibrary } from '@/components/library/LibraryProvider';
import { saveFile } from '@/components/library/useDownload';
import { Popover } from '@/components/ui/Popover';
import { useToast } from '@/components/ui/Toaster';
import { Loader2, Upload } from '@/components/ui/icons';
import { getData, StorageNotSetUpError, type Item } from '@/data';
import { DriveNotConnectedError } from '@/lib/google/driveAuth';

export function NoteExport({ title, body }: { title: string; body: () => string }) {
  const t = useTranslations('note');
  const lib = useLibrary();
  const citations = useCitations();
  const { toast } = useToast();
  const [busy, setBusy] = useState(false);

  /** The note as a Word file. */
  const build = async () => {
    const [{ prepareNote, noteDocument }, { noteDocx, docxFileName, DOCX_MIME }] = await Promise.all([
      import('@/lib/export/noteDocument'),
      import('@/lib/export/noteDocx'),
    ]);
    const works = lib.items.filter((i) => !i.deletedAt && i.kind !== 'note' && i.citekey);
    const byKey = new Map(works.map((i) => [i.citekey!, i]));
    const byId = new Map(works.map((i) => [i.id, i]));
    const prepared = prepareNote(body(), (key) => byKey.get(key)?.id ?? null);
    const cited = prepared.citedIds.map((id) => byId.get(id)).filter((i): i is Item => !!i);
    const { cites, bibliography } = await citations.document(cited, prepared.clusters);
    const name = title.trim() || t('untitled');
    const doc = noteDocument(name, prepared, cites, bibliography, { references: t('exportReferences') });
    const blob = await noteDocx(doc);
    return { name, file: new Blob([blob], { type: DOCX_MIME }), fileName: docxFileName(name, t('untitled')) };
  };

  const run = async (to: 'word' | 'docs') => {
    if (busy) return;
    setBusy(true);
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
      setBusy(false);
    }
  };

  return (
    <Popover
      buttonLabel={t('export')}
      buttonClassName="flex items-center gap-1 rounded-md px-1.5 py-1 text-sage hover:bg-sand hover:text-ink"
      button={() => (
        <>
          {busy ? <Loader2 size={14} className="animate-spin" /> : <Upload size={14} />} {busy ? t('exporting') : t('export')}
        </>
      )}
      panelClassName="w-64"
    >
      {(close) => (
        <div className="flex flex-col py-1 text-[13px]">
          {(['word', 'docs'] as const).map((to) => (
            <button
              key={to}
              type="button"
              disabled={busy}
              onClick={() => {
                close();
                void run(to);
              }}
              className="flex flex-col items-start px-3 py-1.5 text-left hover:bg-softer disabled:opacity-50"
            >
              <span>{t(to === 'word' ? 'exportWord' : 'exportDocs')}</span>
              <span className="text-[11.5px] text-stone">{t(to === 'word' ? 'exportWordHint' : 'exportDocsHint')}</span>
            </button>
          ))}
        </div>
      )}
    </Popover>
  );
}
