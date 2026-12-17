'use client';

// What a drop does (decided 2026-12-17), each with a short message and Undo:
//   a tag on items → they get the tag · items on a tag → the same
//   items on a project → added to it (⌥ Option: moved there from the project they were shown in)
//   a project on a project → it goes inside (on the Projects heading: back to the top)
//   a tag on a tag → it goes inside ("ayni" on "andes" → "andes/ayni"; on the Tags heading: to the top)
//   items on the Trash → asked twice, then trashed · items from the Trash on Library → restored
// Only what actually changes is undone: items that already had the tag or were already in the
// project are left as they were.

import { useTranslations } from 'next-intl';
import { getData } from '@/data';
import { useLibrary } from '@/components/library/LibraryProvider';
import { useLibraryUI } from '@/components/library/LibraryUIProvider';
import { useToast } from '@/components/ui/Toaster';
import { isTagUnder, tagLabel } from '@/lib/tags';

/** Projects can nest 20 levels deep (as when creating them). */
const MAX_DEPTH = 20;

export function useDropActions() {
  const t = useTranslations('drag');
  const tBatch = useTranslations('batch');
  const tCommon = useTranslations('common');
  const lib = useLibrary();
  const ui = useLibraryUI();
  const { toast } = useToast();
  const undo = (run: () => Promise<unknown>) => ({ label: tCommon('undo'), onClick: () => void attempt(run) });

  async function attempt(run: () => Promise<unknown>) {
    try {
      await lib.track(run());
    } catch (e) {
      toast(e instanceof Error ? e.message : String(e));
    }
  }

  const projectName = (id: string) => lib.projects.find((p) => p.id === id)?.name ?? '';
  const hasNotes = (ids: string[]) => ids.some((id) => lib.itemById(id)?.kind === 'note');
  // Notes' tags live in their text, so tagging one changes the note itself: reload items too.
  const afterTags = (ids: string[]) => (hasNotes(ids) ? lib.reload() : lib.reloadTags());

  function tagItems(path: string, ids: string[]) {
    const has = (id: string) => (lib.facts.tagPathsByItem.get(id) ?? []).some((p) => p.toLowerCase() === path.toLowerCase());
    const fresh = ids.filter((id) => !has(id));
    if (!fresh.length) return toast(t('alreadyTagged', { count: ids.length, tag: tagLabel(path) }));
    return attempt(async () => {
      await getData().addTagToItems(fresh, path);
      await afterTags(fresh);
      toast(
        tBatch('tagged', { tag: tagLabel(path), count: fresh.length }),
        undo(async () => {
          await getData().removeTagFromItems(fresh, path);
          await afterTags(fresh);
        }),
      );
    });
  }

  /**
   * `from`: move rather than add (⌥ Option held while dropping): the items leave the project they
   * were shown in, and its subprojects (the library shows those items too), but not the target.
   */
  function addToProject(projectId: string, ids: string[], from: string | null) {
    const inProject = (id: string, pid: string) => lib.itemProjects.some((r) => r.itemId === id && r.projectId === pid);
    const fresh = ids.filter((id) => !inProject(id, projectId));
    const under = new Set<string>();
    const collect = (pid: string) => {
      under.add(pid);
      for (const c of lib.projects) if (c.parentId === pid && !under.has(c.id)) collect(c.id);
    };
    if (from) collect(from);
    under.delete(projectId);
    const moving = new Set(ids);
    // Which item leaves which project, so Undo can put each one back.
    const leaving = lib.itemProjects.filter((r) => moving.has(r.itemId) && under.has(r.projectId));
    const name = projectName(projectId);
    if (!fresh.length && !leaving.length) return toast(t('alreadyInProject', { count: ids.length, project: name }));
    const byProject = (pairs: typeof leaving) =>
      [...new Set(pairs.map((r) => r.projectId))].map(
        (pid) => [pid, pairs.filter((r) => r.projectId === pid).map((r) => r.itemId)] as const,
      );
    return attempt(async () => {
      if (fresh.length) await getData().addItemsToProject(fresh, projectId);
      for (const [pid, its] of byProject(leaving)) await getData().removeItemsFromProject(its, pid);
      await lib.reloadProjects();
      toast(
        leaving.length
          ? t('movedToProject', { count: ids.length, project: name })
          : tBatch('addedToProject', { count: fresh.length, project: name }),
        undo(async () => {
          if (fresh.length) await getData().removeItemsFromProject(fresh, projectId);
          for (const [pid, its] of byProject(leaving)) await getData().addItemsToProject(its, pid);
          await lib.reloadProjects();
        }),
      );
    });
  }

  /** Put a project inside another (null: at the top). */
  function nestProject(id: string, parentId: string | null) {
    const project = lib.projects.find((p) => p.id === id);
    if (!project || project.parentId === parentId || id === parentId) return;
    const byId = new Map(lib.projects.map((p) => [p.id, p]));
    const ancestors = (pid: string | null): string[] => (pid && byId.has(pid) ? [pid, ...ancestors(byId.get(pid)!.parentId)] : []);
    if (parentId && ancestors(parentId).includes(id)) return toast(t('projectIntoItself'));
    const height = (pid: string): number => 1 + Math.max(0, ...lib.projects.filter((p) => p.parentId === pid).map((p) => height(p.id)));
    if (ancestors(parentId).length + height(id) > MAX_DEPTH) return toast(t('tooDeep'));
    const before = project.parentId;
    return attempt(async () => {
      await getData().updateProject(id, { parentId });
      await lib.reloadProjects();
      toast(
        parentId ? t('projectInside', { name: project.name, parent: projectName(parentId) }) : t('projectTop', { name: project.name }),
        undo(async () => {
          await getData().updateProject(id, { parentId: before });
          await lib.reloadProjects();
        }),
      );
    });
  }

  /** Put a tag (and the tags under it) inside another (null: at the top). Rewrites #tags in notes too. */
  function nestTag(path: string, parent: string | null) {
    if (parent && isTagUnder(parent, path)) return toast(t('tagIntoItself'));
    const leaf = path.split('/').pop()!;
    const next = parent ? `${parent}/${leaf}` : leaf;
    if (next.toLowerCase() === path.toLowerCase()) return;
    return attempt(async () => {
      await getData().renameTag(path, next);
      await lib.reload();
      toast(
        t('tagRenamed', { from: tagLabel(path), to: tagLabel(next) }),
        undo(async () => {
          await getData().renameTag(next, path);
          await lib.reload();
        }),
      );
    });
  }

  /** After the person confirmed (the Trash asks twice). */
  async function trash(ids: string[]) {
    await attempt(async () => {
      await getData().trashItems(ids);
      lib.dropItems(ids);
      void lib.reload();
      toast(
        tBatch('trashed', { count: ids.length }),
        undo(async () => {
          await getData().restoreItems(ids);
          await lib.reload();
        }),
      );
    });
  }

  function restore(ids: string[]) {
    return attempt(async () => {
      await getData().restoreItems(ids);
      await lib.reload();
      if (ui.trash) await ui.showTrash();
      toast(
        t('restoredItems', { count: ids.length }),
        undo(async () => {
          await getData().trashItems(ids);
          await lib.reload();
          if (ui.trash) await ui.showTrash();
        }),
      );
    });
  }

  return { tagItems, addToProject, nestProject, nestTag, trash, restore };
}
