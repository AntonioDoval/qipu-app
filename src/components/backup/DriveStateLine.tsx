'use client';

// Browser library only: whether the work in this browser is in Drive, at the bottom of the sidebar.
// Quiet while all is well; a red box, with the way to fix it, when Qipu cannot save there.

import { useLocale, useTranslations } from 'next-intl';
import { CloudArrivingIcon, CloudOffIcon, CloudSavedIcon, CloudSavingIcon } from '@/components/ui/icons';
import { useUploads } from '@/components/upload/UploadProvider';
import { sinceWhen } from '@/lib/format';
import { connectDrive } from '@/lib/google/driveAuth';
import { useDeviceSync } from './DeviceSyncProvider';
import { useLibraryBackup } from './LibraryBackupProvider';
import { useScreen } from '@/components/shell/useScreen';

/**
 * `only`, on a phone: 'state' is the short line in the header (nothing when there is a problem),
 * 'problem' the red box alone, at the top of the library.
 */
export function DriveStateLine({ only }: { only?: 'state' | 'problem' } = {}) {
  const t = useTranslations('driveState');
  const locale = useLocale();
  const screen = useScreen();
  const uploads = useUploads();
  const { drive, phase, error, saveToDrive } = useLibraryBackup();
  const { incoming } = useDeviceSync().status;
  if (!drive) return null;
  const { since, problem } = drive;

  if (only && (only === 'problem') !== !!problem) return null;
  if (!problem) {
    const arriving = incoming !== null;
    const moving = arriving || !!since;
    const Icon = arriving ? CloudArrivingIcon : since ? CloudSavingIcon : CloudSavedIcon;
    if (only)
      return (
        <span role="status" className="flex items-center gap-1.5 text-[13px]">
          <Icon size={18} className={moving ? 'shrink-0 text-accent' : 'shrink-0 text-sage'} />
          {t(arriving ? 'arrivingShort' : since ? 'savingShort' : 'savedShort')}
        </span>
      );
    return (
      <p role="status" title={arriving ? t('arrivingHint') : since ? t('savingHint') : undefined} className="flex items-center gap-2 border-t border-dust px-4 py-2 text-[12.5px] text-sage">
        <Icon size={15} className={moving ? 'shrink-0 text-accent' : 'shrink-0'} />
        <span className="min-w-0 truncate">{arriving ? (incoming ? t('arriving', { device: incoming }) : t('arrivingUnnamed')) : t(since ? 'saving' : 'saved')}</span>
      </p>
    );
  }

  const fix = {
    noDrive: { label: t('connect'), act: () => void connectDrive(screen) },
    noFolder: { label: t('chooseFolder'), act: uploads.openStorageSetup },
    error: { label: t('tryAgain'), act: () => void saveToDrive('changes') },
  }[problem];
  return (
    <div role="alert" className="m-2 flex flex-col gap-1.5 rounded-lg border border-review-missing-line bg-review-missing px-3 py-2.5 text-[12.5px] text-ink">
      <p className="flex items-center gap-2 text-[13px] font-semibold">
        <CloudOffIcon size={15} className="shrink-0 text-danger" />
        {t(`${problem}Title`)}
      </p>
      <p className="leading-snug">
        {since ? t.rich('onlyHere', { when: sinceWhen(since, locale), b: (chunks) => <b className="font-semibold">{chunks}</b> }) : t('nothingLost')}
      </p>
      {problem === 'error' && error && <p className="break-words text-sage">{error}</p>}
      <button
        type="button"
        onClick={fix.act}
        disabled={phase === 'running'}
        className="mt-1 w-fit rounded-md bg-accent px-3 py-1 text-[13px] text-paper hover:opacity-90 disabled:opacity-60"
      >
        {fix.label}
      </button>
    </div>
  );
}
