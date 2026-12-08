'use client';

// The left sidebar, the same everywhere:
//   search everything · Library (the whole library, no filters) · Projects (tree with their items) · Tags (tree) · Trash (with count) · Settings

import { useEffect, useMemo, useState } from 'react';
import { usePathname, useRouter } from 'next/navigation';
import { useTranslations } from 'next-intl';
import { ChevronRight, Folder, FolderOpen, Hash, Library, Plus, Search, Trash2 } from 'lucide-react';
import { useLibrary } from '@/components/library/LibraryProvider';
import { useLibraryUI } from '@/components/library/LibraryUIProvider';
import { useToast } from '@/components/ui/Toaster';
import { TagBadge, useTagColor } from '@/components/tags/TagBadge';
import { TagMenu } from '@/components/tags/TagMenu';
import { ProjectMenu } from './ProjectMenu';
import { getData } from '@/data';
import type { Item, Project } from '@/data';
import { authorsShort, foldText } from '@/lib/format';
import { tagAndParents, tagLabel } from '@/lib/tags';
import type { LibraryQuery } from '@/lib/libraryQuery';
import { useStored } from '@/lib/useStored';
import { KindIcon } from './KindIcon';
import { SettingsMenu } from './SettingsMenu';
import { useShell } from './ShellProvider';

type Section = 'projects' | 'tags';

const DEFAULT_SECTIONS: Record<Section, boolean> = { projects: true, tags: true };

function useOpenSections() {
  const [open, setOpen] = useStored<Record<Section, boolean>>('qipu.sidebar.sections', DEFAULT_SECTIONS);
  const [openProjects, setOpenProjects] = useStored<Record<string, boolean>>('qipu.sidebar.projects', {});
  return {
    open,
    openProjects,
    toggleSection: (s: Section) => setOpen({ ...open, [s]: !open[s] }),
    toggleProject: (id: string) => setOpenProjects({ ...openProjects, [id]: !openProjects[id] }),
  };
}

