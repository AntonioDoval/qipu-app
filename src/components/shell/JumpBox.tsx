'use client';

// "Jump to" (⌘O / Ctrl+O, from every signed-in screen): a box to open any item by typing part of
// its title, authors or citekey, or to run one of a few actions, or to show a project or tag in
// the library. Empty, it lists the recently opened items. ↑/↓ move, Enter opens, ⌘/Ctrl+Enter
// (or ⌘/Ctrl+click) opens an item in a new browser tab, Escape closes. Keyboard only, no button
// (spec §2). What it offers besides items is set in lib/jump.ts (JUMP_SHOWS).

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { usePathname } from 'next/navigation';
import { useNavigation } from '@/components/shell/NavigationProvider';
import { useTranslations } from 'next-intl';
import { getData, type Item, type Profile } from '@/data';
import { useLibrary } from '@/components/library/LibraryProvider';
import { useLibraryUI } from '@/components/library/LibraryUIProvider';
import { useTypeLabel } from '@/components/library/labels';
import { useUploads } from '@/components/upload/UploadProvider';
import { ImportDialog } from '@/components/import/ImportDialog';
import { useNewEmptyNote } from '@/components/note/useNewNote';
import { useNewMatrix } from '@/components/matrix/useNewMatrix';
import { useNewCanvas } from '@/components/canvas/useNewCanvas';
import { Modal } from '@/components/ui/Modal';
import {
  BibliographyIcon,
  CanvasIcon,
  LibraryIcon,
  MatrixIcon,
  NoteIcon,
  ProjectIcon,
  Search,
  Settings,
  SourceIcon,
  TagIcon,
  TrashIcon,
  type QipuIcon,
} from '@/components/ui/icons';
import { authorsShort } from '@/lib/format';
import { isJumpKey, JUMP_SHOWS, jumpItems, labelMatches, nextRecent, recentItems } from '@/lib/jump';
import { useShortcutLabels } from '@/lib/shortcuts';
import { tagAndParents, tagLabel } from '@/lib/tags';
import { KindIcon } from './KindIcon';
import { SettingsDialog } from './SettingsDialog';

const RECENT_KEY = 'qipu.recent';
const MAX_PLACES = 5;

function loadRecent(): string[] {
  try {
    const list: unknown = JSON.parse(localStorage.getItem(RECENT_KEY) ?? '[]');
    return Array.isArray(list) ? list.filter((x): x is string => typeof x === 'string') : [];
  } catch {
    return [];
  }
}

function saveRecent(list: string[]) {
  try {
    localStorage.setItem(RECENT_KEY, JSON.stringify(list));
  } catch {
    // A convenience of this browser only; without storage the box simply starts empty.
  }
}

/** Mounted once in the app frame: the shortcut, the record of opened items, and the box. */
export function JumpBox() {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  const [importing, setImporting] = useState(false);
  const [settings, setSettings] = useState<{ profile: Profile | null } | null>(null);
  const openSettings = useCallback(() => {
    getData()
      .getProfile()
      .then((profile) => setSettings({ profile }))
      .catch(() => setSettings({ profile: null }));
  }, []);

  // Remember each item as it opens (in this browser only, like the reading place).
  useEffect(() => {
    if (!pathname.startsWith('/item/')) return;
    const id = pathname.split('/')[2];
    if (id) saveRecent(nextRecent(loadRecent(), id));
  }, [pathname]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (!isJumpKey(e)) return;
      // Also stops the browser's "Open file" and any editor binding underneath.
      e.preventDefault();
      e.stopPropagation();
      setOpen((o) => !o);
    };
    // Capture: runs before the note editor or a text box can take the key.
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, []);

  return (
    <>
      {open && <JumpDialog onClose={() => setOpen(false)} onImport={() => setImporting(true)} onSettings={openSettings} />}
      {importing && <ImportDialog onClose={() => setImporting(false)} />}
      {settings && <SettingsDialog profile={settings.profile} onClose={() => setSettings(null)} />}
    </>
  );
}

type Group = 'recent' | 'items' | 'projects' | 'tags' | 'actions';
interface Entry {
  key: string;
  group: Group;
  /** Items only: opened in a new browser tab with ⌘/Ctrl. */
  itemId?: string;
  icon: React.ReactNode;
  label: string;
  meta?: string;
  run: () => void;
}

