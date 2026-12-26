'use client';

// One library on every device (browser library; docs/browser-data-plan.md): brings what the person did
// on their other devices and leaves there what they do here, through the "Sync" folder in Drive
// (data/browser/sync.ts). This decides when:
//   on opening, on coming back to Qipu and once a minute while it is on screen: look for something new;
//   a few seconds after a change: send it, once the files of the new notes are in Drive (otherwise the
//   other device, not finding them, would make them again);
//   never while the person is typing or dragging: what arrives waits for a pause.

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { useTranslations } from 'next-intl';
import { useLibrary } from '@/components/library/LibraryProvider';
import { useToast } from '@/components/ui/Toaster';
import { useUploads } from '@/components/upload/UploadProvider';
import { CompareVersions } from '@/components/note/CompareVersions';
import { getData, StorageNotSetUpError, type KnownDevice } from '@/data';
import { DriveNotConnectedError } from '@/lib/google/driveAuth';
import { backupFiles, backupFolderName } from '@/lib/libraryBackup';
import { useBringTexts } from './useBringTexts';
import { announceLibraryChanged, onLibraryChanged, refreshOpenViews, saveOpenViews } from '@/lib/libraryChanged';
import { BROWSER_LIBRARY } from '@/lib/libraryMode';
import { SAMPLE_MODE } from '@/lib/sampleMode';

const LOOK_EVERY_MS = 60_000;
const AFTER_CHANGE_MS = 5_000;
/** While the person works, not more often than this. */
const BETWEEN_SENDS_MS = 15_000;
/** This long without typing or dragging, something may change on screen. */
const PAUSE_MS = 2_500;
/** The files of new notes get this long to reach Drive before the change is sent anyway. */
const FILES_FIRST_MS = 60_000;
/** After "Drive not connected", wait this long before asking the server again on its own. */
const RETRY_BLOCKED_MS = 5 * 60_000;

const ON = BROWSER_LIBRARY && !SAMPLE_MODE;

export interface DeviceSyncStatus {
  phase: 'waiting' | 'running' | 'done' | 'error' | 'noDrive' | 'noFolder';
  lastRun: Date | null;
  error: string | null;
  /** Another device has a newer Qipu: reload to read what it did. */
  tooNew: boolean;
  /** Another device's changes are arriving: what it is called ('' when it has not said). */
  incoming: string | null;
  /** This device's last change that the others can read in Drive. */
  sentTo: number;
  /** The ones that share the library, this one first (empty before the first look). */
  devices: KnownDevice[];
}

/** 'look': on its own, now and then. 'change': something changed here. 'now': the button. 'leaving': signing out, only send. */
type Why = 'look' | 'change' | 'now' | 'leaving';

interface DeviceSyncApi {
  status: DeviceSyncStatus;
  /** The first look since Qipu opened is over (always true without a library in the browser). */
  looked: boolean;
  /** False when it could not. */
  syncDevices: (why: 'now' | 'leaving') => Promise<boolean>;
  /** The files of notes (DriveSyncProvider) say here whether they are still on their way. */
  filesBusy: React.RefObject<() => boolean>;
  /** Show the two versions of a note changed on two devices, to choose. */
  compare: (versions: { noteId: string; copyId: string }) => void;
  /** What this device is called. */
  nameDevice: (name: string) => void;
  /** Take out a device that is no longer used. Throws when it can't (DeviceNotReadError: it left something not read here). */
  removeDevice: (id: string) => Promise<void>;
}

const DeviceSyncContext = createContext<DeviceSyncApi | null>(null);