export function Sidebar() {
  const t = useTranslations('sidebar');
  const { items, projects, tags, itemProjects, itemTags, reload } = useLibrary();
  const tagColor = useTagColor();
  const { toast } = useToast();
  const { closeSidebarIfNarrow } = useShell();
  const ui = useLibraryUI();
  const { open, openProjects, toggleSection, toggleProject } = useOpenSections();
  const [query, setQuery] = useState('');
  const router = useRouter();
  const pathname = usePathname();
  const currentId = pathname.startsWith('/item/') ? pathname.split('/')[2] : null;

  // Items directly in each project, A–Z.
  const itemsByProject = useMemo(() => {
    const byId = new Map(items.map((i) => [i.id, i]));
    const map = new Map<string, Item[]>();
    for (const { itemId, projectId } of itemProjects) {
      const item = byId.get(itemId);
      if (item) map.set(projectId, [...(map.get(projectId) ?? []), item]);
    }
    for (const list of map.values()) list.sort((a, b) => foldText(a.title).localeCompare(foldText(b.title)));
    return map;
  }, [items, itemProjects]);

  // Every tag path plus its parents ("andes/ayni" also shows "andes"), with item counts.
  const tagTree = useMemo(() => {
    const counts = new Map<string, Set<string>>();
    const pathById = new Map(tags.map((tg) => [tg.id, tg.path]));
    for (const tg of tags) for (const p of tagAndParents(tg.path)) if (!counts.has(p)) counts.set(p, new Set());
    for (const { itemId, tagId } of itemTags) {
      const path = pathById.get(tagId);
      if (path) for (const p of tagAndParents(path)) counts.get(p)?.add(itemId);
    }
    return [...counts.entries()]
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([path, ids]) => ({ path, depth: path.split('/').length - 1, count: ids.size }));
  }, [tags, itemTags]);

  // Search everything: items and notes, projects, tags.
  const results = useMemo(() => {
    const q = foldText(query);
    if (!q) return null;
    const match = (s: string) => foldText(s).includes(q);
    return {
      items: items.filter((i) => match(`${i.title} ${i.creatorsText} ${i.citekey ?? ''}`)).slice(0, 12),
      projects: projects.filter((p) => match(p.name)).slice(0, 6),
      tags: tagTree.filter((tg) => match(tagLabel(tg.path))).slice(0, 6),
    };
  }, [query, items, projects, tagTree]);

  const go = (href: string) => {
    router.push(href);
    closeSidebarIfNarrow();
  };
  const showProject = (id: string) => {
    ui.setProject(id);
    go('/library');
  };
  const showTag = (path: string) => {
    ui.setTag(path);
    go('/library');
  };
  // The whole library: no project, tag, keyword, kind or search, and out of the trash.
  const showLibrary = () => {
    ui.resetAll();
    go('/library');
  };
  const showTrash = () => {
    void ui.showTrash();
    go('/library');
  };
  const inLibrary = pathname === '/library';

  // How many items are in the trash. Trashing and restoring reload the library, so recount then.
  const [trashCount, setTrashCount] = useState<number | null>(null);
  useEffect(() => {
    let live = true;
    getData()
      .listItems({ trash: true })
      .then((list) => live && setTrashCount(list.length))
      .catch(() => live && setTrashCount(null));
    return () => {
      live = false;
    };
  }, [items, ui.trashItems]);

  // New project: undefined = not creating; null = at the top; an id = inside that project.
  const [creatingIn, setCreatingIn] = useState<string | null | undefined>(undefined);
  const startProject = (parentId: string | null) => {
    if (parentId && !openProjects[parentId]) toggleProject(parentId);
    if (!open.projects) toggleSection('projects');
    setCreatingIn(parentId);
  };
  const createProject = async (name: string) => {
    const parentId = creatingIn ?? null;
    setCreatingIn(undefined);
    try {
      await getData().createProject({ name, parentId });
      await reload();
      toast(t('projectCreated', { name }));
    } catch (e) {
      toast(e instanceof Error ? e.message : String(e));
    }
  };
  const newProjectInput = (indent: number) => (
    <NewProjectInput
      indent={indent}
      placeholder={t('projectNamePlaceholder')}
      onCreate={(name) => void createProject(name)}
      onCancel={() => setCreatingIn(undefined)}
    />
  );

  const onSearchKey = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Escape') setQuery('');
    if (e.key !== 'Enter' || !results) return;
    const first = results.items[0];
    if (first) go(`/item/${first.id}`);
    else if (results.projects[0]) showProject(results.projects[0].id);
    else if (results.tags[0]) showTag(results.tags[0].path);
  };

  return (
    <nav aria-label="Qipu" className="flex h-full min-h-0 flex-col bg-cream">
      <div className="p-3 pb-2">
        <label className="flex items-center gap-2 rounded-md border border-dust bg-surface px-2.5 py-1 focus-within:border-accent2">
          <Search size={14} strokeWidth={1.7} className="shrink-0 text-sage" />
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={onSearchKey}
            placeholder={t('search')}
            aria-label={t('search')}
            className="w-full min-w-0 bg-transparent text-[13px] outline-none placeholder:text-stone"
          />
        </label>
      </div>

      <div className="min-h-0 flex-1 overflow-y-auto px-2 pb-4">
        {results ? (
          <div className="flex flex-col gap-3 pt-1">
            {results.items.map((i) => (
              <ItemRow key={i.id} item={i} current={i.id === currentId} onOpen={go} indent={8} />
            ))}
            {results.projects.map((p) => (
              <button key={p.id} type="button" onClick={() => showProject(p.id)} className={rowClass}>
                <Folder size={14} strokeWidth={1.7} className="text-sage" />
                <span className="truncate">{p.name}</span>
              </button>
            ))}
            {results.tags.map((tg) => (
              <button key={tg.path} type="button" onClick={() => showTag(tg.path)} className={rowClass}>
                <Hash size={14} strokeWidth={1.7} className="text-sage" />
                <span className="truncate">{tagLabel(tg.path)}</span>
              </button>
            ))}
            {!results.items.length && !results.projects.length && !results.tags.length && (
              <p className="px-2 text-[12.5px] italic text-sage">—</p>
            )}
          </div>
        ) : (
          <div className="flex flex-col gap-3">
            <button
              type="button"
              onClick={showLibrary}
              aria-current={(inLibrary && !ui.trash && isWholeLibrary(ui.query)) || undefined}
              className="-my-0.5 flex items-center gap-1 rounded px-1 py-0.5 text-left font-mono text-[10px] uppercase tracking-wider text-sage hover:text-ink aria-[current]:text-ink"
            >
              <Library size={12} strokeWidth={1.8} />
              {t('library')}
              <span className="ml-1 normal-case text-stone">{items.length}</span>
            </button>

            <div>
              <SectionHeader
                label={t('projects')}
                open={open.projects}
                onToggle={() => toggleSection('projects')}
                action={{ label: t('newProject'), onClick: () => startProject(null) }}
              />
              {open.projects && creatingIn === null && newProjectInput(22)}
              {open.projects &&
                (projects.length ? (
                  <ProjectTree
                    parentId={null}
                    depth={0}
                    projects={projects}
                    itemsByProject={itemsByProject}
                    openProjects={openProjects}
                    onToggle={toggleProject}
                    onGo={go}
                    onShowProject={showProject}
                    currentProjectId={inLibrary && !ui.trash ? ui.query.projectId : null}
                    currentId={currentId}
                    onAddInside={startProject}
                    addInsideLabel={(name) => t('newSubproject', { name })}
                    creatingIn={creatingIn}
                    newProjectInput={newProjectInput}
                  />
                ) : (
                  creatingIn !== null && <p className="px-2 py-1 text-[12.5px] italic text-sage">{t('noProjects')}</p>
                ))}
            </div>

            <div>
              <SectionHeader label={t('tags')} open={open.tags} onToggle={() => toggleSection('tags')} />
              {open.tags &&
                (tagTree.length ? (
                  tagTree.map((tg) => (
                    <div key={tg.path} className="group/tag flex items-center gap-1 py-[2px] pr-1" style={{ paddingLeft: 8 + tg.depth * 14 }}>
                      <TagBadge
                        path={tg.path}
                        label={tg.path.split('/').pop()}
                        color={tagColor(tg.path)}
                        active={inLibrary && !ui.trash && ui.query.tag === tg.path}
                        onClick={() => showTag(tg.path)}
                        size="md"
                      />
                      <span className="ml-auto font-mono text-[10px] text-stone">{tg.count}</span>
                      <TagMenu
                        path={tg.path}
                        color={tags.find((x) => x.path.toLowerCase() === tg.path.toLowerCase())?.color ?? null}
                        allPaths={tagTree.map((x) => x.path)}
                        itemCount={tg.count}
                      />
                    </div>
                  ))
                ) : (
                  <p className="px-2 py-1 text-[12.5px] italic text-sage">{t('noTags')}</p>
                ))}
            </div>
          </div>
        )}
      </div>

      <div className="border-t border-dust px-2 py-1.5">
        <button
          type="button"
          onClick={showTrash}
          aria-current={(inLibrary && ui.trash) || undefined}
          className="flex w-full items-center gap-1 rounded px-1 py-1 text-left font-mono text-[10px] uppercase tracking-wider text-sage hover:text-ink aria-[current]:bg-soft aria-[current]:text-accent"
        >
          <Trash2 size={12} strokeWidth={1.8} />
          {t('trash')}
          {trashCount !== null && <span className="ml-auto text-stone">{trashCount}</span>}
          <span aria-hidden className="w-5 shrink-0" />
        </button>
      </div>
      <div className="border-t border-dust p-2">
        <SettingsMenu />
      </div>
    </nav>
  );
}