function JumpDialog({ onClose, onImport, onSettings }: { onClose: () => void; onImport: () => void; onSettings: () => void }) {
  const t = useTranslations('jump');
  const tLib = useTranslations('library');
  const nav = useNavigation();
  const lib = useLibrary();
  const ui = useLibraryUI();
  const uploads = useUploads();
  const typeLabel = useTypeLabel();
  const keys = useShortcutLabels();
  const newNote = useNewEmptyNote(tLib('untitledNote'));
  const newMatrix = useNewMatrix();
  const newCanvas = useNewCanvas();
  const [text, setText] = useState('');
  const [active, setActive] = useState(0);
  const [recent] = useState(loadRecent);
  const listRef = useRef<HTMLUListElement>(null);
  // Where the cursor was, to return there when the box closes without opening anything.
  const before = useRef<Element | null>(typeof document === 'undefined' ? null : document.activeElement);

  const close = useCallback(() => {
    onClose();
    const el = before.current;
    if (el instanceof HTMLElement) requestAnimationFrame(() => el.focus({ preventScroll: true }));
  }, [onClose]);

  const itemEntry = useCallback(
    (item: Item, group: Group): Entry => {
      const who = item.kind === 'note' ? '' : authorsShort(item.csl);
      const meta = [typeLabel(item), [who, item.year].filter((x) => x !== '' && x != null).join(', ')].filter(Boolean).join(' · ');
      return {
        key: `${group}:${item.id}`,
        group,
        itemId: item.id,
        icon: <KindIcon kind={item.kind} type={item.type} size={16} />,
        label: item.title || tLib('untitledNote'),
        meta,
        run: () => nav.go(`/item/${item.id}`),
      };
    },
    [nav, typeLabel, tLib],
  );

  const actions = useMemo(() => {
    if (!JUMP_SHOWS.actions) return [];
    const action = (key: string, Icon: QipuIcon, color: string, run: () => void): Entry => ({
      key: `action:${key}`,
      group: 'actions',
      icon: <Icon size={16} aria-hidden className={`shrink-0 ${color}`} />,
      label: t(`actions.${key}`),
      run,
    });
    return [
      action('newNote', NoteIcon, 'text-kind-note', newNote),
      action('newMatrix', MatrixIcon, 'text-kind-note', () => void newMatrix()),
      action('newCanvas', CanvasIcon, 'text-kind-note', () => void newCanvas()),
      action('addSource', SourceIcon, 'text-kind-source', () => uploads.addFiles('source')),
      action('addBibliography', BibliographyIcon, 'text-kind-bibliography', () => uploads.addFiles('bibliography')),
      action('importLibrary', LibraryIcon, 'text-kind-bibliography', onImport),
      action('settings', Settings, 'text-sage', onSettings),
      action('trash', TrashIcon, 'text-sage', () => {
        void ui.showTrash();
        nav.go('/library');
      }),
    ];
  }, [t, newNote, newMatrix, newCanvas, uploads, onImport, onSettings, ui, nav]);

  const entries = useMemo((): Entry[] => {
    if (!text.trim()) {
      return [...recentItems(recent, lib.itemById).map((i) => itemEntry(i, 'recent')), ...actions];
    }
    const found = jumpItems(lib.items, text, recent).map((i) => itemEntry(i, 'items'));
    const places: Entry[] = [];
    if (JUMP_SHOWS.places) {
      const projectById = new Map(lib.projects.map((p) => [p.id, p]));
      const pathOf = (id: string | null): string[] => {
        const p = id ? projectById.get(id) : undefined;
        return p ? [...pathOf(p.parentId), p.name] : [];
      };
      for (const p of lib.projects.filter((p) => !p.archived && labelMatches(p.name, text)).slice(0, MAX_PLACES)) {
        places.push({
          key: `project:${p.id}`,
          group: 'projects',
          icon: <ProjectIcon size={16} aria-hidden className="shrink-0 text-sage" />,
          label: p.name,
          meta: pathOf(p.parentId).join(' / ') || undefined,
          run: () => {
            ui.setProject(p.id);
            nav.go('/library');
          },
        });
      }
      const paths = [...new Set(lib.tags.flatMap((tg) => tagAndParents(tg.path)))].sort();
      for (const path of paths.filter((path) => labelMatches(tagLabel(path), text)).slice(0, MAX_PLACES)) {
        places.push({
          key: `tag:${path}`,
          group: 'tags',
          icon: <TagIcon size={16} aria-hidden className="shrink-0 text-sage" />,
          label: tagLabel(path),
          run: () => {
            ui.pickTag(path);
            nav.go('/library');
          },
        });
      }
    }
    return [...found, ...places, ...actions.filter((a) => labelMatches(a.label, text))];
  }, [text, recent, lib.itemById, lib.items, lib.projects, lib.tags, itemEntry, actions, ui, nav]);

  const index = Math.min(active, Math.max(entries.length - 1, 0));

  // Keep the chosen row in view while moving with the arrows.
  useEffect(() => {
    listRef.current?.querySelector(`[data-index="${index}"]`)?.scrollIntoView({ block: 'nearest' });
  }, [index]);

  const choose = (entry: Entry | undefined, newTab: boolean) => {
    if (!entry) return;
    if (newTab && entry.itemId) {
      window.open(`/item/${entry.itemId}`, '_blank', 'noopener');
      close();
      return;
    }
    onClose();
    entry.run();
  };

  const onKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.nativeEvent.isComposing) return;
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault();
      const n = entries.length;
      if (n) setActive((index + (e.key === 'ArrowDown' ? 1 : n - 1)) % n);
    } else if (e.key === 'Enter') {
      e.preventDefault();
      choose(entries[index], e.metaKey || e.ctrlKey);
    }
  };

  const heading: Record<Group, string> = {
    recent: t('recent'),
    items: t('items'),
    projects: t('projects'),
    tags: t('tags'),
    actions: t('actionsHeading'),
  };
  const activeId = entries[index] ? `jump-${index}` : undefined;

  return (
    <Modal title={t('title')} onClose={close} bare width="max-w-[600px]" layer="z-[95]">
      <div className="flex items-center gap-2 border-b border-dust px-4 py-2.5">
        <Search size={17} className="shrink-0 text-sage" />
        <input
          autoFocus
          value={text}
          onChange={(e) => {
            setText(e.target.value);
            setActive(0);
          }}
          onKeyDown={onKeyDown}
          placeholder={t('placeholder')}
          aria-label={t('placeholder')}
          role="combobox"
          aria-expanded
          aria-controls="jump-list"
          aria-activedescendant={activeId}
          autoComplete="off"
          spellCheck={false}
          className="min-w-0 flex-1 bg-transparent py-1 text-[15px] text-ink outline-none placeholder:text-stone"
        />
      </div>
      <ul ref={listRef} id="jump-list" role="listbox" aria-label={t('title')} className="max-h-[56vh] overflow-y-auto p-1.5">
        {entries.map((entry, i) => (
          <li key={entry.key} role="presentation">
            {(i === 0 || entries[i - 1].group !== entry.group) && (
              <div className="px-2.5 pb-1 pt-2 text-[11.5px] font-medium uppercase tracking-wide text-stone">{heading[entry.group]}</div>
            )}
            <div
              id={`jump-${i}`}
              role="option"
              aria-selected={i === index}
              data-index={i}
              onMouseMove={() => i !== index && setActive(i)}
              onMouseDown={(e) => e.preventDefault()}
              onClick={(e) => choose(entry, e.metaKey || e.ctrlKey)}
              className={`flex cursor-pointer items-center gap-2.5 rounded-md px-2.5 py-1.5 text-[13.5px] ${i === index ? 'bg-softer' : ''}`}
            >
              {entry.icon}
              <span className="min-w-0 flex-1 truncate text-ink">{entry.label}</span>
              {entry.meta && <span className="max-w-[45%] shrink-0 truncate text-[12.5px] text-sage">{entry.meta}</span>}
            </div>
          </li>
        ))}
        {entries.length === 0 && <li className="px-2.5 py-3 text-[13px] italic text-sage">{t(text.trim() ? 'nothing' : 'noRecent')}</li>}
      </ul>
      <div className="flex flex-wrap gap-x-4 gap-y-1 border-t border-dust px-4 py-2 text-[12px] text-sage">
        <span>{t('hintMove')}</span>
        <span>{t('hintOpen')}</span>
        <span>{t('hintNewTab', { keys: keys.newTab })}</span>
        <span>{t('hintClose')}</span>
      </div>
    </Modal>
  );
}
