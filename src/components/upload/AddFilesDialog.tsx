'use client';

// "+ Add → Source / Bibliography": from this computer (drop files here, or click to choose) or from
// Google Drive (Google's picker; chosen PDFs are copied into the Qipu folder without downloading them,
// Google Docs are turned into PDFs). A source can also be pasted text.

import { useRef, useState } from 'react';
import { useLocale, useTranslations } from 'next-intl';
import { ClipboardPaste, HardDrive, Loader2, Upload } from 'lucide-react';
import { Modal } from '@/components/ui/Modal';
import { pickDrivePdfs, type PickerDoc } from '@/lib/google/picker';
import type { UploadKind } from './UploadProvider';

export function AddFilesDialog(props: {
  /** Chosen in + Add (null: asked after the files are chosen). */
  kind: UploadKind | null;
  onDevice: (files: File[]) => void;
  onDrive: (docs: PickerDoc[]) => void;
  /** Sources only: paste a text instead. */
  onPaste: () => void;
  onClose: () => void;
}) {
  const t = useTranslations('addFiles');
  const locale = useLocale();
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
        accept="application/pdf,.pdf"
        multiple
        hidden
        onChange={(e) => {
          take(e.target.files);
          e.target.value = '';
        }}
      />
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
        className="flex flex-col items-center gap-2 rounded-lg border-2 border-dashed border-dust bg-surface px-4 py-8 text-center hover:border-accent2 hover:bg-softer data-[over]:border-accent2 data-[over]:bg-soft"
      >
        <Upload size={22} strokeWidth={1.6} className="text-sage" />
        <span className="text-[14px] font-medium">{t('deviceTitle')}</span>
        <span className="text-[12.5px] text-sage">{t('deviceHint')}</span>
      </button>
      <button
        type="button"
        onClick={() => void fromDrive()}
        disabled={picking}
        className="flex items-center justify-center gap-2 rounded-lg border border-dust bg-surface px-4 py-3 text-[14px] hover:border-accent2 hover:bg-softer disabled:opacity-60"
      >
        {picking ? <Loader2 size={16} className="animate-spin" /> : <HardDrive size={16} strokeWidth={1.7} className="text-sage" />}
        <span className="flex flex-col items-start">
          {t('drive')}
          <span className="text-[12px] text-sage">{t('driveHint')}</span>
        </span>
      </button>
      {props.kind === 'source' && (
        <button
          type="button"
          onClick={props.onPaste}
          className="flex items-center justify-center gap-2 rounded-lg border border-dust bg-surface px-4 py-3 text-[14px] hover:border-accent2 hover:bg-softer"
        >
          <ClipboardPaste size={16} strokeWidth={1.7} className="text-sage" />
          <span className="flex flex-col items-start">
            {t('paste')}
            <span className="text-[12px] text-sage">{t('pasteHint')}</span>
          </span>
        </button>
      )}
      {error && (
        <p role="alert" className="text-[13px] text-danger">
          {error}
        </p>
      )}
    </Modal>
  );
}
