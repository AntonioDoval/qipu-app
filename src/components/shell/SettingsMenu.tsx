'use client';

// Settings, opened from the bottom of the sidebar: language, theme (light · dark · system), Sync (Google Drive, with a short status;
// it opens the Sync window), citation style, keyboard shortcuts, sign out, and (for the testing stage) Clear all data.

import { useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { useTranslations } from 'next-intl';
import { DriveIcon, Loader2, LogOut, Settings, TrashIcon } from '@/components/ui/icons';
import { locales, type Locale } from '@/i18n/locales';
import { signOut } from '@/lib/auth';
import { MESSAGES, useLocaleSwitch } from '@/components/i18n/LocaleProvider';
import { useToast } from '@/components/ui/Toaster';
import { useShortcutLabels } from '@/lib/shortcuts';
import { isDriveConnected } from '@/lib/google/driveAuth';
import { useUploads } from '@/components/upload/UploadProvider';
import { useDriveSync } from '@/components/backup/DriveSyncProvider';
import { DriveSyncDialog } from '@/components/backup/DriveSyncDialog';
import { CitationStyleSetting } from '@/components/citation/CitationStyleSetting';
import { ClearDataDialog } from './ClearDataDialog';
import { timeAgo } from '@/lib/format';
import { THEMES } from '@/lib/theme';
import { useThemeChoice } from '@/components/theme/useTheme';

const LANGUAGE_NAMES: Record<Locale, string> = { es: 'Español', en: 'English' };

export function SettingsMenu() {
  const t = useTranslations('settings');
  const tSide = useTranslations('sidebar');
  const { locale, setLocale } = useLocaleSwitch();
  const [theme, setTheme] = useThemeChoice();
  const { toast } = useToast();
  const keys = useShortcutLabels();
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [drive, setDrive] = useState<'checking' | 'connected' | 'not_connected' | 'error'>('checking');
  const uploads = useUploads();
  const backup = useDriveSync();
  const [syncOpen, setSyncOpen] = useState(false);
  const [clearOpen, setClearOpen] = useState(false);
  const b = backup.status;
  const driveMissing = drive === 'not_connected';
  const syncStatus =
    driveMissing || b.phase === 'noDrive'
      ? t('syncNoDrive')
      : b.phase === 'noFolder'
        ? t('syncNoFolder')
        : b.phase === 'error'
          ? t('syncFailed')
          : b.phase === 'running'
            ? t('syncRunning')
            : b.lastRun
              ? t('syncedAgo', { ago: timeAgo(b.lastRun, locale) })
              : '';
  const statusWarns = driveMissing || b.phase === 'noDrive' || b.phase === 'noFolder' || b.phase === 'error';
  const box = useRef<HTMLDivElement>(null);

  // Close when clicking outside or pressing Escape.
  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => {
      if (box.current && !box.current.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false);
    document.addEventListener('mousedown', onDown);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onDown);
      document.removeEventListener('keydown', onKey);
    };
  }, [open]);

  const changeLanguage = (next: Locale) => {
    if (next === locale) return;
    setLocale(next);
    // Confirm in the new language.
    toast(MESSAGES[next].settings.languageChanged);
  };

  const [signingOut, setSigningOut] = useState(false);
  const doSignOut = async () => {
    setSigningOut(true);
    await signOut();
    router.replace('/');
    router.refresh();
  };

  return (
    <div ref={box} className="relative">
      {syncOpen && <DriveSyncDialog onClose={() => setSyncOpen(false)} driveMissing={driveMissing} />}
      {clearOpen && <ClearDataDialog onClose={() => setClearOpen(false)} />}
      <button
        type="button"
        onClick={() => {
          if (!open) {
            // Check Drive each time Settings opens.
            setDrive('checking');
            isDriveConnected()
              .then((ok) => setDrive(ok ? 'connected' : 'not_connected'))
              .catch(() => setDrive('error'));
            void uploads.refreshStorage().catch(() => undefined);
          }
          setOpen((o) => !o);
        }}
        aria-expanded={open}
        className="flex w-full items-center gap-2 rounded-md px-2 py-1 text-[12.5px] text-ink hover:bg-sand"
      >
        <Settings size={15} className="text-sage" />
        {tSide('settings')}
      </button>

      {open && (
        <div
          role="dialog"
          aria-label={t('title')}
          className="absolute bottom-full left-0 z-50 mb-2 w-72 rounded-lg border border-dust bg-surface p-3 shadow-lg"
        >
          <p className="mb-1.5 font-mono text-[10.5px] uppercase tracking-wider text-sage">{t('language')}</p>
          <div className="mb-3 flex gap-1 rounded-md bg-sand p-0.5">
            {locales.map((l) => (
              <button
                key={l}
                type="button"
                onClick={() => changeLanguage(l)}
                aria-pressed={l === locale}
                className="flex-1 rounded px-2 py-1 text-[13px] text-sage aria-pressed:bg-surface aria-pressed:text-ink aria-pressed:shadow-sm"
              >
                {LANGUAGE_NAMES[l]}
              </button>
            ))}
          </div>

          <p className="mb-1.5 font-mono text-[10.5px] uppercase tracking-wider text-sage">{t('theme')}</p>
          <div className="mb-3 flex gap-1 rounded-md bg-sand p-0.5">
            {THEMES.map((th) => (
              <button
                key={th}
                type="button"
                onClick={() => setTheme(th)}
                aria-pressed={th === theme}
                title={th === 'system' ? t('themeSystemHint') : undefined}
                className="flex-1 rounded px-2 py-1 text-[13px] text-sage aria-pressed:bg-surface aria-pressed:text-ink aria-pressed:shadow-sm"
              >
                {t(`themes.${th}`)}
              </button>
            ))}
          </div>

          <p className="mb-1.5 font-mono text-[10.5px] uppercase tracking-wider text-sage">{t('sync')}</p>
          <button
            type="button"
            onClick={() => {
              setOpen(false);
              setSyncOpen(true);
            }}
            className="mb-3 flex w-full items-center gap-2 rounded-md px-1 py-1 text-left text-[13px] hover:bg-softer"
          >
            <DriveIcon size={15} className="shrink-0 text-sage" />
            <span className="text-accent hover:underline">{t('driveLink')}</span>
            <span className={`ml-auto flex min-w-0 items-center gap-1.5 truncate text-[12.5px] ${statusWarns ? 'text-danger' : 'text-sage'}`}>
              {b.phase === 'running' && <Loader2 size={12} className="shrink-0 animate-spin" />}
              {syncStatus}
            </span>
          </button>

          <p className="mb-1.5 font-mono text-[10.5px] uppercase tracking-wider text-sage">{t('citationStyle')}</p>
          <CitationStyleSetting />

          <p className="mb-1.5 font-mono text-[10.5px] uppercase tracking-wider text-sage">{t('shortcuts')}</p>
          <dl className="mb-3 grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 text-[13px]">
            <dt><Kbd>{keys.toggleSidebar}</Kbd></dt>
            <dd>{t('shortcutSidebar')}</dd>
            <dt><Kbd>{keys.togglePanel}</Kbd></dt>
            <dd>{t('shortcutPanel')}</dd>
          </dl>

          <p className="mb-1.5 font-mono text-[10.5px] uppercase tracking-wider text-sage">{t('testing')}</p>
          <button
            type="button"
            onClick={() => {
              setOpen(false);
              setClearOpen(true);
            }}
            className="mb-3 flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-[13px] text-danger hover:bg-softer"
          >
            <TrashIcon size={15} />
            {t('clearAll')}
          </button>

          <button
            type="button"
            onClick={doSignOut}
            disabled={signingOut}
            className="flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-[13px] text-danger hover:bg-softer disabled:opacity-60"
          >
            {signingOut ? <Loader2 size={15} className="animate-spin" /> : <LogOut size={15} />}
            {t('signOut')}
          </button>
        </div>
      )}
    </div>
  );
}

function Kbd({ children }: { children: React.ReactNode }) {
  return (
    <kbd className="rounded border border-b-2 border-dust bg-paper px-1 font-mono text-[11px] text-sage">{children}</kbd>
  );
}
