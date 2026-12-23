'use client';

// The Settings window (decided 2026-12-16), opened from the person's name at the bottom of the
// sidebar: a menu on the left, the chosen section on the right. Sections: Account (with sign out and
// the desktop version, available soon), Language, Theme, Sync (Google Drive, backups and, for the
// testing stage, Clear all data), Citations, Shortcuts, and Help and suggestions (the tour, the user guide and
// a form to send a comment). It always opens on Account.

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { useTranslations } from 'next-intl';
import type { Profile } from '@/data';
import { DesktopIcon, Download, LaptopIcon, Loader2, LogOut, MoonIcon, SunIcon, TrashIcon, type QipuIcon } from '@/components/ui/icons';
import { Modal } from '@/components/ui/Modal';
import { useToast } from '@/components/ui/Toaster';
import { MESSAGES, useLocaleSwitch } from '@/components/i18n/LocaleProvider';
import { useThemeChoice } from '@/components/theme/useTheme';
import { ThemePreview } from '@/components/theme/ThemePreview';
import { useUploads } from '@/components/upload/UploadProvider';
import { useDriveSync } from '@/components/backup/DriveSyncProvider';
import { DriveSyncPanel } from '@/components/backup/DriveSyncPanel';
import { CitationStyleSetting } from '@/components/citation/CitationStyleSetting';
import { isDriveConnected } from '@/lib/google/driveAuth';
import { signOut } from '@/lib/auth';
import { BROWSER_LIBRARY } from '@/lib/libraryMode';
import { SignOutDialog } from '@/components/backup/SignOutDialog';
import { LOCALE_NAMES, locales, type Locale } from '@/i18n/locales';
import { useShortcutLabels } from '@/lib/shortcuts';
import { THEMES, type ThemeChoice } from '@/lib/theme';
import { Avatar } from './Avatar';
import { ClearDataDialog } from './ClearDataDialog';
import { HelpPanel } from './HelpPanel';
import { displayName } from './SettingsButton';

const SECTIONS = ['account', 'language', 'theme', 'sync', 'citations', 'shortcuts', 'help'] as const;
type Section = (typeof SECTIONS)[number];

const THEME_ICONS: Record<ThemeChoice, QipuIcon> = { light: SunIcon, dark: MoonIcon, system: LaptopIcon };

