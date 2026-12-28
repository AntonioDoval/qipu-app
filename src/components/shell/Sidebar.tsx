'use client';

// The left sidebar, the same everywhere:
// (On a phone it is the Browse screen: the same parts with room for a finger, max-md:…, without the
// Library line, which has its own button, and without Settings, which is in the header.)
//   Library (the whole library, no filters) · Projects (tree with their items) · Tags (tree) · Trash (with count) · Settings
// Drag and drop (2026-12-17, see components/dnd): items dropped on a project or tag go into it or
// get it (⌥ Option moves them from the project they were shown in); projects and tags dropped on
// another go inside it, or back to the top on their section's heading; items dropped on Trash go
// to the trash (asked twice), and items from the Trash dropped on Library come back. A closed
// project or section opens when a drag rests on it. Projects, tags and the items listed under a
// project can be dragged from here, onto the sidebar or onto the library list.

import { useEffect, useMemo, useState } from 'react';
import { useNavigation } from '@/components/shell/NavigationProvider';
import { useTranslations } from 'next-intl';
import { ChevronRight, LibraryIcon, Plus, ProjectIcon, ProjectOpenIcon, TrashIcon } from '@/components/ui/icons';
import { useLibrary } from '@/components/library/LibraryProvider';
import { useLibraryUI } from '@/components/library/LibraryUIProvider';
import { useToast } from '@/components/ui/Toaster';
import { TagBadge, useTagColor } from '@/components/tags/TagBadge';
import { TagMenu } from '@/components/tags/TagMenu';
import { ProjectMenu } from './ProjectMenu';
import { ConfirmTrash } from '@/components/library/ConfirmTrash';
import { DropZone, DROP_STYLE } from '@/components/dnd/DropZone';
import { startDrag, wantsMove, type DragPayload } from '@/components/dnd/drag';
import { useDropActions } from '@/components/dnd/useDropActions';
import { getData } from '@/data';
import type { Item, Project } from '@/data';
import { authorsShort, foldText } from '@/lib/format';
import { tagAndParents, tagLabel } from '@/lib/tags';
import type { LibraryQuery } from '@/lib/libraryQuery';
import { useStored } from '@/lib/useStored';
import { GettingStarted } from '@/components/onboarding/GettingStarted';
import { DriveStateLine } from '@/components/backup/DriveStateLine';
import { KindIcon } from './KindIcon';
import { SettingsButton } from './SettingsButton';
import { useShell } from './ShellProvider';
import { itemHref } from '@/lib/itemHref';
import { useOpenItemId, useScreen } from './useScreen';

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
  const tDrag = useTranslations('drag');
  const { items, projects, tags, itemProjects, itemTags, reloadProjects, track, itemById } = useLibrary();
  const drops = useDropActions();
  const [trashing, setTrashing] = useState<string[] | null>(null);
  const tagColor = useTagColor();
  const { toast } = useToast();
  const { closeSidebarIfNarrow } = useShell();
  const ui = useLibraryUI();
  const { open, openProjects, toggleSection, toggleProject } = useOpenSections();
  const nav = useNavigation();
  const screen = useScreen();
  const currentId = useOpenItemId();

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

  const go = (href: string) => {
    nav.go(href);
    closeSidebarIfNarrow();
  };
  const showProject = (id: string) => {
    ui.setProject(id);
    go('/library');
  };
  const showTag = (path: string) => {
    ui.pickTag(path);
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
  const inLibrary = screen === '/library';

  // How many items are in the trash. Trashing and restoring reload the library, so recount then.
  const [trashCount, setTrashCount] = useState<number | null>(null);
  useEffect(() => {
    let live = true;
    getData()
      .countTrash()
      .then((n) => live && setTrashCount(n))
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
      await track(getData().createProject({ name, parentId }));
      await reloadProjects();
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

  // What each part of the sidebar takes when something is dropped on it.
  const looseItems = (p: DragPayload) => p.kind === 'items' && !p.trash;
  const onItemsOrProject = (target: Project) => ({
    accept: (p: DragPayload) => looseItems(p) || (p.kind === 'project' && p.id !== target.id),
    effect: (p: DragPayload, e: React.DragEvent) => (p.kind === 'project' || wantsMove(e) ? ('move' as const) : ('copy' as const)),
    onDrop: (p: DragPayload, e: React.DragEvent) => {
      if (p.kind === 'items') void drops.addToProject(target.id, p.ids, wantsMove(e) ? p.projectId : null);
      if (p.kind === 'project') void drops.nestProject(p.id, target.id);
    },
    onLinger: () => !openProjects[target.id] && toggleProject(target.id),
  });

  return (
    <nav aria-label="Qipu" className="flex h-full min-h-0 flex-col bg-cream">
      <div className="min-h-0 flex-1 overflow-y-auto px-2 pb-4 pt-3 max-md:px-4">
        <div className="flex flex-col gap-3">
          <DropZone
            accept={(p) => p.kind === 'items' && p.trash}
            onDrop={(p) => p.kind === 'items' && void drops.restore(p.ids)}
            effect={() => 'move'}
            className={`-mx-1 px-1 max-md:hidden ${DROP_STYLE}`}
          >
            <button
              type="button"
              onClick={showLibrary}
              aria-current={(inLibrary && !ui.trash && isWholeLibrary(ui.query)) || undefined}
              className="-my-0.5 flex items-center gap-1 rounded px-1 py-0.5 text-left font-mono text-[10px] uppercase tracking-wider text-sage hover:text-ink aria-[current]:text-ink"
            >
              <LibraryIcon size={12} />
              {t('library')}
              <span className="ml-1 normal-case text-stone">{items.length}</span>
            </button>
          </DropZone>

          <div data-tour="sidebar">
            <DropZone
              accept={(p) => p.kind === 'project'}
              onDrop={(p) => p.kind === 'project' && void drops.nestProject(p.id, null)}
              onLinger={() => !open.projects && toggleSection('projects')}
              effect={() => 'move'}
              className={DROP_STYLE}
            >
              <SectionHeader
                label={t('projects')}
                open={open.projects}
                onToggle={() => toggleSection('projects')}
                action={{ label: t('newProject'), onClick: () => startProject(null) }}
              />
            </DropZone>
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
                  dropOn={onItemsOrProject}
                  itemsLabel={(count) => tDrag('items', { count })}
                />
              ) : (
                creatingIn !== null && <p className="px-2 py-1 text-[12.5px] italic text-sage">{t('noProjects')}</p>
              ))}
          </div>

          <div data-tour="sidebar">
            <DropZone
              accept={(p) => p.kind === 'tag' && p.path.includes('/')}
              onDrop={(p) => p.kind === 'tag' && void drops.nestTag(p.path, null)}
              onLinger={() => !open.tags && toggleSection('tags')}
              effect={() => 'move'}
              className={DROP_STYLE}
            >
              <SectionHeader label={t('tags')} open={open.tags} onToggle={() => toggleSection('tags')} />
            </DropZone>
            {open.tags &&
              (tagTree.length ? (
                tagTree.map((tg) => (
                  <DropZone
                    key={tg.path}
                    accept={(p) => looseItems(p) || (p.kind === 'tag' && p.path !== tg.path)}
                    onDrop={(p) => {
                      if (p.kind === 'items') void drops.tagItems(tg.path, p.ids);
                      if (p.kind === 'tag') void drops.nestTag(p.path, tg.path);
                    }}
                    effect={(p) => (p.kind === 'tag' ? 'move' : 'copy')}
                    className={`group/tag flex items-center gap-1 py-[2px] pr-1 max-md:min-h-11 max-md:py-0 max-md:pr-0 ${DROP_STYLE}`}
                    style={{ paddingLeft: 8 + tg.depth * 14 }}
                  >
                    <span
                      draggable
                      onDragStart={(e) => startDrag(e, { kind: 'tag', path: tg.path }, `#${tagLabel(tg.path)}`)}
                      className="min-w-0"
                    >
                      <TagBadge
                        path={tg.path}
                        label={tg.path.split('/').pop()}
                        color={tagColor(tg.path)}
                        active={inLibrary && !ui.trash && ui.query.tags.length === 1 && ui.query.tags[0] === tg.path}
                        onClick={() => showTag(tg.path)}
                        size="md"
                        className="max-md:px-3 max-md:py-1.5 max-md:text-[14px]"
                      />
                    </span>
                    <span className="ml-auto font-mono text-[10px] text-stone max-md:pl-2 max-md:text-[12px]">{tg.count}</span>
                    <TagMenu
                      path={tg.path}
                      color={tags.find((x) => x.path.toLowerCase() === tg.path.toLowerCase())?.color ?? null}
                      allPaths={tagTree.map((x) => x.path)}
                      itemCount={tg.count}
                    />
                  </DropZone>
                ))
              ) : (
                <p className="px-2 py-1 text-[12.5px] italic text-sage">{t('noTags')}</p>
              ))}
          </div>
        </div>
      </div>

      <GettingStarted />
      <DropZone
        accept={looseItems}
        onDrop={(p) => p.kind === 'items' && setTrashing(p.ids)}
        effect={() => 'move'}
        className="border-t border-dust px-2 py-1.5 data-[drop-over]:bg-soft max-md:px-4"
      >
        <button
          type="button"
          onClick={showTrash}
          aria-current={(inLibrary && ui.trash) || undefined}
          className="flex w-full items-center gap-1 rounded px-1 py-1 text-left font-mono text-[10px] uppercase tracking-wider text-sage hover:text-ink aria-[current]:bg-soft aria-[current]:text-accent max-md:gap-2 max-md:py-2.5 max-md:text-[12px]"
        >
          <TrashIcon size={12} />
          {t('trash')}
          {trashCount !== null && <span className="ml-auto text-stone">{trashCount}</span>}
          <span aria-hidden className="w-5 shrink-0" />
        </button>
      </DropZone>
      {trashing && (
        <ConfirmTrash
          items={trashing.map((id) => itemById(id)).filter((i): i is Item => !!i)}
          onConfirm={() => drops.trash(trashing)}
          onClose={() => setTrashing(null)}
        />
      )}
      <div data-tour="settings" className="max-md:hidden">
        <DriveStateLine />
        <div className="border-t border-dust p-2">
          <SettingsButton />
        </div>
      </div>
    </nav>
  );
}

