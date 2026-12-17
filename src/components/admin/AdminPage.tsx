'use client';

// /admin (2026-12-17): the developer reads the comments and suggestions sent from Settings → Help
// and suggestions. It asks for the admin password (set once in Supabase, never in this code); the
// password is only kept in this page while it is open.

import { useState } from 'react';
import { useLocale, useTranslations } from 'next-intl';
import { getData, WrongPasswordError, type Feedback } from '@/data';
import { PublicFrame } from '@/components/public/PublicFrame';
import { ConfirmDelete } from '@/components/ui/ConfirmDelete';
import { Loader2, RefreshCw, TrashIcon } from '@/components/ui/icons';

const FIELD = 'w-full rounded-md border border-dust bg-surface px-3 py-1.5 text-[14px] outline-none focus:border-accent2';
const BUTTON = 'flex w-fit items-center gap-1.5 rounded-md bg-accent px-3 py-1.5 text-[13.5px] text-paper hover:opacity-90 disabled:opacity-50';

export function AdminPage() {
  const t = useTranslations('admin');
  const locale = useLocale();
  const [password, setPassword] = useState('');
  const [list, setList] = useState<Feedback[] | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [deleting, setDeleting] = useState<Feedback | null>(null);

  const load = async () => {
    setBusy(true);
    setError(null);
    try {
      setList(await getData().listFeedback(password));
    } catch (e) {
      setList(null);
      setError(e instanceof WrongPasswordError ? t('wrongPassword') : t('failed'));
    } finally {
      setBusy(false);
    }
  };

  const when = (iso: string) => new Date(iso).toLocaleString(locale, { dateStyle: 'long', timeStyle: 'short' });

  return (
    <PublicFrame>
      <div className="flex max-w-[680px] flex-col gap-6 pb-16 pt-10 md:pt-14">
        <h1 className="font-display text-[34px] font-medium leading-tight">{t('title')}</h1>

        {list === null ? (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void load();
            }}
            className="flex max-w-[22rem] flex-col gap-3"
          >
            <label className="flex flex-col gap-1">
              <span className="font-mono text-[10.5px] uppercase tracking-wider text-sage">{t('password')}</span>
              <input
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                autoComplete="current-password"
                autoFocus
                className={FIELD}
              />
            </label>
            {error && (
              <p role="alert" className="text-[13px] text-danger">
                {error}
              </p>
            )}
            <button type="submit" disabled={busy || !password} className={BUTTON}>
              {busy && <Loader2 size={14} className="animate-spin" />} {t('open')}
            </button>
          </form>
        ) : (
          <>
            <div className="flex items-center gap-3">
              <p className="text-[14px] text-sage">{t('count', { count: list.length })}</p>
              <button
                type="button"
                onClick={() => void load()}
                disabled={busy}
                className="ml-auto flex items-center gap-1.5 rounded-md px-2 py-1 text-[13px] text-sage hover:bg-sand hover:text-ink disabled:opacity-50"
              >
                {busy ? <Loader2 size={14} className="animate-spin" /> : <RefreshCw size={14} />} {t('refresh')}
              </button>
            </div>
            {error && (
              <p role="alert" className="text-[13px] text-danger">
                {error}
              </p>
            )}
            <ul className="flex flex-col gap-3">
              {list.map((f) => (
                <li key={f.id} className="flex flex-col gap-2 rounded-lg border border-dust bg-surface px-4 py-3">
                  <div className="flex flex-wrap items-baseline gap-x-3 gap-y-0.5 text-[13px]">
                    <span className="font-medium text-ink">{f.name ?? t('anonymous')}</span>
                    {f.email && (
                      <a href={`mailto:${f.email}`} className="text-accent underline decoration-dust underline-offset-2 hover:decoration-accent">
                        {f.email}
                      </a>
                    )}
                    <span className="text-stone">{when(f.createdAt)}</span>
                    <button
                      type="button"
                      onClick={() => setDeleting(f)}
                      aria-label={t('delete')}
                      title={t('delete')}
                      className="ml-auto grid size-7 place-items-center rounded-md text-sage hover:bg-sand hover:text-danger"
                    >
                      <TrashIcon size={15} />
                    </button>
                  </div>
                  <p className="whitespace-pre-wrap break-words text-[14.5px] leading-relaxed">{f.message}</p>
                </li>
              ))}
            </ul>
          </>
        )}
      </div>

      {deleting && (
        <ConfirmDelete
          title={t('deleteTitle')}
          action={t('delete')}
          sure={t('deleteSure')}
          onClose={() => setDeleting(null)}
          onConfirm={async () => {
            await getData().deleteFeedback(password, deleting.id);
            setList((l) => l?.filter((f) => f.id !== deleting.id) ?? null);
          }}
        >
          <p className="line-clamp-4 whitespace-pre-wrap text-[13.5px] text-sage">{deleting.message}</p>
        </ConfirmDelete>
      )}
    </PublicFrame>
  );
}
