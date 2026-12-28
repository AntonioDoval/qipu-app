'use client';

// The bottom of the sidebar: the person's Google picture and first name. Clicking it opens Settings.

import { useEffect, useState } from 'react';
import { useTranslations } from 'next-intl';
import { getData, type Profile } from '@/data';
import { Avatar } from './Avatar';
import { SettingsDialog } from './SettingsDialog';

/** `compact`: only the picture (the phone's header). */
export function SettingsButton({ compact }: { compact?: boolean } = {}) {
  const t = useTranslations('settings');
  const [profile, setProfile] = useState<Profile | null>(null);
  const [open, setOpen] = useState(false);

  useEffect(() => {
    let alive = true;
    getData()
      .getProfile()
      .then((p) => alive && setProfile(p))
      .catch(() => undefined);
    return () => {
      alive = false;
    };
  }, []);

  const name = profile ? displayName(profile) : '';

  return (
    <>
      {open && <SettingsDialog profile={profile} onClose={() => setOpen(false)} />}
      <button
        type="button"
        onClick={() => setOpen(true)}
        aria-haspopup="dialog"
        title={t('open')}
        aria-label={compact ? t('open') : undefined}
        data-tour={compact ? 'settings' : undefined}
        className={compact ? '-mr-1.5 grid size-11 shrink-0 place-items-center rounded-lg' : 'flex w-full min-w-0 items-center font-body gap-2 rounded-md px-2 py-1 text-[13px] text-ink hover:bg-sand'}
      >
        <Avatar name={name} url={profile?.avatarUrl ?? null} size={compact ? 32 : 22} />
        {!compact && <span className="min-w-0 truncate">{profile ? firstName(profile) : t('title')}</span>}
      </button>
    </>
  );
}

/** The name Google gave, or the email's first part when there is none. */
export function displayName(profile: Profile): string {
  return profile.fullName?.trim() || profile.email.split('@')[0] || '';
}

export const firstName = (profile: Profile) => displayName(profile).split(/\s+/)[0];
