'use client';

// Settings → Sync, browser library: the computers and phones that share it, when each last synced,
// the name of this one, and taking out one that is no longer used.

import { useState } from 'react';
import { useLocale, useTranslations } from 'next-intl';
import { ConfirmDelete } from '@/components/ui/ConfirmDelete';
import { Pencil } from '@/components/ui/icons';
import { DeviceNotReadError, type KnownDevice } from '@/data';
import { fullDate, timeAgo } from '@/lib/format';
import { useDeviceSync } from './DeviceSyncProvider';

/** `onAsking`: a dialog is open over Settings, so Escape closes that one only. */
export function DeviceList({ onAsking }: { onAsking: (open: boolean) => void }) {
  const t = useTranslations('sync');
  const locale = useLocale();
  const { status, nameDevice, removeDevice } = useDeviceSync();
  const [naming, setNaming] = useState<string | null>(null);
  const [removing, setRemoving] = useState<KnownDevice | null>(null);
  const nameOf = (d: KnownDevice) => d.name || t('unnamedDevice');
  const ask = (d: KnownDevice | null) => {
    setRemoving(d);
    onAsking(!!d);
  };
  const save = () => {
    if (naming?.trim()) nameDevice(naming);
    setNaming(null);
  };

  if (!status.devices.length) return null;
  return (
    <div className="flex flex-col gap-1.5">
      <h4 id="qipu-devices" className="text-[13px] font-medium">
        {t('devices')}
      </h4>
      <ul aria-labelledby="qipu-devices" className="flex flex-col divide-y divide-sand rounded-lg border border-dust">
        {status.devices.map((d) => (
          <li key={d.id} className="flex min-h-10 flex-wrap items-center gap-x-3 gap-y-1 px-3 py-1.5 text-[13px]">
            {d.here && naming !== null ? (
              <form
                className="flex min-w-0 flex-1 items-center gap-2"
                onSubmit={(e) => {
                  e.preventDefault();
                  save();
                }}
              >
                <input
                  autoFocus
                  value={naming}
                  maxLength={40}
                  onChange={(e) => setNaming(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key !== 'Escape') return;
                    e.stopPropagation();
                    setNaming(null);
                  }}
                  aria-label={t('deviceName')}
                  className="min-w-0 flex-1 rounded-md border border-dust bg-surface px-2 py-1 max-md:text-[16px]"
                />
                <button type="submit" className="rounded-md bg-accent px-3 py-1 text-paper hover:opacity-90">
                  {t('saveName')}
                </button>
              </form>
            ) : (
              <>
                <span className="min-w-0 flex-1 truncate">
                  {nameOf(d)}
                  {d.here && <span className="text-sage"> · {t('thisDevice')}</span>}
                </span>
                {d.here ? (
                  <button type="button" onClick={() => setNaming(d.name)} className="flex items-center gap-1 text-accent hover:underline">
                    <Pencil size={13} /> {t('rename')}
                  </button>
                ) : (
                  <>
                    <span className="text-sage" title={d.last ? fullDate(d.last, locale) : undefined}>
                      {d.last ? timeAgo(d.last, locale) : t('never')}
                    </span>
                    <button type="button" onClick={() => ask(d)} className="text-accent hover:underline" aria-label={t('removeDeviceNamed', { name: nameOf(d) })}>
                      {t('removeDevice')}
                    </button>
                  </>
                )}
              </>
            )}
          </li>
        ))}
      </ul>
      {removing && (
        <ConfirmDelete
          once
          title={t('removeDeviceTitle', { name: nameOf(removing) })}
          action={t('removeDevice')}
          onClose={() => ask(null)}
          onConfirm={async () => {
            try {
              await removeDevice(removing.id);
            } catch (e) {
              throw e instanceof DeviceNotReadError ? new Error(t('removeDeviceNotRead')) : e;
            }
          }}
        >
          <p className="text-[13.5px] leading-snug">{t('removeDeviceText')}</p>
        </ConfirmDelete>
      )}
    </div>
  );
}