const rowClass =
  'flex w-full min-w-0 items-center gap-2 rounded-md px-2 py-[3px] text-left text-[12.5px] text-ink hover:bg-sand';

/** No filter or search on: the library as a whole. */
function isWholeLibrary(q: LibraryQuery): boolean {
  return !q.text && !q.fullText && q.kind === 'all' && !q.projectId && !q.tag && !q.keyword && !q.has.length;
}

function SectionHeader(props: {
  label: string;
  count?: number;
  open: boolean;
  onToggle: () => void;
  action?: { label: string; onClick: () => void };
}) {
  return (
    <div className="flex items-center">
      <button
        type="button"
        onClick={props.onToggle}
        aria-expanded={props.open}
        className="group flex flex-1 items-center gap-1 px-1 py-0.5 text-left font-mono text-[10px] uppercase tracking-wider text-sage hover:text-ink"
      >
        <ChevronRight size={12} strokeWidth={2} className="transition-transform group-aria-expanded:rotate-90" />
        {props.label}
        {props.count !== undefined && <span className="ml-1 normal-case text-stone">{props.count}</span>}
      </button>
      {props.action && (
        <button
          type="button"
          onClick={props.action.onClick}
          aria-label={props.action.label}
          title={props.action.label}
          className="grid h-6 w-6 place-items-center rounded text-stone hover:bg-sand hover:text-ink"
        >
          <Plus size={14} strokeWidth={1.8} />
        </button>
      )}
    </div>
  );
}

