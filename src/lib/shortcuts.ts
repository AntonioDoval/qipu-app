'use client';

// Panel shortcuts that work on any keyboard layout (letters, matched by physical key):
//   Mac: ⌃⌘S sidebar · ⌃⌘I right panel     Windows/Linux: Ctrl+Alt+S · Ctrl+Alt+I
// Same idea as Finder, Mail and Notes (⌃⌘S shows or hides the sidebar).
// Find in an open item (⌘F / Ctrl+F) replaces the browser's own find; see components/shell/useFind.ts.
// Jump to (⌘O / Ctrl+O, as Obsidian's quick switcher) is handled in lib/jump.ts.

import { useSyncExternalStore } from 'react';

export type ShortcutAction = 'toggleSidebar' | 'togglePanel';

const KEYS: Record<string, ShortcutAction> = { KeyS: 'toggleSidebar', KeyI: 'togglePanel' };

export function shortcutFor(e: KeyboardEvent): ShortcutAction | null {
  const mac = e.metaKey && e.ctrlKey && !e.altKey;
  const other = e.ctrlKey && e.altKey && !e.metaKey;
  if (!mac && !other) return null;
  return KEYS[e.code] ?? null;
}

/** ⌘F on a Mac, Ctrl+F elsewhere (on a Mac, ⌃F moves the cursor and is left alone). */
export function isFindKey(e: Pick<KeyboardEvent, 'code' | 'metaKey' | 'ctrlKey' | 'altKey' | 'shiftKey'>, mac = isMac()): boolean {
  return e.code === 'KeyF' && (mac ? e.metaKey && !e.ctrlKey : e.ctrlKey && !e.metaKey) && !e.altKey && !e.shiftKey;
}

const noSubscribe = () => () => {};
const isMac = () => /Mac|iPhone|iPad/.test(navigator.platform || navigator.userAgent);

/** Labels to show in tooltips and Settings, for this computer. */
export function useShortcutLabels(): Record<ShortcutAction | 'jump' | 'find' | 'newTab', string> {
  const mac = useSyncExternalStore(noSubscribe, isMac, () => true);
  return mac
    ? { toggleSidebar: '⌃⌘S', togglePanel: '⌃⌘I', jump: '⌘O', find: '⌘F', newTab: '⌘↩' }
    : { toggleSidebar: 'Ctrl+Alt+S', togglePanel: 'Ctrl+Alt+I', jump: 'Ctrl+O', find: 'Ctrl+F', newTab: 'Ctrl+Enter' };
}
