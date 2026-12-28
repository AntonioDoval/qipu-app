'use client';

// Settings → Sync → Restore: bring back what is missing from a backup (one in Drive/Qipu/Backup,
// or a qipu.json from this computer). Shows what would come back first; nothing already in the
// library is changed. See lib/libraryBackup.ts.

import { useEffect, useState } from 'react';
import { useLocale, useTranslations } from 'next-intl';
import { getData, storedFolderUrl, type BackupFolder } from '@/data';
import { Modal } from '@/components/ui/Modal';
import { Loader2, OpenExternalIcon, Upload } from '@/components/ui/icons';
import { useLibrary } from '@/components/library/LibraryProvider';
import { fullDate } from '@/lib/format';
import { BACKUP_FILE, BackupFormatError, nothingToRestore, parseBackup, restorePlan, type RestorePlan } from '@/lib/libraryBackup';

type Step =
  | { at: 'choose' }
  | { at: 'checking' }
  | { at: 'preview'; plan: RestorePlan; from: string }
  | { at: 'restoring'; done: number; total: number }
  | { at: 'done'; plan: RestorePlan };

/** `onBack`: cancel, back to Settings → Sync. `onClose`: close everything (after restoring). */
export function RestoreDialog({ onBack, onClose }: { onBack: () => void; onClose: () => void }) {
  const t = useTranslations('restore');
  const locale = useLocale();
  const lib = useLibrary();
  const [step, setStep] = useState<Step>({ at: 'choose' });
  const [backups, setBackups] = useState<BackupFolder[] | null>(null);
  const [listError, setListError] = useState(false);
  const [chosen, setChosen] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let live = true;
    getData()
      .listBackups()
      .then((list) => {
        if (!live) return;
        setBackups(list);
        setChosen(list[0]?.folderId ?? null);
      })
      .catch((e) => {
        console.warn(e);
        if (live) {
          setBackups([]);
          setListError(true);
        }
      });
    return () => {
      live = false;
    };
  }, []);

  const describe = (e: unknown) =>
    e instanceof BackupFormatError ? t(`error.${e.code}`) : t('error.other', { message: e instanceof Error ? e.message : String(e) });

  /** Read a backup and work out what restoring it would add. */
  const check = async (read: () => Promise<string | null>, from: string) => {
    setError(null);
    setStep({ at: 'checking' });
    try {
      const text = await read();
      if (text == null) throw new BackupFormatError('notQipu');
      const backup = parseBackup(text);
      const plan = restorePlan(backup.library, await getData().librarySnapshot());
      setStep({ at: 'preview', plan, from });
    } catch (e) {
      setError(describe(e));
      setStep({ at: 'choose' });
    }
  };

  const fromDrive = () => {
    const b = backups?.find((x) => x.folderId === chosen);
    if (b) void check(() => getData().readBackupFile(b.folderId, BACKUP_FILE.qipu), fullDate(b.createdAt, locale));
  };
  const fromFile = (file: File | undefined) => {
    if (file) void check(() => file.text(), file.name);
  };

  const restore = async (plan: RestorePlan) => {
    setError(null);
    setStep({ at: 'restoring', done: 0, total: 0 });
    try {
      await getData().restoreRecords(plan.records, (done, total) => setStep({ at: 'restoring', done, total }));
      setStep({ at: 'done', plan });
      await lib.reload();
    } catch (e) {
      console.error(e);
      setError(describe(e));
      // Part may be in already: checking again shows what is still missing.
      setStep({ at: 'choose' });
    }
  };

  const busy = step.at === 'checking' || step.at === 'restoring';
  const button = 'flex items-center gap-1.5 rounded-md bg-accent px-3 py-1.5 text-[13px] text-paper hover:opacity-90 disabled:opacity-60';
  const plain = 'rounded-md border border-dust bg-surface px-3 py-1.5 text-[13px] hover:border-stone disabled:opacity-60';

  const footer =
    step.at === 'preview' ? (
      <>
        <button type="button" onClick={() => setStep({ at: 'choose' })} className={plain}>
          {t('back')}
        </button>
        {nothingToRestore(step.plan) ? (
          <button type="button" onClick={onClose} className={button}>
            {t('close')}
          </button>
        ) : (
          <button type="button" onClick={() => void restore(step.plan)} className={button}>
            {t('restore')}
          </button>
        )}
      </>
    ) : step.at === 'done' ? (
      <button type="button" onClick={onClose} className={button}>
        {t('close')}
      </button>
    ) : (
      <>
        <button type="button" onClick={onBack} disabled={busy} className={plain}>
          {t('cancel')}
        </button>
        <button type="button" onClick={fromDrive} disabled={busy || !chosen} className={button}>
          {busy && <Loader2 size={14} className="animate-spin" />}
          {t('continue')}
        </button>
      </>
    );

  return (
    <Modal title={t('title')} onClose={step.at === 'done' ? onClose : onBack} busy={busy} footer={footer}>
      {(step.at === 'choose' || step.at === 'checking') && (
        <>
          <p className="text-[13px] text-sage">{t('intro')}</p>
          {backups === null ? (
            <p className="flex items-center gap-2 text-[13px] text-sage">
              <Loader2 size={14} className="animate-spin" /> {t('loading')}
            </p>
          ) : backups.length === 0 ? (
            <p className="text-[13px] text-sage">{listError ? t('cannotList') : t('none')}</p>
          ) : (
            <fieldset className="flex max-h-[40vh] flex-col gap-0.5 overflow-y-auto">
              <legend className="sr-only">{t('choose')}</legend>
              {backups.map((b, k) => (
                <label key={b.folderId} className="flex items-center gap-2 rounded-md px-2 py-1 text-[13.5px] hover:bg-soft">
                  <input type="radio" name="backup" checked={chosen === b.folderId} onChange={() => setChosen(b.folderId)} disabled={busy} />
                  <span className="flex-1">
                    {fullDate(b.createdAt, locale)}
                    {k === 0 && <span className="ml-2 text-[12px] text-sage">{t('newest')}</span>}
                  </span>
                  <a
                    href={storedFolderUrl(b.folderId)}
                    target="_blank"
                    rel="noopener noreferrer"
                    title={t('openInDrive')}
                    aria-label={t('openInDrive')}
                    className="text-stone hover:text-ink"
                  >
                    <OpenExternalIcon size={13} />
                  </a>
                </label>
              ))}
            </fieldset>
          )}
          <label className={`font-ui flex w-fit cursor-pointer items-center gap-1.5 text-[13px] text-accent hover:underline ${busy ? 'pointer-events-none opacity-60' : ''}`}>
            <Upload size={13} /> {t('fromFile')}
            <input
              type="file"
              accept=".json,application/json"
              className="sr-only"
              disabled={busy}
              onChange={(e) => {
                fromFile(e.target.files?.[0]);
                e.target.value = '';
              }}
            />
          </label>
          {step.at === 'checking' && (
            <p className="flex items-center gap-2 text-[13px] text-sage" role="status">
              <Loader2 size={14} className="animate-spin" /> {t('checking')}
            </p>
          )}
        </>
      )}

      {step.at === 'preview' &&
        (nothingToRestore(step.plan) ? (
          <p className="text-[13.5px]">{t('nothing', { from: step.from })}</p>
        ) : (
          <>
            <p className="text-[13.5px]">{t('willAdd', { from: step.from })}</p>
            <Counts plan={step.plan} />
            <p className="text-[12.5px] text-sage">{t('keeps', { count: step.plan.counts.alreadyThere })}</p>
          </>
        ))}

      {step.at === 'restoring' && (
        <p className="flex items-center gap-2 text-[13.5px]" role="status">
          <Loader2 size={14} className="animate-spin" />
          {step.total ? t('progress', { done: step.done, total: step.total }) : t('starting')}
        </p>
      )}

      {step.at === 'done' && (
        <>
          <p className="text-[13.5px]">{t('done')}</p>
          <Counts plan={step.plan} />
          {step.plan.counts.pdfs > 0 && <p className="text-[12.5px] text-sage">{t('pdfsHint', { count: step.plan.counts.pdfs })}</p>}
        </>
      )}

      {error && (
        <p role="alert" className="text-[12.5px] text-danger">
          {error}
        </p>
      )}
    </Modal>
  );
}

function Counts({ plan }: { plan: RestorePlan }) {
  const t = useTranslations('restore');
  const c = plan.counts;
  const rows = (
    [
      ['bibliography', c.bibliography],
      ['source', c.source],
      ['note', c.note],
      ['annotations', c.annotations],
      ['tags', c.tags],
      ['projects', c.projects],
    ] as const
  ).filter(([, n]) => n > 0);
  if (!rows.length) return <p className="text-[13px] text-sage">{t('onlyLinks')}</p>;
  return (
    <ul className="list-disc pl-5 text-[13.5px]">
      {rows.map(([key, n]) => (
        <li key={key}>{t(`count.${key}`, { count: n })}</li>
      ))}
    </ul>
  );
}