function NewProjectInput(props: { indent: number; placeholder: string; onCreate: (name: string) => void; onCancel: () => void }) {
  const [name, setName] = useState('');
  return (
    <div className="py-0.5 pr-1" style={{ paddingLeft: props.indent }}>
      <input
        autoFocus
        value={name}
        onChange={(e) => setName(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === 'Enter' && name.trim()) props.onCreate(name.trim());
          if (e.key === 'Escape') props.onCancel();
        }}
        onBlur={() => !name.trim() && props.onCancel()}
        placeholder={props.placeholder}
        aria-label={props.placeholder}
        maxLength={200}
        className="w-full rounded-md border border-accent2 bg-surface px-2 py-1 text-[12.5px] outline-none placeholder:text-stone"
      />
    </div>
  );
}

function ItemRow(props: { item: Item; current: boolean; onOpen: (href: string) => void; indent: number }) {
  const { item } = props;
  const author = item.kind === 'note' ? '' : authorsShort(item.csl);
  return (
    <button
      type="button"
      onClick={() => props.onOpen(`/item/${item.id}`)}
      aria-current={props.current || undefined}
      title={author ? `${item.title} — ${author}` : item.title}
      className={`${rowClass} aria-[current]:bg-soft aria-[current]:text-accent`}
      style={{ paddingLeft: props.indent }}
    >
      <KindIcon kind={item.kind} size={13} />
      <span className="truncate">{item.title}</span>
    </button>
  );
}

function ProjectTree(props: {
  parentId: string | null;
  depth: number;
  projects: Project[];
  itemsByProject: Map<string, Item[]>;
  openProjects: Record<string, boolean>;
  onToggle: (id: string) => void;
  onGo: (href: string) => void;
  onShowProject: (id: string) => void;
  currentProjectId: string | null;
  currentId: string | null;
  onAddInside: (id: string) => void;
  addInsideLabel: (name: string) => string;
  creatingIn: string | null | undefined;
  newProjectInput: (indent: number) => React.ReactNode;
}) {
  const children = props.projects.filter((p) => p.parentId === props.parentId);
  return (
    <>
      {children.map((p) => {
        const isOpen = !!props.openProjects[p.id];
        const directItems = props.itemsByProject.get(p.id) ?? [];
        const hasContent = directItems.length > 0 || props.projects.some((c) => c.parentId === p.id);
        const indent = 2 + props.depth * 14;
        return (
          <div key={p.id}>
            <div className="group/row flex items-center pr-1" style={{ paddingLeft: indent }}>
              <button
                type="button"
                onClick={() => props.onToggle(p.id)}
                aria-expanded={isOpen}
                aria-label={p.name}
                className={`group grid h-6 w-5 shrink-0 place-items-center rounded text-stone hover:bg-sand hover:text-ink ${hasContent ? '' : 'invisible'}`}
              >
                <ChevronRight size={12} strokeWidth={2} className="transition-transform group-aria-expanded:rotate-90" />
              </button>
              <button
                type="button"
                onClick={() => props.onShowProject(p.id)}
                aria-current={props.currentProjectId === p.id || undefined}
                className={`${rowClass} aria-[current]:bg-soft aria-[current]:text-accent`}
              >
                {isOpen ? (
                  <FolderOpen size={14} strokeWidth={1.7} className="shrink-0 text-sage" aria-hidden />
                ) : (
                  <Folder size={14} strokeWidth={1.7} className="shrink-0 text-sage" aria-hidden />
                )}
                <span className="truncate">{p.name}</span>
              </button>
              <ProjectMenu project={p} itemCount={directItems.length} />
              {props.depth < 19 && (
                <button
                  type="button"
                  onClick={() => props.onAddInside(p.id)}
                  aria-label={props.addInsideLabel(p.name)}
                  title={props.addInsideLabel(p.name)}
                  className="grid h-6 w-6 shrink-0 place-items-center rounded text-stone opacity-0 hover:bg-sand hover:text-ink focus:opacity-100 group-hover/row:opacity-100"
                >
                  <Plus size={13} strokeWidth={1.8} />
                </button>
              )}
            </div>
            {props.creatingIn === p.id && props.newProjectInput(indent + 36)}
            {isOpen && (
              <>
                <ProjectTree {...props} parentId={p.id} depth={props.depth + 1} />
                {directItems.map((i) => (
                  <ItemRow key={i.id} item={i} current={i.id === props.currentId} onOpen={props.onGo} indent={indent + 36} />
                ))}
              </>
            )}
          </div>
        );
      })}
    </>
  );
}

