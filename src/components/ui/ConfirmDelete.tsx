'use client';

// Every delete asks twice: the dialog says what will go, its button turns into a red
// "Are you sure?" with a second button, and only that one deletes. Same steps as tag and
// project delete, so the user meets one pattern everywhere. Highlights ask once (`once`):
// they are deleted often while reading, and each delete can be undone.

import { useEffect, useState } from 'react';
import { useTranslations } from 'next-intl';
import { Loader2 } from '@/components/ui/icons';
import { Modal } from './Modal';

export function ConfirmDelete(props: {
  title: string;
  /** What will happen (shown from the first step). */
  children?: React.ReactNode;
  /** First button, e.g. "Move to trash". */
  action: string;
  /** Second button, e.g. "Yes, move to trash". Not used with `once`. */
  sure?: string;
  /** Ask only once: the first button deletes. */
  once?: boolean;
  /** Shown in red at the second step. Defaults to "Are you sure?". */
  again?: string;
  /** Does the deleting. A thrown error is shown in the dialog. */
  onConfirm: () => Promise<void> | void;
  onClose: () => void;
}) {
  const t = useTranslations('common');
  const [sure, setSure] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // The second button waits a moment, so a double-click on the first one does not delete.
  const [armed, setArmed] = useState(false);
  useEffect(() => {
    if (!sure) return;
    const timer = setTimeout(() => setArmed(true), 500);
    return () => clearTimeout(timer);
  }, [sure]);
  const confirm = async () => {
    setBusy(true);
    setError(null);
    try {
      await props.onConfirm();
      props.onClose();
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
      setBusy(false);
    }
  };
  const danger = 'flex items-center gap-1.5 rounded-md bg-danger px-3 py-1.5 text-[13.5px] text-paper hover:opacity-90 disabled:opacity-50';
  return (
    <Modal
      title={props.title}
      onClose={props.onClose}
      busy={busy}
      footer={
        <>
          <button type="button" onClick={props.onClose} disabled={busy} className="rounded-md px-3 py-1.5 text-[13.5px] text-sage hover:bg-sand">
            {t('cancel')}
          </button>
          {sure || props.once ? (
            <button type="button" autoFocus disabled={busy || (!armed && !props.once)} onClick={() => void confirm()} className={danger}>
              {busy && <Loader2 size={14} className="animate-spin" />} {props.once ? props.action : props.sure}
            </button>
          ) : (
            <button type="button" autoFocus onClick={() => setSure(true)} className={danger}>
              {props.action}
            </button>
          )}
        </>
      }
    >
      {props.children}
      {sure && <p className="rounded-md bg-cream px-3 py-2 text-[13.5px] font-medium text-danger">{props.again ?? t('areYouSure')}</p>}
      {error && (
        <p role="alert" className="text-[13px] text-danger">
          {error}
        </p>
      )}
    </Modal>
  );
}
