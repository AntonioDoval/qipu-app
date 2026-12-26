'use client';

// "Clear all data" (Settings, for the testing stage): every project and tag is deleted and every item
// goes to the trash. Asked twice: first what will happen, then the user types a word to confirm.
// Files in Drive are not touched; items can come back from the trash (projects and tags cannot).

import { useState } from 'react';
import { useNavigation } from '@/components/shell/NavigationProvider';
import { useTranslations } from 'next-intl';
import { Loader2 } from '@/components/ui/icons';
import { Modal } from '@/components/ui/Modal';
import { useToast } from '@/components/ui/Toaster';
import { useLibrary } from '@/components/library/LibraryProvider';
import { BROWSER_LIBRARY } from '@/lib/libraryMode';
import { getData } from '@/data';

export function ClearDataDialog({ onClose }: { onClose: () => void }) {
  const t = useTranslations('settings');
  const tCommon = useTranslations('common');
  const lib = useLibrary();
  const nav = useNavigation();
  const { toast } = useToast();
  const [step, setStep] = useState<1 | 2>(1);
  const [typed, setTyped] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const word = t('clearWord');
  const matches = typed.trim().toLocaleUpperCase() === word.toLocaleUpperCase();
  const live = lib.items.filter((i) => !i.deletedAt).length;

  const clear = async () => {
    setBusy(true);
    setError(null);
    try {
      const done = await getData().clearLibrary();
      await lib.reload();
      nav.go('/library');
      onClose();
      toast(t('cleared', { items: done.items, projects: done.projects, tags: done.tags }));
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  };

  const cancel = (
    <button type="button" onClick={onClose} disabled={busy} className="rounded-md px-3 py-1.5 text-[13.5px] text-sage hover:bg-sand">
      {tCommon('cancel')}
    </button>
  );

  return (
    <Modal
      title={t('clearTitle')}
      onClose={onClose}
      busy={busy}
      footer={
        step === 1 ? (
          <>
            {cancel}
            <button
              type="button"
              onClick={() => setStep(2)}
              className="rounded-md bg-danger px-3 py-1.5 text-[13.5px] text-paper hover:opacity-90"
            >
              {t('clearContinue')}
            </button>
          </>
        ) : (
          <>
            {cancel}
            <button
              type="button"
              disabled={!matches || busy}
              onClick={() => void clear()}
              className="flex items-center gap-1.5 rounded-md bg-danger px-3 py-1.5 text-[13.5px] text-paper hover:opacity-90 disabled:opacity-50"
            >
              {busy && <Loader2 size={14} className="animate-spin" />} {t('clearConfirm')}
            </button>
          </>
        )
      }
    >
      {step === 1 ? (
        <>
          <ul className="list-disc space-y-1 pl-5 text-[13.5px]">
            <li>{t('clearItems', { count: live })}</li>
            <li>{t('clearProjects', { count: lib.projects.length })}</li>
            <li>{t('clearTags', { count: lib.tags.length })}</li>
          </ul>
          <p className="text-[13px] text-sage">{t('clearKept')}{BROWSER_LIBRARY && ` ${t('clearEverywhere')}`}</p>
        </>
      ) : (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (matches && !busy) void clear();
          }}
          className="flex flex-col gap-2"
        >
          <label htmlFor="clear-word" className="text-[13.5px]">
            {t.rich('clearType', { word, b: (chunks) => <b className="font-mono">{chunks}</b> })}
          </label>
          <input
            id="clear-word"
            autoFocus
            autoComplete="off"
            value={typed}
            disabled={busy}
            onChange={(e) => setTyped(e.target.value)}
            className="rounded-md border border-dust bg-surface px-2.5 py-1.5 font-mono text-[13.5px] outline-none focus:border-accent"
          />
        </form>
      )}
      {error && (
        <p role="alert" className="text-[13px] text-danger">
          {error}
        </p>
      )}
    </Modal>
  );
}
