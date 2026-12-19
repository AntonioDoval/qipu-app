'use client';

// "+ Add → Source / Bibliography": from this computer (drop files here, or click to choose) or from
// Google Drive (Google's picker; chosen PDFs are copied into the Qipu folder without downloading them,
// Google Docs are turned into PDFs). A source can also be pasted text. Bibliography can also be a
// reference without a PDF: type or paste a DOI, ISBN or link (recognised as you type), or Add by hand.

import { useRef, useState } from 'react';
import { useLocale, useTranslations } from 'next-intl';
import { useNavigation } from '@/components/shell/NavigationProvider';
import { ArrowEndIcon, ClipboardPaste, DriveIcon, LibraryIcon, Link2, Loader2, Pencil, Upload } from '@/components/ui/icons';
import { Modal } from '@/components/ui/Modal';
import { useLibrary } from '@/components/library/LibraryProvider';
import { getData, type Item } from '@/data';
import { pickDrivePdfs, type PickerDoc } from '@/lib/google/picker';
import { findSameReference, identify, keysOf, type Identified } from '@/lib/lookup/identify';
import type { UploadKind } from './UploadProvider';
import { IMAGE_ACCEPT } from '@/lib/images';

/** The small label next to the box: what Qipu recognises in what was typed. */
function kindLabel(id: Identified): string | null {
  switch (id.kind) {
    case 'doi':
      return 'kindDoi';
    case 'isbn':
      return 'kindIsbn';
    case 'issn':
      return 'kindIssn';
    case 'url':
      return id.doi ? 'kindUrlDoi' : id.isbn ? 'kindUrlIsbn' : 'kindUrl';
    case 'unknown':
      return 'kindUnknown';
    default:
      return null;
  }
}