export function SettingsDialog({ profile, onClose }: { profile: Profile | null; onClose: () => void }) {
  const t = useTranslations('settings');
  const uploads = useUploads();
  const backup = useDriveSync();
  const [section, setSection] = useState<Section>('account');
  const [drive, setDrive] = useState<'checking' | 'connected' | 'not_connected' | 'error'>('checking');
  // a dialog open over Settings (Restore, Clear all data): Escape and clicks outside go to it
  const [restoring, setRestoring] = useState(false);
  const [clearing, setClearing] = useState(false);
  const [signingOut, setSigningOut] = useState(false);

  // Check Drive each time Settings opens.
  useEffect(() => {
    isDriveConnected()
      .then((ok) => setDrive(ok ? 'connected' : 'not_connected'))
      .catch(() => setDrive('error'));
    void uploads.refreshStorage().catch(() => undefined);
    // once, when Settings opens
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const driveMissing = drive === 'not_connected';
  const b = backup.status;
  const syncWarns = driveMissing || b.phase === 'noDrive' || b.phase === 'noFolder' || b.phase === 'error';

  return (
    <>
      <Modal title={t('title')} onClose={onClose} busy={restoring || clearing || signingOut} width="max-w-[780px]" bare>
        <div className="flex h-[min(36rem,74vh)] min-h-0 flex-col sm:flex-row">
          <nav
            aria-label={t('title')}
            className="flex shrink-0 gap-0.5 overflow-x-auto border-b border-dust p-2 sm:w-48 sm:flex-col sm:border-b-0 sm:border-r"
          >
            {SECTIONS.map((s) => (
              <button
                key={s}
                type="button"
                onClick={() => setSection(s)}
                aria-current={s === section || undefined}
                className="flex shrink-0 items-center gap-2 rounded-md px-2.5 py-1.5 text-left text-[13.5px] text-ink hover:bg-sand aria-[current]:bg-soft aria-[current]:text-accent"
              >
                {t(`sections.${s}`)}
                {s === 'sync' && syncWarns && (
                  <span title={t('syncNeedsAttention')} className="ml-auto h-2 w-2 shrink-0 rounded-full bg-danger" />
                )}
              </button>
            ))}
          </nav>

          <div className="min-h-0 flex-1 overflow-y-auto px-6 py-5">
            <h3 className="mb-4 font-display text-[17px] font-medium">{t(`sections.${section}`)}</h3>
            {section === 'account' && <AccountPanel profile={profile} onSignOut={() => setSigningOut(true)} />}
            {section === 'language' && <LanguagePanel />}
            {section === 'theme' && <ThemePanel />}
            {section === 'sync' && (
              <>
                <DriveSyncPanel driveMissing={driveMissing} onLeave={onClose} onRestoring={setRestoring} />
                <section aria-labelledby="qipu-testing" className="mt-6 flex flex-col gap-1.5 border-t border-sand pt-4">
                  <h4 id="qipu-testing" className="font-mono text-[10.5px] uppercase tracking-wider text-sage">
                    {t('testing')}
                  </h4>
                  <button
                    type="button"
                    onClick={() => setClearing(true)}
                    className="flex w-fit items-center gap-2 rounded-md px-2 py-1.5 text-[13px] text-danger hover:bg-softer"
                  >
                    <TrashIcon size={15} />
                    {t('clearAll')}
                  </button>
                </section>
              </>
            )}
            {section === 'citations' && (
              <div className="max-w-[26rem]">
                <CitationStyleSetting />
              </div>
            )}
            {section === 'shortcuts' && <ShortcutsPanel />}
            {section === 'help' && <HelpPanel onLeave={onClose} />}
          </div>
        </div>
      </Modal>
      {signingOut && <SignOutDialog onClose={() => setSigningOut(false)} />}
      {clearing && <ClearDataDialog onClose={() => setClearing(false)} />}
    </>
  );
}

function AccountPanel({ profile, onSignOut }: { profile: Profile | null; onSignOut: () => void }) {
  const t = useTranslations('settings');
  const router = useRouter();
  const [signingOut, setSigningOut] = useState(false);
  const doSignOut = async () => {
    setSigningOut(true);
    await signOut();
    router.replace('/');
    router.refresh();
  };
  const name = profile ? displayName(profile) : '';

  return (
    <div className="flex flex-col gap-6">
      <div className="flex items-center gap-4">
        <Avatar name={name} url={profile?.avatarUrl ?? null} size={56} />
        <div className="min-w-0">
          <p className="truncate text-[16px] font-medium">{name}</p>
          {profile && <p className="truncate text-[13px] text-sage">{profile.email}</p>}
          <p className="text-[12.5px] text-stone">{t('signedInWithGoogle')}</p>
        </div>
      </div>

      <button
        type="button"
        onClick={BROWSER_LIBRARY ? onSignOut : doSignOut}
        disabled={signingOut}
        className="flex w-fit items-center gap-2 rounded-md border border-dust bg-surface px-3 py-1.5 text-[13px] text-danger hover:border-stone disabled:opacity-60"
      >
        {signingOut ? <Loader2 size={15} className="animate-spin" /> : <LogOut size={15} />}
        {t('signOut')}
      </button>

      <section aria-labelledby="qipu-desktop" className="flex flex-col gap-2 border-t border-sand pt-5">
        <h4 id="qipu-desktop" className="flex items-center gap-2 text-[14px] font-medium">
          <DesktopIcon size={16} className="text-sage" /> {t('desktopTitle')}
        </h4>
        <p className="text-[13px] text-sage">{t('desktopText')}</p>
        <div className="flex flex-wrap items-center gap-3">
          <button
            type="button"
            disabled
            aria-describedby="qipu-desktop-soon"
            className="flex items-center gap-1.5 rounded-md border border-dust bg-surface px-3 py-1.5 text-[13px] text-ink disabled:cursor-not-allowed disabled:opacity-50"
          >
            <Download size={14} /> {t('desktopDownload')}
          </button>
          <span
            id="qipu-desktop-soon"
            className="rounded-full bg-sand px-2 py-0.5 font-mono text-[10.5px] uppercase tracking-wider text-sage"
          >
            {t('desktopSoon')}
          </span>
        </div>
      </section>
    </div>
  );
}

function LanguagePanel() {
  const { locale, setLocale } = useLocaleSwitch();
  const { toast } = useToast();
  const change = (next: Locale) => {
    if (next === locale) return;
    setLocale(next);
    // Confirm in the new language.
    toast(MESSAGES[next].settings.languageChanged);
  };
  return <Segmented options={locales.map((l) => ({ key: l, label: LOCALE_NAMES[l] }))} value={locale} onChange={change} />;
}

function ThemePanel() {
  const t = useTranslations('settings');
  const [theme, setTheme] = useThemeChoice();
  return (
    <div className="flex flex-col gap-3">
      <Segmented
        options={THEMES.map((th) => ({ key: th, label: t(`themes.${th}`), icon: THEME_ICONS[th] }))}
        value={theme}
        onChange={setTheme}
      />
      <ThemePreview choice={theme} />
      <p className="max-w-[22rem] text-[12.5px] text-sage">{t(theme === 'system' ? 'themeHintSystem' : 'themeHint')}</p>
    </div>
  );
}

function ShortcutsPanel() {
  const t = useTranslations('settings');
  const keys = useShortcutLabels();
  return (
    <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-2 text-[13.5px]">
      <dt>
        <Kbd>{keys.jump}</Kbd>
      </dt>
      <dd>{t('shortcutJump')}</dd>
      <dt>
        <Kbd>{keys.find}</Kbd>
      </dt>
      <dd>{t('shortcutFind')}</dd>
      <dt>
        <Kbd>{keys.toggleSidebar}</Kbd>
      </dt>
      <dd>{t('shortcutSidebar')}</dd>
      <dt>
        <Kbd>{keys.togglePanel}</Kbd>
      </dt>
      <dd>{t('shortcutPanel')}</dd>
    </dl>
  );
}

/** A row of buttons, one pressed (language, theme). */
function Segmented<K extends string>(props: {
  options: { key: K; label: string; icon?: QipuIcon }[];
  value: K;
  onChange: (key: K) => void;
}) {
  return (
    <div className="flex max-w-[22rem] gap-1 rounded-md bg-sand p-0.5">
      {props.options.map((o) => (
        <button
          key={o.key}
          type="button"
          onClick={() => props.onChange(o.key)}
          aria-pressed={o.key === props.value}
          className="flex flex-1 items-center justify-center gap-1.5 rounded px-2 py-1 text-[13px] text-sage aria-pressed:bg-surface aria-pressed:text-ink aria-pressed:shadow-sm"
        >
          {o.icon && <o.icon size={15} aria-hidden />}
          {o.label}
        </button>
      ))}
    </div>
  );
}

function Kbd({ children }: { children: React.ReactNode }) {
  return <kbd className="rounded border border-b-2 border-dust bg-paper px-1 font-mono text-[11px] text-sage">{children}</kbd>;
}
