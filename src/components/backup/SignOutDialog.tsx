'use client';

// Signing out with the library in the browser. First the last changes are saved in Drive; if that
// fails, the dialog says what stays only here and how to fix it. Then the person chooses whether the
// library stays in this browser (as it is) or is erased, which is offered only when Drive has it all.

import { useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { useLocale, useTranslations } from 'next-intl';
import { Loader2 } from '@/components/ui/icons';
import { Modal } from '@/components/ui/Modal';
import { useLibrary } from '@/components/library/LibraryProvider';
import { useUploads } from '@/components/upload/UploadProvider';
import { signOut, signOutAndErase } from '@/lib/auth';
import { sinceWhen } from '@/lib/format';
import { connectDrive } from '@/lib/google/driveAuth';
import { useDeviceSync } from './DeviceSyncProvider';
import { useLibraryBackup } from './LibraryBackupProvider';
import { useScreen } from '@/components/shell/useScreen';

/** Set while the person connects Drive from here, to come back to this dialog. */
const RESUME_KEY = 'qipu.signOutAfterConnect';
const RESUME_WITHIN_MS = 10 * 60_000;

function connectAndResume(screen: string) {
  sessionStorage.setItem(RESUME_KEY, String(Date.now()));
  void connectDrive(screen);
}

export function SignOutDialog({ onClose }: { onClose: () => void }) {
  const t = useTranslations('signOut');
  const tCommon = useTranslations('common');
  const tDrive = useTranslations('driveState');
  const locale = useLocale();
  const router = useRouter();
  const screen = useScreen();
  const lib = useLibrary();
  const uploads = useUploads();
  const { drive, error: driveError, saveToDrive } = useLibraryBackup();
  const [step, setStep] = useState<'saving' | 'missing' | 'choose' | 'leaving'>('saving');
  const [erase, setErase] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const { syncDevices } = useDeviceSync();
  // The backup, and what the person's other devices need to have the last changes.
  const save = async () => setStep((await saveToDrive('leaving')) && (await syncDevices('leaving')) ? 'choose' : 'missing');
  const started = useRef(false);
  useEffect(() => {
    if (started.current) return; // once: these change with every step of the saving
    started.current = true;
    void saveToDrive('leaving')
      .then((ok) => ok && syncDevices('leaving'))
      .then((ok) => setStep(ok ? 'choose' : 'missing'));
  }, [saveToDrive, syncDevices]);

  const leave = async (erasing: boolean) => {
    setStep('leaving');
    setError(null);
    try {
      if (erasing) return await signOutAndErase(); // this and the other Qipu tabs go to the front page
      await signOut();
      router.replace('/');
      router.refresh();
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
      setStep('choose');
    }
  };

  const problem = drive?.problem ?? 'error';
  const since = drive?.since ?? null;
  const fix = {
    noDrive: {
      label: t('connectAndSave'),
      act: () => connectAndResume(screen),
    },
    noFolder: { label: tDrive('chooseFolder'), act: () => (onClose(), uploads.openStorageSetup()) },
    error: { label: tDrive('tryAgain'), act: () => (setStep('saving'), void save()) },
  }[problem];

  const plain = 'rounded-md px-3 py-1.5 text-[13.5px] hover:bg-sand';
  const main = 'flex items-center gap-1.5 rounded-md px-3 py-1.5 text-[13.5px] text-paper hover:opacity-90 disabled:opacity-60';
  const busy = step === 'leaving';
  const bold = (chunks: React.ReactNode) => <b className="font-semibold">{chunks}</b>;

  return (
    <Modal
      title={t(step === 'missing' && since ? 'missingTitle' : 'title')}
      onClose={onClose}
      busy={busy}
      footer={
        <>
          <button type="button" onClick={onClose} disabled={busy} className={`${plain} text-sage`}>
            {tCommon('cancel')}
          </button>
          {step === 'missing' ? (
            <>
              <button type="button" onClick={() => void leave(false)} className={`${plain} text-danger`}>
                {t('anyway')}
              </button>
              <button type="button" onClick={fix.act} className={`${main} bg-accent`}>
                {fix.label}
              </button>
            </>
          ) : (
            <button type="button" onClick={() => void leave(erase)} disabled={step !== 'choose'} className={`${main} ${erase ? 'bg-danger' : 'bg-accent'}`}>
              {busy && <Loader2 size={14} className="animate-spin" />}
              {t(erase ? 'eraseAndSignOut' : 'signOut')}
            </button>
          )}
        </>
      }
    >
      {step === 'saving' ? (
        <p role="status" className="flex items-center gap-2 text-[13.5px] text-sage">
          <Loader2 size={15} className="animate-spin" /> {t('saving')}
        </p>
      ) : step === 'missing' ? (
        <div className="flex flex-col gap-2.5 text-[13.5px] leading-relaxed">
          <p>{since ? t.rich('missing', { what: waiting(lib, since, t), when: sinceWhen(since, locale), b: bold }) : t('cannotCheck')}</p>
          <p className="text-sage">{t(`${problem}Hint`)}</p>
          {problem === 'error' && driveError && <p className="break-words text-[12.5px] text-danger">{driveError}</p>}
        </div>
      ) : (
        <fieldset disabled={busy} className="flex flex-col gap-3 text-[13.5px]">
          <legend className="mb-3">{t('question')}</legend>
          {([false, true] as const).map((value) => (
            <label key={String(value)} className="flex cursor-pointer items-start gap-2.5">
              <input type="radio" name="qipu-erase" checked={erase === value} onChange={() => setErase(value)} className="mt-1 accent-accent" />
              <span className="flex flex-col gap-0.5">
                <span className="font-medium">{t(value ? 'erase' : 'keep')}</span>
                <span className="text-[12.5px] leading-snug text-sage">{t(value ? 'eraseHint' : 'keepHint')}</span>
              </span>
            </label>
          ))}
        </fieldset>
      )}
      {error && (
        <p role="alert" className="text-[13px] text-danger">
          {error}
        </p>
      )}
    </Modal>
  );
}

/** "1 note and 3 highlights": what changed since then, as far as it can be counted ("your last changes" otherwise). */
function waiting(lib: ReturnType<typeof useLibrary>, since: string, t: ReturnType<typeof useTranslations<'signOut'>>): string {
  const from = Date.parse(since);
  const items = lib.items.filter((i) => Date.parse(i.updatedAt) >= from);
  const notes = items.filter((i) => i.kind === 'note').length;
  const others = items.length - notes;
  const highlights = lib.annotations.filter((a) => Date.parse(a.updatedAt) >= from).length;
  const parts = [notes && t('notes', { count: notes }), others && t('references', { count: others }), highlights && t('highlights', { count: highlights })].filter(
    (p): p is string => !!p,
  );
  return parts.length ? new Intl.ListFormat(t('listLocale')).format(parts) : t('lastChanges');
}

/** Back from Google after "Connect and save": the dialog opens again and goes on. */
export function ResumeSignOut() {
  const { drive } = useLibraryBackup();
  const [open, setOpen] = useState(false);
  const known = !!drive;
  useEffect(() => {
    if (!known) return;
    const at = Number(sessionStorage.getItem(RESUME_KEY));
    sessionStorage.removeItem(RESUME_KEY);
    if (!at || Date.now() - at > RESUME_WITHIN_MS) return;
    const timer = setTimeout(() => setOpen(true), 0);
    return () => clearTimeout(timer);
  }, [known]);
  return open ? <SignOutDialog onClose={() => setOpen(false)} /> : null;
}