export function AddFilesDialog(props: {
  /** Chosen in + Add (null: asked after the files are chosen). */
  kind: UploadKind | null;
  onDevice: (files: File[]) => void;
  onDrive: (docs: PickerDoc[]) => void;
  /** Sources only: paste a text instead. */
  onPaste: () => void;
  /** Sources: a web page or social media post saved from its link (its PDF print attached later). */
  onWebLink?: () => void;
  /** Bibliography only: a reference without a PDF, from a DOI / ISBN / link, or by hand (`empty`). */
  onReference: (id: Identified) => void;
  /** Bibliography only: import a whole library (BibTeX or JSON from Zotero, Paperpile…). */
  onImportLibrary?: () => void;
  onClose: () => void;
}) {
  const t = useTranslations('addFiles');
  const locale = useLocale();
  const input = useRef<HTMLInputElement>(null);
  const [over, setOver] = useState(false);
  const [picking, setPicking] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const nav = useNavigation();
  const lib = useLibrary();
  const [typed, setTyped] = useState('');
  const [note, setNote] = useState<string | null>(null);
  const [same, setSame] = useState<{ item: Item; inTrash: boolean } | null>(null);
  const [checking, setChecking] = useState(false);
  const identified = identify(typed);
  const label = kindLabel(identified);

  /** Enter: look the identifier up, unless it can't be looked up or is already in the library. */
  const submit = async (anyway = false) => {
    setNote(null);
    const id = identified;
    if (id.kind === 'empty') return;
    if (id.kind === 'issn') return setNote(t('issnNote'));
    if (id.kind === 'isbn' && !id.valid) return setNote(t('badIsbn'));
    if (id.kind === 'unknown') return setNote(t('unknown'));
    if (!anyway) {
      const inLibrary = findSameReference(lib.items, id);
      if (inLibrary) return setSame({ item: inLibrary, inTrash: false });
      if (keysOf(id).doi || keysOf(id).isbn || keysOf(id).url) {
        setChecking(true);
        const trash = await getData()
          .listItems({ trash: true })
          .catch(() => [] as Item[]);
        setChecking(false);
        const inTrash = findSameReference(trash, id);
        if (inTrash) return setSame({ item: inTrash, inTrash: true });
      }
    }
    props.onReference(id);
  };

  const restore = async (item: Item) => {
    nav.start('restoring', item.title);
    try {
      await getData().restoreItems([item.id]);
      await lib.reload();
      props.onClose();
      nav.go(`/item/${item.id}`);
    } catch (e) {
      nav.stop();
      setNote(e instanceof Error ? e.message : String(e));
    }
  };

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
        <Upload size={22} className="text-sage" />
        <span className="text-[14px] font-medium">{t('deviceTitle')}</span>
        <span className="text-[12.5px] text-sage">{t(props.kind === 'bibliography' ? 'deviceHint' : 'deviceHintImages')}</span>
      </button>
      <button
        type="button"
        onClick={() => void fromDrive()}
        disabled={picking}
        className="flex items-center justify-center gap-2 rounded-lg border border-dust bg-surface px-4 py-3 text-[14px] hover:border-accent2 hover:bg-softer disabled:opacity-60"
      >
        {picking ? <Loader2 size={16} className="animate-spin" /> : <DriveIcon size={16} className="text-sage" />}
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
          <ClipboardPaste size={16} className="text-sage" />
          <span className="flex flex-col items-start">
            {t('paste')}
            <span className="text-[12px] text-sage">{t('pasteHint')}</span>
          </span>
        </button>
      )}
      {props.kind === 'source' && props.onWebLink && (
        <button
          type="button"
          onClick={props.onWebLink}
          className="flex items-center justify-center gap-2 rounded-lg border border-dust bg-surface px-4 py-3 text-[14px] hover:border-accent2 hover:bg-softer"
        >
          <Link2 size={16} className="text-sage" />
          <span className="flex flex-col items-start">
            {t('webLink')}
            <span className="text-[12px] text-sage">{t('webLinkHint')}</span>
          </span>
        </button>
      )}
      {props.kind === 'bibliography' && (
        <div className="mt-1 flex flex-col gap-2 border-t border-dust pt-3">
          <span className="text-[13px] text-sage">{t('orReference')}</span>
          <form
            className="flex gap-2"
            onSubmit={(e) => {
              e.preventDefault();
              void submit();
            }}
          >
            <div className="relative flex min-w-0 flex-1 items-center">
              <input
                value={typed}
                onChange={(e) => {
                  setTyped(e.target.value);
                  setNote(null);
                  setSame(null);
                }}
                placeholder={t('identifierPlaceholder')}
                aria-label={t('identifierLabel')}
                aria-describedby="identifier-kind"
                spellCheck={false}
                autoComplete="off"
                className={`w-full min-w-0 rounded-md border border-dust bg-surface py-2 pl-3 text-[13.5px] outline-none placeholder:text-stone focus:border-accent2 ${label ? 'pr-28' : 'pr-3'}`}
              />
              {label && (
                <span
                  id="identifier-kind"
                  aria-live="polite"
                  data-unknown={identified.kind === 'unknown' || undefined}
                  className="pointer-events-none absolute right-2 rounded bg-soft px-1.5 py-0.5 font-mono text-[10.5px] uppercase tracking-wider text-accent data-[unknown]:bg-sand data-[unknown]:text-stone"
                >
                  {t(label)}
                </span>
              )}
            </div>
            <button
              type="submit"
              disabled={identified.kind === 'empty' || checking}
              aria-label={t('lookUp')}
              title={t('lookUp')}
              className="flex shrink-0 items-center rounded-md bg-accent px-3 text-paper hover:opacity-90 disabled:opacity-40"
            >
              {checking ? <Loader2 size={16} className="animate-spin" /> : <ArrowEndIcon size={16} />}
            </button>
          </form>
          {note && (
            <p role="alert" className="text-[12.5px] text-accent2">
              {note}
            </p>
          )}
          {same && (
            <div role="alert" className="flex flex-wrap items-center gap-x-3 gap-y-1 rounded-md bg-cream px-3 py-2 text-[12.5px]">
              <span className="min-w-0 flex-1 text-accent2">{t(same.inTrash ? 'sameInTrash' : 'sameInLibrary', { title: same.item.title })}</span>
              {same.inTrash ? (
                <button type="button" onClick={() => void restore(same.item)} className="text-accent hover:underline">
                  {t('restore')}
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => {
                    props.onClose();
                    nav.go(`/item/${same.item.id}`);
                  }}
                  className="text-accent hover:underline"
                >
                  {t('openIt')}
                </button>
              )}
              <button type="button" onClick={() => void submit(true)} className="text-accent hover:underline">
                {t('addAnyway')}
              </button>
            </div>
          )}
          <button
            type="button"
            onClick={() => props.onReference({ kind: 'empty' })}
            className="flex items-center justify-center gap-2 rounded-lg border border-dust bg-surface px-4 py-2.5 text-[14px] hover:border-accent2 hover:bg-softer"
          >
            <Pencil size={16} className="text-sage" />
            <span className="flex flex-col items-start">
              {t('byHand')}
              <span className="text-[12px] text-sage">{t('byHandHint')}</span>
            </span>
          </button>
        </div>
      )}
      {props.kind === 'bibliography' && props.onImportLibrary && (
        <div className="mt-1 flex flex-col gap-2 border-t border-dust pt-3">
          <span className="text-[13px] text-sage">{t('orLibrary')}</span>
          <button
            type="button"
            onClick={props.onImportLibrary}
            className="flex items-center justify-center gap-2 rounded-lg border border-dust bg-surface px-4 py-2.5 text-[14px] hover:border-accent2 hover:bg-softer"
          >
            <LibraryIcon size={16} className="text-sage" />
            <span className="flex flex-col items-start">
              {t('importLibrary')}
              <span className="text-[12px] text-sage">{t('importLibraryHint')}</span>
            </span>
          </button>
        </div>
      )}
      {error && (
        <p role="alert" className="text-[13px] text-danger">
          {error}
        </p>
      )}
    </Modal>
  );
}
