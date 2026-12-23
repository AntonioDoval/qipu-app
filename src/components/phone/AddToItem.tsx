'use client';

// "+" next to an item's tags and projects in its details, on a phone: choose one or make a new one.
// (On a computer this is done by dragging, or by ticking rows in the library.)

import { useState } from 'react';
import { useTranslations } from 'next-intl';
import { useLibrary } from '@/components/library/LibraryProvider';
import { Plus, ProjectIcon, TagIcon } from '@/components/ui/icons';
import { SearchPick, type PickOption } from '@/components/ui/SearchPick';
import { Sheet } from '@/components/ui/Sheet';
import { useToast } from '@/components/ui/Toaster';
import { getData, type Item } from '@/data';
import { tagLabel, toTagPath } from '@/lib/tags';

function usePicker() {
  const lib = useLibrary();
  const { toast } = useToast();
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const save = async (work: () => Promise<void>) => {
    setBusy(true);
    try {
      await lib.track(work());
      setOpen(false);
    } catch (e) {
      toast(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  };
  return { lib, open, setOpen, busy, save };
}

function PlusButton({ label, onClick }: { label: string; onClick: () => void }) {
  return (
    <button type="button" aria-label={label} onClick={onClick} className="-my-2 -mr-2.5 grid size-11 place-items-center rounded-lg text-accent">
      <Plus size={20} />
    </button>
  );
}

export function AddTag({ item }: { item: Item }) {
  const t = useTranslations('batch');
  const { lib, open, setOpen, busy, save } = usePicker();
  const own = new Set(lib.facts.tagPathsByItem.get(item.id) ?? []);
  const options: PickOption[] = lib.tags.filter((tg) => !own.has(tg.path)).map((tg) => ({ id: tg.path, label: tagLabel(tg.path) }));
  const add = (typed: string) =>
    void save(async () => {
      const path = toTagPath(typed);
      if (!path) return;
      await getData().addTagToItems([item.id], path);
      await lib.reloadTags();
    });
  return (
    <>
      <PlusButton label={t('tag')} onClick={() => setOpen(true)} />
      {open && (
        <Sheet title={t('tag')} onClose={() => setOpen(false)} tall>
          <SearchPick
            options={options}
            placeholder={t('tagSearch')}
            createLabel={(x) => t('createTag', { tag: tagLabel(toTagPath(x) ?? x) })}
            emptyLabel={t('noTags')}
            icon={<TagIcon size={16} />}
            busy={busy}
            onPick={(o) => add(o.id)}
            onCreate={add}
          />
        </Sheet>
      )}
    </>
  );
}

export function AddToProject({ item }: { item: Item }) {
  const t = useTranslations('batch');
  const { lib, open, setOpen, busy, save } = usePicker();
  const own = lib.facts.projectIdsByItem.get(item.id);
  const byId = new Map(lib.projects.map((p) => [p.id, p]));
  const path = (id: string): string => {
    const p = byId.get(id);
    return p ? (p.parentId && byId.has(p.parentId) ? `${path(p.parentId)} / ${p.name}` : p.name) : '';
  };
  const options: PickOption[] = lib.projects.filter((p) => !p.archived && !own?.has(p.id)).map((p) => ({ id: p.id, label: path(p.id) }));
  const add = (id: string | null, name: string) =>
    void save(async () => {
      const projectId = id ?? (await getData().createProject({ name })).id;
      await getData().addItemsToProject([item.id], projectId);
      await lib.reloadProjects();
    });
  return (
    <>
      <PlusButton label={t('project')} onClick={() => setOpen(true)} />
      {open && (
        <Sheet title={t('project')} onClose={() => setOpen(false)} tall>
          <SearchPick
            options={options}
            placeholder={t('projectSearch')}
            createLabel={(x) => t('createProject', { project: x })}
            emptyLabel={t('noProjects')}
            icon={<ProjectIcon size={16} />}
            busy={busy}
            onPick={(o) => add(o.id, o.label)}
            onCreate={(x) => add(null, x)}
          />
        </Sheet>
      )}
    </>
  );
}
