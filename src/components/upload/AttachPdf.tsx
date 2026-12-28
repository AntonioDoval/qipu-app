'use client';

// Attach PDF: give a reference that has no file its PDF later. The area (on the reference's page,
// or in a dialog from the row ⋯ menu and the Info panel) takes a dropped PDF, one chosen on this
// computer, or one chosen in Google Drive (the same picker as + Add). Before attaching, Qipu says
// when the PDF is already another item, or when its DOI / ISBN is not the reference's.

import { useRef, useState } from 'react';
import { useLocale, useTranslations } from 'next-intl';
import { AttachIcon, DriveIcon, Loader2, Upload } from '@/components/ui/icons';
import { Modal } from '@/components/ui/Modal';
import { canAttachImage, type Item, type PdfMismatch } from '@/data';
import { IMAGE_ACCEPT, imageExtension } from '@/lib/images';
import { pickDrivePdfs } from '@/lib/google/picker';
import type { DrivePick } from './UploadProvider';

/** Files are being dragged (not tags or rows from inside Qipu). */
export const draggingFiles = (e: React.DragEvent) => [...e.dataTransfer.types].includes('Files');

/** The first PDF (or, when `images`, image) among dropped or chosen files. */
const firstPdf = (list: FileList | null, images = false) =>
  [...(list ?? [])].find((f) => f.type === 'application/pdf' || /\.pdf$/i.test(f.name) || (images && !!imageExtension(f))) ?? null;

/** `images`: a post or an Image source also takes a screenshot or photo (JPG, PNG, WebP; spec §11). */
export function AttachPdfArea(props: { onChosen: (file: File | DrivePick) => void; compact?: boolean; images?: boolean }) {
  const t = useTranslations('attach');
  const locale = useLocale();
  const input = useRef<HTMLInputElement>(null);
  const [over, setOver] = useState(false);
  const [picking, setPicking] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const take = (list: FileList | null) => {
    setError(null);
    const pdf = firstPdf(list, props.images);
    if (pdf) props.onChosen(pdf);
    else if (list?.length) setError(t(props.images ? 'notPdfOrImage' : 'notPdf'));
  };

  const fromDrive = async () => {
    setError(null);
    setPicking(true);
    try {
      const docs = await pickDrivePdfs({ title: t('drivePickerTitle'), locale, docs: true, single: true });
      const doc = docs?.[0];
      if (doc) props.onChosen({ id: doc.id, name: doc.name, mimeType: doc.mimeType });
    } catch (e) {
      setError(t('driveError', { error: e instanceof Error ? e.message : String(e) }));
    } finally {
      setPicking(false);
    }
  };

  return (
    <div className="flex w-full flex-col gap-2">
      <input
        ref={input}
        type="file"
        accept={props.images ? `application/pdf,.pdf,${IMAGE_ACCEPT}` : 'application/pdf,.pdf'}
        hidden
        onChange={(e) => {
          take(e.target.files);
          e.target.value = '';
        }}
      />
      <button
        type="button"
        data-attach-drop=""
        onClick={() => input.current?.click()}
        onDragEnter={(e) => draggingFiles(e) && (e.preventDefault(), setOver(true))}
        onDragOver={(e) => draggingFiles(e) && e.preventDefault()}
        onDragLeave={() => setOver(false)}
        onDrop={(e) => {
          if (!draggingFiles(e)) return;
          e.preventDefault(); // this PDF is attached here, not added as a new item
          setOver(false);
          take(e.dataTransfer.files);
        }}
        data-over={over || undefined}
        className={`flex flex-col items-center gap-2 rounded-lg border-2 border-dashed border-dust bg-surface px-4 text-center hover:border-accent2 hover:bg-softer data-[over]:border-accent2 data-[over]:bg-soft ${props.compact ? 'py-6' : 'py-10'}`}
      >
        <AttachIcon size={22} className="pointer-events-none text-sage" />
        <span className="pointer-events-none text-[14px] font-medium">{t(props.images ? 'dropTitleImage' : 'dropTitle')}</span>
        <span className="font-body pointer-events-none flex items-center gap-1 text-[12.5px] text-sage">
          <Upload size={13} /> {t('dropHint')}
        </span>
      </button>
      <button
        type="button"
        onClick={() => void fromDrive()}
        disabled={picking}
        className="flex items-center justify-center gap-2 rounded-lg border border-dust bg-surface px-4 py-2.5 text-[14px] hover:border-accent2 hover:bg-softer disabled:opacity-60"
      >
        {picking ? <Loader2 size={16} className="animate-spin" /> : <DriveIcon size={16} className="text-sage" />}
        {t('drive')}
      </button>
      <p className="text-[12px] text-stone">{t('keeps')}</p>
      {error && (
        <p role="alert" className="text-[13px] text-danger">
          {error}
        </p>
      )}
    </div>
  );
}

