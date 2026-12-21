'use client';

// Reading the whole library for citations between items: it asks first, then covers the site while
// it reads, with a progress bar and the number of citations found, and ends with a summary.

import { useState } from 'react';
import { useTranslations } from 'next-intl';
import { useLibrary } from '@/components/library/LibraryProvider';
import { Modal } from '@/components/ui/Modal';
import { planScan, type ScanProgress } from '@/lib/referenceScan';

export function ReferenceScanDialog({ all, onClose }: { all: boolean; onClose: () => void }) {
  const t = useTranslations('library');
  const tCommon = useTranslations('common');
  const { items, referenceChecks, referenceScan, scanReferences, cancelReferenceScan } = useLibrary();
  const [started, setStarted] = useState(false);
  const [result, setResult] = useState<ScanProgress | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [total] = useState(() => planScan(items, referenceChecks, { all }).length);
  const running = started && !result && !error;
  // A reading that already runs by itself (items just added) has to end first.
  const busyElsewhere = !started && referenceScan != null;

  const start = async () => {
    setStarted(true);
    try {
      const done = await scanReferences({ all });
      if (done) setResult(done);
      else setStarted(false);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    }
  };

  const quiet = 'rounded-md px-3 py-1.5 text-[13.5px] text-sage hover:bg-sand';
  const main = 'rounded-md bg-accent px-3 py-1.5 text-[13.5px] text-paper hover:opacity-90 disabled:opacity-50';
  const progress = referenceScan ?? { done: 0, total, found: 0, failed: 0 };
  const percent = progress.total ? Math.round((progress.done / progress.total) * 100) : 0;

  return (
    <Modal
      title={t('refDialogTitle')}
      onClose={onClose}
      busy={running}
      footer={
        running ? (
          <button type="button" onClick={cancelReferenceScan} className={quiet}>
            {t('refScanStop')}
          </button>
        ) : started ? (
          <button type="button" autoFocus onClick={onClose} className={main}>
            {tCommon('close')}
          </button>
        ) : (
          <>
            <button type="button" onClick={onClose} className={quiet}>
              {tCommon('cancel')}
            </button>
            <button type="button" autoFocus disabled={busyElsewhere || total === 0} onClick={() => void start()} className={main}>
              {t('refScanFind')}
            </button>
          </>
        )
      }
    >
      {!started && (
        <>
          <p className="text-[13.5px]">{t('refDialogAsk', { count: total })}</p>
          {busyElsewhere && <p className="text-[13px] text-sage">{t('refDialogBusy')}</p>}
        </>
      )}
      {running && (
        <div className="flex flex-col gap-2">
          <div role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={percent} aria-label={t('refDialogTitle')} className="h-2 overflow-hidden rounded-full bg-sand">
            <div className="h-full bg-accent transition-[width]" style={{ width: `${percent}%` }} />
          </div>
          <p className="text-[13px] text-sage">{t('refScanRunning', { done: progress.done, total: progress.total })}</p>
          <p className="text-[13.5px] font-medium">{t('refDialogFound', { count: progress.found })}</p>
        </div>
      )}
      {result && (
        <>
          <p className="text-[13.5px] font-medium">{t('refDialogFound', { count: result.found })}</p>
          <p className="text-[13px] text-sage">{t('refDialogRead', { done: result.done, total: result.total })}</p>
          {result.failed > 0 && <p className="text-[13px] text-danger">{t('refDialogFailed', { count: result.failed })}</p>}
        </>
      )}
      {error && (
        <p role="alert" className="text-[13px] text-danger">
          {error}
        </p>
      )}
    </Modal>
  );
}
