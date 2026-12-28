'use client';

// "+ Add → Source / Bibliography": from this computer (drop files here, or click to choose) or from
// Google Drive (Google's picker; chosen PDFs are copied into the Qipu folder without downloading them,
// Google Docs are turned into PDFs). A source can also be pasted text or a web page; bibliography, a
// reference without a PDF (by hand, or from a DOI, ISBN or link) or a whole library. Both windows
// have the same shape: the drop area, and three squares below.

import { useRef, useState } from 'react';
import { useLocale, useTranslations } from 'next-intl';
import { ClipboardPaste, DriveIcon, LibraryIcon, Link2, Loader2, Pencil, Upload } from '@/components/ui/icons';
import { Modal } from '@/components/ui/Modal';
import { ChoiceCard, ChoiceCards } from '@/components/ui/ChoiceCard';
import { pickDrivePdfs, type PickerDoc } from '@/lib/google/picker';
import type { UploadKind } from './UploadProvider';
import { IMAGE_ACCEPT } from '@/lib/images';
import { useShell } from '@/components/shell/ShellProvider';

export function AddFilesDialog(props: {
  /** Chosen in + Add (null: asked after the files are chosen). */
  kind: UploadKind | null;
  onDevice: (files: File[]) => void;
  onDrive: (docs: PickerDoc[]) => void;
  /** Sources only: paste a text instead. */
  onPaste: () => void;
  /** Sources: a web page or social media post saved from its link (its PDF print attached later). */
  onWebLink: () => void;
  /** Bibliography only: a reference without a PDF, by hand or from a DOI / ISBN / link. */
  onReference: () => void;
  /** Bibliography only: import a whole library (BibTeX or JSON from Zotero, Paperpile…). */
  onImportLibrary: () => void;
  onClose: () => void;
}) {
  const t = useTranslations('addFiles');
  const locale = useLocale();
  const { narrow } = useShell();
  const input = useRef<HTMLInputElement>(null);
  const [over, setOver] = useState(false);
  const [picking, setPicking] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const take = (list: FileList | null) => {
    const files = [...(list ?? [])];
    if (files.length) props.onDevice(files);
  };

  const fromDrive = async () => {
    setError(null);
    setPicking(true);
    try {
      const docs = await pickDrivePdfs({ title: t('drivePickerTitle'), locale, docs: true });
      if (docs?.length) props.onDrive(docs.map((d) => ({ id: d.id, name: d.name, mimeType: d.mimeType })));
    } catch (e) {
      setError(t('driveError', { error: e instanceof Error ? e.message : String(e) }));
    } finally {
      setPicking(false);
    }
  };

  return (
    <Modal title={t(props.kind === 'source' ? 'titleSource' : props.kind === 'bibliography' ? 'titleBibliography' : 'title')} onClose={props.onClose} width="max-w-[520px]">
      <input
        ref={input}
        type="file"
        accept={props.kind === 'bibliography' ? 'application/pdf,.pdf' : `application/pdf,.pdf,${IMAGE_ACCEPT}`}
        multiple
        hidden
        onChange={(e) => {
          take(e.target.files);
          e.target.value = '';
        }}
      />
      <div className="flex flex-col gap-2">
        <button
          type="button"
          onClick={() => input.current?.click()}
          onDragEnter={(e) => (e.preventDefault(), setOver(true))}
          onDragOver={(e) => e.preventDefault()}
          onDragLeave={() => setOver(false)}
          onDrop={(e) => {
            e.preventDefault();
            setOver(false);
            take(e.dataTransfer.files);
          }}
          data-over={over || undefined}
          className="flex min-h-[158px] flex-col items-center justify-center gap-1.5 rounded-lg border-2 border-dashed border-dust bg-surface px-4 py-5 text-center hover:border-accent2 hover:bg-softer data-[over]:border-accent2 data-[over]:bg-soft"
        >
          <Upload size={26} className="text-sage" />
          <span className="text-[14px] font-medium">{t(narrow ? 'phoneTitle' : 'deviceTitle')}</span>
          <span className="font-body text-[12.5px] text-sage">{t(narrow ? (props.kind === 'bibliography' ? 'phoneHint' : 'phoneHintImages') : props.kind === 'bibliography' ? 'deviceHint' : 'deviceHintImages')}</span>
        </button>
        {/* The other ways in, as squares side by side. */}
        <ChoiceCards>
          <ChoiceCard
            icon={picking ? <Loader2 size={24} className="animate-spin text-sage" /> : <DriveIcon size={24} className="text-sage" />}
            label={t('drive')}
            hint={t('driveHint')}
            disabled={picking}
            onClick={() => void fromDrive()}
          />
          {props.kind === 'bibliography' && (
            <>
              <ChoiceCard icon={<Pencil size={24} className="text-sage" />} label={t('byHand')} hint={t('byHandHint')} onClick={props.onReference} />
              {/* A whole library is imported on a computer. */}
              {!narrow && <ChoiceCard icon={<LibraryIcon size={24} className="text-sage" />} label={t('importLibrary')} hint={t('importLibraryHint')} onClick={props.onImportLibrary} />}
            </>
          )}
          {props.kind === 'source' && (
            <>
              <ChoiceCard icon={<ClipboardPaste size={24} className="text-sage" />} label={t('paste')} hint={t('pasteHint')} onClick={props.onPaste} />
              <ChoiceCard icon={<Link2 size={24} className="text-sage" />} label={t('webLink')} hint={t('webLinkHint')} onClick={props.onWebLink} />
            </>
          )}
        </ChoiceCards>
      </div>
      {error && (
        <p role="alert" className="text-[13px] text-danger">
          {error}
        </p>
      )}
    </Modal>
  );
}