/** "Attach PDF…" from the row ⋯ menu or the Info panel. */
export function AttachPdfDialog(props: { item: Item; onChosen: (file: File | DrivePick) => void; onClose: () => void }) {
  const t = useTranslations('attach');
  const image = canAttachImage(props.item);
  return (
    <Modal title={t(image ? 'dialogTitleImage' : 'dialogTitle')} onClose={props.onClose} width="max-w-[460px]">
      <p className="text-[13.5px]">
        {t.rich(image ? 'dialogForImage' : 'dialogFor', { title: props.item.title, b: (c) => <span className="font-medium">{c}</span> })}
      </p>
      <AttachPdfArea compact onChosen={props.onChosen} images={image} />
    </Modal>
  );
}

/** The PDF is already another item, or seems to be another work: attach anyway, or not. */
export function AttachConfirmDialog(props: {
  item: Item;
  duplicateOf?: { itemId: string; title: string; inTrash: boolean };
  mismatch: PdfMismatch | null;
  onOpen: (itemId: string) => void;
  onAttach: () => void;
  onCancel: () => void;
}) {
  const t = useTranslations('attach');
  const tCommon = useTranslations('common');
  const { duplicateOf: dup, mismatch } = props;
  return (
    <Modal
      title={t('confirmTitle')}
      onClose={props.onCancel}
      footer={
        <>
          <button type="button" onClick={props.onCancel} className="rounded-md px-3 py-1.5 text-[13.5px] text-sage hover:bg-sand">
            {tCommon('cancel')}
          </button>
          {dup && !dup.inTrash && (
            <button type="button" onClick={() => props.onOpen(dup.itemId)} className="rounded-md border border-dust bg-surface px-3 py-1.5 text-[13.5px] hover:border-stone">
              {t('openOther')}
            </button>
          )}
          <button type="button" onClick={props.onAttach} className="rounded-md bg-accent px-3 py-1.5 text-[13.5px] text-paper hover:opacity-90">
            {t('attachAnyway')}
          </button>
        </>
      }
    >
      <div className="flex flex-col gap-3 text-[13.5px]">
        <p>{t.rich('confirmFor', { title: props.item.title, b: (c) => <span className="font-medium">{c}</span> })}</p>
        {dup && (
          <p className="rounded-md bg-cream px-3 py-2 text-accent2">{t(dup.inTrash ? 'duplicateInTrash' : 'duplicateInLibrary', { title: dup.title })}</p>
        )}
        {mismatch && (
          <div className="flex flex-col gap-1 rounded-md bg-cream px-3 py-2">
            <p className="text-accent2">{t('mismatch')}</p>
            {mismatch.doi && <p className="font-mono text-[12px] text-sage">{t('mismatchDoi', { pdf: mismatch.doi.pdf, reference: mismatch.doi.reference })}</p>}
            {mismatch.isbn && <p className="font-mono text-[12px] text-sage">{t('mismatchIsbn', { pdf: mismatch.isbn.pdf, reference: mismatch.isbn.reference })}</p>}
          </div>
        )}
        <p className="text-[12.5px] text-stone">{t('confirmHint')}</p>
      </div>
    </Modal>
  );
}