const rowClass = 'flex w-full min-w-0 items-center gap-2 rounded-md px-2 py-[3px] text-left font-body text-[12.5px] text-ink hover:bg-sand max-md:min-h-11 max-md:text-[15.5px]';

/** No filter or search on: the library as a whole. */
function isWholeLibrary(q: LibraryQuery): boolean {
  return (
    !q.text &&
    !q.fullText &&
    !q.hiddenKinds.length &&
    !q.hiddenTypes.length &&
    !q.projectId &&
    !q.tags.length &&
    !q.excludedTags.length &&
    !q.keyword &&
    !q.author &&
    q.yearFrom == null &&
    q.yearTo == null &&
    !Object.keys(q.has).length &&
    q.scope !== 'annotations'
  );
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
        className="group flex flex-1 items-center gap-1 px-1 py-0.5 text-left font-mono text-[10px] uppercase tracking-wider text-sage hover:text-ink max-md:min-h-11 max-md:text-[12px]"
      >
        <ChevronRight size={12} className="transition-transform group-aria-expanded:rotate-90" />
        {props.label}
        {props.count !== undefined && <span className="ml-1 normal-case text-stone">{props.count}</span>}
      </button>
      {props.action && (
        <button
          type="button"
          onClick={props.action.onClick}
          aria-label={props.action.label}
          title={props.action.label}
          className="grid h-6 w-6 place-items-center rounded text-stone hover:bg-sand hover:text-ink max-md:size-11"
        >
          <Plus size={14} />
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

function ItemRow(props: { item: Item; current: boolean; onOpen: (href: string) => void; indent: number; projectId: string }) {
  const { item } = props;
  const author = item.kind === 'note' ? '' : authorsShort(item.csl);
  return (
    <button
      type="button"
      draggable
      onDragStart={(e) => startDrag(e, { kind: 'items', ids: [item.id], projectId: props.projectId, trash: false }, item.title)}
      onClick={() => props.onOpen(itemHref(item.id))}
      aria-current={props.current || undefined}
      title={author ? `${item.title} — ${author}` : item.title}
      className={`${rowClass} aria-[current]:bg-soft aria-[current]:text-accent`}
      style={{ paddingLeft: props.indent }}
    >
      <KindIcon kind={item.kind} type={item.type} size={13} />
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
  /** What dropping on a project does (items go in, a project goes inside). */
  dropOn: (target: Project) => Omit<React.ComponentProps<typeof DropZone>, 'children'>;
  itemsLabel: (count: number) => string;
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
            <DropZone {...props.dropOn(p)} className={`group/row flex items-center pr-1 ${DROP_STYLE}`} style={{ paddingLeft: indent }}>
              <button
                type="button"
                onClick={() => props.onToggle(p.id)}
                aria-expanded={isOpen}
                aria-label={p.name}
                className={`group grid h-6 w-5 shrink-0 place-items-center rounded text-stone hover:bg-sand hover:text-ink max-md:h-11 max-md:w-8 ${hasContent ? '' : 'invisible'}`}
              >
                <ChevronRight size={12} className="transition-transform group-aria-expanded:rotate-90" />
              </button>
              <button
                type="button"
                draggable
                onDragStart={(e) => startDrag(e, { kind: 'project', id: p.id }, p.name)}
                onClick={() => props.onShowProject(p.id)}
                aria-current={props.currentProjectId === p.id || undefined}
                className={`${rowClass} aria-[current]:bg-soft aria-[current]:text-accent`}
              >
                {isOpen ? (
                  <ProjectOpenIcon size={14} className="shrink-0 text-sage" aria-hidden />
                ) : (
                  <ProjectIcon size={14} className="shrink-0 text-sage" aria-hidden />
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
                  className="grid h-6 w-6 shrink-0 place-items-center rounded text-stone opacity-0 touch:opacity-100 hover:bg-sand hover:text-ink focus:opacity-100 group-hover/row:opacity-100 max-md:h-11 max-md:w-9"
                >
                  <Plus size={13} />
                </button>
              )}
            </DropZone>
            {props.creatingIn === p.id && props.newProjectInput(indent + 36)}
            {isOpen && (
              <>
                <ProjectTree {...props} parentId={p.id} depth={props.depth + 1} />
                {directItems.map((i) => (
                  <ItemRow
                    key={i.id}
                    item={i}
                    current={i.id === props.currentId}
                    onOpen={props.onGo}
                    indent={indent + 36}
                    projectId={p.id}
                  />
                ))}
              </>
            )}
          </div>
        );
      })}
    </>
  );
}