export function DeviceSyncProvider({ children }: { children: React.ReactNode }) {
  const lib = useLibrary();
  const { storage } = useUploads();
  const { toast } = useToast();
  const t = useTranslations('sync');
  const [status, setStatus] = useState<DeviceSyncStatus>({ phase: 'waiting', lastRun: null, error: null, tooNew: false, incoming: null, sentTo: 0, devices: [] });
  const [comparing, setComparing] = useState<{ noteId: string; copyId: string } | null>(null);
  const [looked, setLooked] = useState(!ON);
  useBringTexts(ON && looked);
  const filesBusy = useRef<() => boolean>(() => false);
  const running = useRef<Promise<boolean> | null>(null);
  const next = useRef<Promise<boolean> | null>(null);
  const blockedAt = useRef(0);
  const lastLook = useRef(0);
  const lastSend = useRef(0);
  const touchedAt = useRef(0);
  const again = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const paused = () => Date.now() - touchedAt.current > PAUSE_MS;

  /** What this library had, before it joins another device's for the first time. */
  const backUp = async () => {
    const data = getData();
    const now = new Date();
    const taken = (await data.listBackups()).map((b) => b.name);
    await data.writeBackup(`${backupFolderName(now, taken)} ${t('beforeJoining')}`, backupFiles(await data.librarySnapshot(), now));
  };

  const tellCopies = async (copies: { noteId: string; copyId: string }[]) => {
    if (copies.length > 1) return toast(t('bothKeptMany', { count: copies.length }));
    const copy = copies[0] && (await getData().getItem(copies[0].copyId));
    if (copy) toast(t('bothKept', { copy: copy.title }), { label: t('compare'), onClick: () => setComparing(copies[0]) });
  };

  const doRun = async (why: Why): Promise<boolean> => {
    const local = getData().inBrowser;
    if (!local) return true;
    if ((why === 'look' || why === 'change') && blockedAt.current && Date.now() - blockedAt.current < RETRY_BLOCKED_MS) return false;
    const byHand = why === 'now';
    const receive = why !== 'leaving' && (byHand || paused());
    const send = why !== 'look' || !filesBusy.current();
    let changed = false;
    const copies: { noteId: string; copyId: string }[] = [];
    let waiting = !receive && why !== 'leaving';
    let ok = false;
    lastLook.current = Date.now();
    if (send) lastSend.current = Date.now();
    setStatus((s) => ({ ...s, phase: 'running', error: null }));
    try {
      const result = await local.syncDevices({
        receive,
        send,
        onFound: (incoming) => setStatus((s) => ({ ...s, incoming })),
        beforeJoining: backUp,
        beforeMerging: async () => {
          if (!byHand && !paused()) return false;
          await saveOpenViews();
          return true;
        },
        onMerged: (merged) => {
          changed ||= merged.changed;
          copies.push(...merged.copies);
        },
      });
      waiting ||= result.waiting;
      blockedAt.current = 0;
      setStatus((s) => ({
        phase: 'done',
        lastRun: new Date(),
        error: null,
        tooNew: result.tooNew,
        incoming: result.waiting ? s.incoming : null,
        sentTo: Math.max(s.sentTo, result.sentTo),
        devices: result.devices,
      }));
      ok = true;
    } catch (e) {
      const phase = e instanceof StorageNotSetUpError ? 'noFolder' : e instanceof DriveNotConnectedError ? 'noDrive' : 'error';
      if (phase === 'noDrive') blockedAt.current = Date.now();
      if (phase === 'error') console.warn('Qipu could not sync with your other devices:', e);
      setStatus((s) => ({ ...s, phase, incoming: null, error: phase === 'error' ? (e instanceof Error ? e.message : String(e)) : null }));
    }
    if (changed) announceLibraryChanged();
    if (copies.length) await tellCopies(copies).catch(() => undefined);
    // Something waits for a pause in the typing: look again soon.
    const soon = () => {
      clearTimeout(again.current);
      again.current = setTimeout(() => (paused() ? void latest.current('look') : soon()), 1_000);
    };
    if (waiting) soon();
    return ok;
  };

  const alone = async <T,>(work: () => Promise<T>): Promise<T> => (navigator.locks ? ((await navigator.locks.request('qipu-devices', work)) as T) : work());

  /** One at a time, in this tab and in all of them; one more may wait for its turn. */
  const run = (why: Why): Promise<boolean> => {
    if (next.current && (why === 'look' || why === 'change')) return next.current;
    const turn = () => alone(() => doRun(why));
    const before = running.current;
    const mine: Promise<boolean> = (before ? before.then(turn, turn) : turn()).finally(() => {
      if (running.current === mine) running.current = null;
      if (next.current === mine) next.current = null;
    });
    if (before) {
      next.current = mine;
      void before.finally(() => next.current === mine && (next.current = null));
    }
    running.current = mine;
    return mine;
  };
  const latest = useRef(run);
  useEffect(() => {
    latest.current = run;
  });

  const nameDevice = useCallback((name: string) => {
    if (!getData().inBrowser?.nameDevice(name)) return;
    setStatus((s) => ({ ...s, devices: s.devices.map((d) => (d.here ? { ...d, name: name.trim() } : d)) }));
    void latest.current('now');
  }, []);

  const removeDevice = async (id: string) => {
    // What it did, first; and then nobody else writes meanwhile.
    if (!(await run('now'))) throw new Error(t('removeDeviceNoDrive'));
    await alone(async () => getData().inBrowser?.removeDevice(id));
    setStatus((s) => ({ ...s, devices: s.devices.filter((d) => d.id !== id) }));
  };
  const remove = useRef(removeDevice);
  useEffect(() => {
    remove.current = removeDevice;
  });

  // What the person is doing: nothing on screen changes in the middle of it.
  useEffect(() => {
    if (!ON) return;
    const touched = () => (touchedAt.current = Date.now());
    const moved = (e: PointerEvent) => e.buttons && touched();
    const events = ['keydown', 'input', 'compositionupdate', 'pointerdown', 'pointerup'] as const;
    for (const e of events) window.addEventListener(e, touched, true);
    window.addEventListener('pointermove', moved, true);
    return () => {
      for (const e of events) window.removeEventListener(e, touched, true);
      window.removeEventListener('pointermove', moved, true);
    };
  }, []);

  // On opening, and then while Qipu is on screen.
  const ready = ON && lib.status === 'ready';
  const folderId = storage?.folderId;
  useEffect(() => {
    if (!ready || !folderId) return;
    void latest.current('look').finally(() => setLooked(true));
    const look = (after: number) => {
      if (document.visibilityState === 'visible' && Date.now() - lastLook.current > after) void latest.current('look');
    };
    const back = () => look(10_000);
    const timer = setInterval(() => look(LOOK_EVERY_MS - 5_000), 10_000);
    window.addEventListener('focus', back);
    document.addEventListener('visibilitychange', back);
    return () => {
      clearInterval(timer);
      window.removeEventListener('focus', back);
      document.removeEventListener('visibilitychange', back);
    };
  }, [ready, folderId]);
  // No Drive folder yet: there is nowhere to look.
  useEffect(() => {
    if (!ready || storage !== null) return;
    const timer = setTimeout(() => setLooked(true), 0);
    return () => clearTimeout(timer);
  }, [ready, storage]);

  // A few seconds after something changes here.
  const pending = useRef<{ timer: ReturnType<typeof setTimeout>; since: number } | null>(null);
  useEffect(() => {
    if (!ready || !folderId || !looked || pending.current) return;
    const since = Date.now();
    const wait = (ms: number) => {
      pending.current = {
        since,
        timer: setTimeout(() => {
          if (filesBusy.current() && Date.now() - since < FILES_FIRST_MS) return wait(1_000);
          pending.current = null;
          void latest.current('change');
        }, ms),
      };
    };
    wait(Math.max(AFTER_CHANGE_MS, lastSend.current + BETWEEN_SENDS_MS - since));
  }, [ready, folderId, looked, lib.items, lib.annotations, lib.tags, lib.itemTags, lib.annotationTags, lib.projects, lib.itemProjects, lib.links]);
  useEffect(() => {
    // Leaving the screen (a phone may stop Qipu at once): send now what was going to be sent.
    const hide = () => {
      if (document.visibilityState !== 'hidden' || !pending.current) return;
      clearTimeout(pending.current.timer);
      pending.current = null;
      void latest.current('change');
    };
    document.addEventListener('visibilitychange', hide);
    return () => {
      document.removeEventListener('visibilitychange', hide);
      clearTimeout(pending.current?.timer);
      pending.current = null;
      clearTimeout(again.current);
    };
  }, []);

  // The library changed, by this tab's doing or another's: show it as it is now.
  const reload = lib.reload;
  useEffect(() => {
    if (!ON) return;
    return onLibraryChanged(() => void refreshOpenViews().then(reload));
  }, [reload]);

  const value = useMemo<DeviceSyncApi>(() => ({ status, looked, syncDevices: (why) => latest.current(why), filesBusy, compare: setComparing, nameDevice, removeDevice: (id) => remove.current(id) }), [status, looked, nameDevice]);
  return (
    <DeviceSyncContext.Provider value={value}>
      {children}
      {comparing && <CompareVersions key={comparing.copyId} {...comparing} onClose={() => setComparing(null)} />}
    </DeviceSyncContext.Provider>
  );
}

export function useDeviceSync(): DeviceSyncApi {
  const ctx = useContext(DeviceSyncContext);
  if (!ctx) throw new Error('useDeviceSync must be used inside <DeviceSyncProvider>');
  return ctx;
}
