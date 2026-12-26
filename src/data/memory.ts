// An in-memory implementation of QipuData, filled with the sample library.
// Used only for local previews (`npm run preview:sample`) and automatic tests: nothing is saved.
// It follows the same contract as the Supabase version (and a future offline version would).

import { foldText } from '@/lib/format';
import { FIRST_VISIT, type Onboarding } from '@/lib/onboarding';
import { passagesOf } from '@/lib/searchWords';
import { HIGHLIGHT_DEFAULTS } from '@/lib/tokens';
import { parseNoteLinks, parseNoteTags, removeTrailingTag, renameLinks, renameTagInText, unTagInText } from '@/lib/notes';
import { citedKeys, renameCitekey } from '@/lib/pandocCite';
import { noteImageFiles, renameNoteImage } from '@/lib/noteImages';
import { isTagUnder, normalizeTagPath } from '@/lib/tags';
import { citekeyBase, deriveFromCsl, nextCitekey } from './derive';
import type { QipuData } from './repository';
import { storedFileIds } from './links';
import { passagesInBatches } from './pageSearch';
import { SAMPLE_ANCHORS, SAMPLE_ANNOTATIONS, SAMPLE_GOOGLE_DOCS, SAMPLE_ITEMS, SAMPLE_PROJECTS } from './sample';
import {
  ConflictError,
  DataError,
  StorageNotSetUpError,
  WrongPasswordError,
  type Feedback,
  type MarkdownCopy,
  type Annotation,
  type AnnotationDraft,
  type Item,
  type ItemDraft,
  type ItemLink,
  type ItemReference,
  type AuthorMatch,
  type ReferenceCheck,
  type ItemProject,
  type ItemTag,
  type NoteVersion,
  type PaletteSlot,
  type Profile,
  type Project,
  type RecentItem,
  type BackupFile,
  type BackupFolder,
  type PageHit,
  type Tag,
} from './types';

const DAY = 86_400_000;
const iso = (msAgo: number) => new Date(Date.now() - msAgo).toISOString();
let counter = 0;
const newId = () => `mem-${(++counter).toString(36)}-${Math.random().toString(36).slice(2, 8)}`;

export function createMemoryData(options: { sample?: boolean } = { sample: true }): QipuData {
  const profile: Profile = {
    id: 'memory-user',
    email: 'preview@example.com',
    fullName: 'Preview',
    avatarUrl: null,
    locale: 'es',
    palette: HIGHLIGHT_DEFAULTS.map((color) => ({ color, name: null })),
    sourceTypes: [],
    storage: null,
    citationStyle: 'apa',
  };
  let customStyle: string | null = null;
  // The sample library is for trying things out: the tour does not open by itself there (Settings → Help does).
  let onboarding: Onboarding = options.sample ? { ...FIRST_VISIT, tour: true, list: false } : FIRST_VISIT;
  let feedback: Feedback[] = [];
  // Sample mode has no admin password: any non-empty one opens /admin.
  const checkPassword = (password: string) => {
    if (!password) throw new WrongPasswordError();
  };
  const files = new Map<string, Blob>();
  // Markdown copies of notes and pasted texts (the sample's stand-in for Drive), with their text.
  const noteFiles = new Map<string, MarkdownCopy & { content: string }>();
  const withoutText = (f: MarkdownCopy & { content: string }): MarkdownCopy => ({
    fileId: f.fileId,
    kind: f.kind,
    itemId: f.itemId,
    name: f.name,
    hash: f.hash,
    trashed: f.trashed,
    parents: [...f.parents],
  });
  // Labels on stored files (which item each belongs to), as Drive's appProperties.
  const labels = new Map<string, { label: 'pdf' | 'plaintext'; itemId: string }>();
  // Files in the sample's stand-in for Qipu's trash folder, with where they came from.
  const trashFolder = new Map<string, string[]>();
  // The sample's stand-in for Qipu/Backup: one entry per backup, with its files.
  const backups = new Map<string, BackupFolder & { files: BackupFile[] }>();
  let items: Item[] = [];
  let projects: Project[] = [];
  let tags: Tag[] = [];
  let itemTags: ItemTag[] = [];
  let itemProjects: ItemProject[] = [];
  let links: ItemLink[] = [];
  let references: ItemReference[] = [];
  let authorMatches: AuthorMatch[] = [];
  let referenceChecks: ReferenceCheck[] = [];
  let annotations: Annotation[] = [];
  let annotationTags: { annotationId: string; tagId: string }[] = [];
  let noteAnnotations: { itemId: string; annotationId: string }[] = [];
  const versions: NoteVersion[] = [];
  const activity = new Map<string, string>();
  const pages = new Map<string, string[]>();

  // ── helpers ─────────────────────────────────────────────────────────────────
  const get = (id: string) => items.find((i) => i.id === id);

  function build(draft: ItemDraft, createdAt: string): Item {
    const csl = draft.csl ?? {};
    const derived = deriveFromCsl(csl);
    const taken = new Set(items.map((i) => i.citekey).filter((k): k is string => !!k));
    return {
      id: newId(),
      kind: draft.kind,
      type: draft.type,
      title: draft.title.trim(),
      citekey:
        draft.kind !== 'note'
          ? draft.citekey ?? nextCitekey(citekeyBase(csl, draft.title, derived.year), taken)
          : null,
      csl,
      metadata: draft.metadata ?? {},
      body: draft.body ?? null,
      contentSource: draft.contentSource ?? 'none',
      drive: draft.drive ?? null,
      pageCount: draft.pageCount ?? null,
      hasTextLayer: draft.hasTextLayer ?? null,
      anchorItemId: draft.anchorItemId ?? null,
      ...derived,
      revision: 1,
      deletedAt: null,
      createdAt,
      updatedAt: createdAt,
    };
  }

  function touch(item: Item, patch: Partial<Item>): Item {
    const next = { ...item, ...patch, revision: item.revision + 1, updatedAt: new Date().toISOString() };
    if (patch.csl) Object.assign(next, deriveFromCsl(patch.csl));
    items = items.map((i) => (i.id === item.id ? next : i));
    return next;
  }

  function ensureTags(paths: string[]): Tag[] {
    return paths.map((p) => {
      const path = normalizeTagPath(p);
      if (!path) throw new DataError(`"${p}" is not a valid tag.`);
      const found = tags.find((t) => t.path.toLowerCase() === path.toLowerCase());
      if (found) return found;
      const tag = { id: newId(), path, color: null };
      tags = [...tags, tag];
      return tag;
    });
  }

  function syncNote(note: Item) {
    const wanted = ensureTags(parseNoteTags(note.body ?? '')).map((t) => t.id);
    itemTags = [...itemTags.filter((r) => r.itemId !== note.id), ...wanted.map((tagId) => ({ itemId: note.id, tagId }))];
    const live = items.filter((i) => !i.deletedAt && i.id !== note.id);
    const targets = parseNoteLinks(note.body ?? '')
      .map((title) => live.find((i) => foldText(i.title) === foldText(title))?.id)
      .filter((id): id is string => !!id);
    for (const key of citedKeys(note.body ?? '')) {
      const cited = live.find((i) => i.citekey === key);
      if (cited) targets.push(cited.id);
    }
    // An image shown in the note links to the Image source with that file.
    for (const name of noteImageFiles(note.body ?? '')) {
      const shown = live.find((i) => i.contentSource === 'drive_image' && i.drive?.fileName === name);
      if (shown) targets.push(shown.id);
    }
    links = [
      ...links.filter((l) => !(l.fromItemId === note.id && l.origin === 'text')),
      ...[...new Set(targets)].map((toItemId) => ({ fromItemId: note.id, toItemId, origin: 'text' as const })),
    ];
  }

  // ── sample library ──────────────────────────────────────────────────────────
  if (options.sample) {
    const projectIds = new Map<string, string>();
    for (const p of SAMPLE_PROJECTS) {
      const id = newId();
      projectIds.set(p.key, id);
      projects.push({
        id,
        parentId: p.parent ? projectIds.get(p.parent)! : null,
        name: p.name,
        description: null,
        color: p.color,
        archived: false,
        createdAt: iso(60 * DAY),
        updatedAt: iso(60 * DAY),
      });
    }
    const itemIds = new Map<string, string>();
    for (const s of SAMPLE_ITEMS) {
      const item = build(s, iso(s.daysAgo * DAY));
      item.updatedAt = iso((s.modifiedDaysAgo ?? s.daysAgo) * DAY);
      items.push(item);
      itemIds.set(s.key, item.id);
      for (const t of ensureTags(s.tags ?? [])) itemTags.push({ itemId: item.id, tagId: t.id });
      for (const p of s.projects ?? []) itemProjects.push({ itemId: item.id, projectId: projectIds.get(p)! });
      // Sample PDFs with text: the text their made-up pages show, so search finds it.
      if (item.drive?.fileId.startsWith('sample-') && item.hasTextLayer) pages.set(item.id, samplePageTexts(item.drive.fileName ?? 'Sample'));
    }
    for (const [note, target] of Object.entries(SAMPLE_ANCHORS)) {
      const n = items.find((i) => i.id === itemIds.get(note));
      if (n) n.anchorItemId = itemIds.get(target) ?? null;
    }
    for (const n of items.filter((i) => i.kind === 'note')) syncNote(n);
    for (const a of SAMPLE_ANNOTATIONS) {
      const now = iso(5 * DAY);
      annotations.push({
        id: newId(),
        itemId: itemIds.get(a.item)!,
        kind: a.kind,
        color: a.color,
        page: a.page ?? null,
        position: a.position ?? null,
        quote: a.quote ?? null,
        text: a.text ?? null,
        locator: a.locator ?? null,
        originalColor: null,
        pdfRef: null,
        deletedAt: null,
        createdAt: now,
        updatedAt: now,
      });
    }
    activity.set(itemIds.get('malinowski')!, iso(0.05 * DAY));
    activity.set(itemIds.get('rosa')!, iso(0.2 * DAY));
  }

  const newAnnotation = (draft: AnnotationDraft): Annotation => {
    const now = new Date().toISOString();
    return {
      id: newId(),
      itemId: draft.itemId,
      kind: draft.kind,
      color: draft.color,
      page: draft.page ?? null,
      position: draft.position ?? null,
      quote: draft.quote ?? null,
      text: draft.text ?? null,
      locator: draft.locator ?? null,
      originalColor: draft.originalColor ?? null,
      pdfRef: draft.pdfRef ?? null,
      deletedAt: null,
      createdAt: now,
      updatedAt: now,
    };
  };
  const later = <T>(value: T) => Promise.resolve(structuredClone(value));

  // ── the contract ────────────────────────────────────────────────────────────
  const api: QipuData = {
    getProfile: () => later(profile),
    async updatePalette(palette: PaletteSlot[]) {
      profile.palette = palette;
    },
    async addSourceType(label) {
      if (!profile.sourceTypes.some((t) => foldText(t) === foldText(label))) profile.sourceTypes.push(label.trim());
    },
    async setCitationStyle(style, custom) {
      if (custom !== undefined) customStyle = custom;
      if (style === 'custom' && customStyle === null) throw new Error('No uploaded style.');
      profile.citationStyle = style;
    },
    getCustomStyle: () => later(customStyle),
    getOnboarding: () => later(onboarding),
    async saveOnboarding(state) {
      onboarding = structuredClone(state);
    },

    async createStorageFolder(name) {
      profile.storage = { folderId: newId(), folderName: name.trim() || 'Qipu' };
      return structuredClone(profile.storage);
    },
    async storeFile(file, name, opts) {
      if (!profile.storage) throw new StorageNotSetUpError();
      const fileId = newId();
      files.set(fileId, file);
      opts?.onProgress?.(1);
      return { fileId, fileName: name, fileSize: file.size, sha256: null };
    },
    async copyIntoStorage(sourceFileId, name, label) {
      if (!profile.storage) throw new StorageNotSetUpError();
      const blob = files.get(sourceFileId);
      if (!blob) throw new DataError('This file is not in the sample library.');
      const fileId = newId();
      files.set(fileId, blob);
      if (label) labels.set(fileId, { label: label.label, itemId: label.itemId });
      return { fileId, fileName: name, fileSize: blob.size, sha256: null };
    },
    async renameStoredFile(file, name) {
      return { ...file, fileName: name };
    },
    async listMarkdownCopies() {
      if (!profile.storage) throw new StorageNotSetUpError();
      return [...noteFiles.values()].map(withoutText);
    },
    async writeMarkdownCopy(draft, existing) {
      if (!profile.storage) throw new StorageNotSetUpError();
      const before = existing ? noteFiles.get(existing.fileId) : undefined;
      const fileId = before?.fileId ?? newId();
      // Same fingerprint: only the name or place changes (as in Drive, the text is not sent again).
      const content = before && before.hash === draft.hash ? before.content : draft.content;
      const file = { fileId, kind: draft.kind, itemId: draft.itemId, name: draft.name, hash: draft.hash, trashed: draft.trashed, parents: [], content };
      noteFiles.set(fileId, file);
      return withoutText(file);
    },
    async writeBackup(folderName, files) {
      if (!profile.storage) throw new StorageNotSetUpError();
      const folder = { folderId: newId(), name: folderName, createdAt: new Date().toISOString() };
      backups.set(folder.folderId, { ...folder, files: files.map((f) => ({ ...f })) });
      return later(folder);
    },
    async updateBackup(folderId, files) {
      const folder = backups.get(folderId);
      if (folder) folder.files = files.map((f) => ({ ...f }));
    },
    async listBackups() {
      const list = [...backups.values()].map(({ folderId, name, createdAt }) => ({ folderId, name, createdAt }));
      return later(list.sort((a, b) => b.createdAt.localeCompare(a.createdAt)));
    },
    async readBackupFile(folderId, fileName) {
      return later(backups.get(folderId)?.files.find((f) => f.name === fileName)?.content ?? null);
    },
    async trashBackup(folderId) {
      backups.delete(folderId);
    },

    async listTrashFolder() {
      if (!profile.storage) throw new StorageNotSetUpError();
      return [...trashFolder].map(([fileId, from]) => ({ fileId, from }));
    },
    async moveStoredFileToTrash(fileId) {
      if (!profile.storage) throw new StorageNotSetUpError();
      if (!trashFolder.has(fileId)) trashFolder.set(fileId, [profile.storage.folderId]);
    },
    async moveStoredFileOutOfTrash(file) {
      trashFolder.delete(file.fileId);
    },
    async freeCitekey(base) {
      return nextCitekey(base, new Set(items.map((i) => i.citekey).filter((k): k is string => !!k)));
    },
    async storeTextCopy(text, name, opts) {
      if (!profile.storage) throw new StorageNotSetUpError();
      const blob = new Blob([text], { type: 'text/plain;charset=utf-8' });
      const labelled = [...labels].find(([, l]) => l.label === 'plaintext' && l.itemId === opts.itemId)?.[0];
      const fileId = opts.replace?.fileId ?? labelled ?? newId();
      files.set(fileId, blob);
      labels.set(fileId, { label: 'plaintext', itemId: opts.itemId });
      return { fileId, fileName: opts.replace?.fileName ?? name, fileSize: blob.size, sha256: null };
    },
    async listLabelledFiles() {
      const { md5File } = await import('@/lib/md5');
      return Promise.all(
        [...labels].map(async ([fileId, l]) => {
          const blob = files.get(fileId);
          return { fileId, name: fileId, label: l.label, itemId: l.itemId, md5: blob ? await md5File(blob) : null };
        }),
      );
    },
    async labelStoredFile(fileId, label, itemId) {
      labels.set(fileId, { label, itemId });
    },
    async googleDocInfo(fileId) {
      const doc = SAMPLE_GOOGLE_DOCS.find((d) => d.fileId === fileId);
      return doc ? { fileId: doc.fileId, name: doc.name, modifiedTime: doc.modifiedTime } : null;
    },
    async readGoogleDoc(fileId) {
      const doc = SAMPLE_GOOGLE_DOCS.find((d) => d.fileId === fileId);
      if (!doc) throw new DataError('Qipu can no longer open this Google Doc.');
      return { ...doc };
    },
    async saveAsGoogleDoc(_name, word) {
      if (!profile.storage) throw new StorageNotSetUpError();
      // The sample has no Drive to convert it: the Word file is kept, and there is no Doc to open.
      const fileId = newId();
      files.set(fileId, word);
      return { fileId, url: null };
    },
    async googleDocPdf(fileId) {
      const doc = SAMPLE_GOOGLE_DOCS.find((d) => d.fileId === fileId);
      if (!doc) throw new DataError('Qipu can no longer open this Google Doc.');
      return samplePdf(doc.name);
    },
    async trashFolderId() {
      return profile.storage ? 'sample-trash-folder' : null;
    },
    async storedFileMd5(fileId) {
      const blob = files.get(fileId);
      return blob ? (await import('@/lib/md5')).md5File(blob) : null;
    },
    async readFile(file) {
      const blob = files.get(file.fileId) ?? (file.fileId.startsWith('sample-') ? await samplePdf(file.fileName ?? 'Sample') : null);
      if (!blob) throw new DataError('This file is not in the sample library.');
      files.set(file.fileId, blob);
      return blob;
    },

    async readTextCopy(file) {
      const blob = files.get(file.fileId);
      if (!blob) throw new DataError('This file is not in the sample library.');
      return blob.text();
    },

    listItems: (o) => later(items.filter((i) => (o?.trash ? !!i.deletedAt : !i.deletedAt))),
    countTrash: () => later(items.filter((i) => !!i.deletedAt).length),
    getItem: (id) => later(get(id) ?? null),
    async createItem(draft) {
      const item = build(draft, draft.createdAt ?? new Date().toISOString());
      items = [item, ...items];
      if (item.kind === 'note') syncNote(item);
      return structuredClone(item);
    },
    async updateItem(id, patch, expectedRevision) {
      const item = get(id);
      if (!item) throw new DataError('Item not found.');
      if (expectedRevision !== undefined && item.revision !== expectedRevision) throw new ConflictError(id);
      const oldKey = item.citekey;
      const oldImage = item.contentSource === 'drive_image' ? item.drive?.fileName : null;
      const saved = touch(item, patch as Partial<Item>);
      // A renamed image: notes that show it point to its new file name.
      const newImage = saved.drive?.fileName;
      if (oldImage && newImage && oldImage !== newImage) {
        for (const l of links.filter((x) => x.toItemId === id && x.origin === 'text')) {
          const note = get(l.fromItemId);
          if (note?.body) {
            const body = renameNoteImage(note.body, oldImage, newImage);
            if (body !== note.body) syncNote(touch(note, { body }));
          }
        }
      }
      // A new citekey: notes that cite [@old] now cite [@new].
      if (oldKey && saved.citekey && oldKey !== saved.citekey) {
        for (const l of links.filter((x) => x.toItemId === id && x.origin === 'text')) {
          const note = get(l.fromItemId);
          if (note?.body) {
            const body = renameCitekey(note.body, oldKey, saved.citekey);
            if (body !== note.body) syncNote(touch(note, { body }));
          }
        }
      }
      return structuredClone(saved);
    },
    async replacePastedText(id, body, metadata) {
      const item = get(id);
      if (!item || item.contentSource !== 'pasted') throw new DataError('Item not found.');
      return structuredClone(touch(item, { body, metadata }));
    },
    async renameItem(id, title) {
      const item = get(id);
      if (!item) throw new DataError('Item not found.');
      const renamed = touch(item, { title: title.trim() });
      for (const l of links.filter((x) => x.toItemId === id && x.origin === 'text')) {
        const note = get(l.fromItemId);
        if (note?.body) {
          const body = renameLinks(note.body, item.title, renamed.title);
          if (body !== note.body) syncNote(touch(note, { body }));
        }
      }
      return structuredClone(renamed);
    },
    async trashItems(ids) {
      items = items.map((i) => (ids.includes(i.id) ? { ...i, deletedAt: new Date().toISOString() } : i));
    },
    async restoreItems(ids) {
      items = items.map((i) => (ids.includes(i.id) ? { ...i, deletedAt: null } : i));
    },
    async clearLibrary() {
      const stamp = new Date().toISOString();
      const live = items.filter((i) => !i.deletedAt).length;
      items = items.map((i) => (i.deletedAt ? i : { ...i, deletedAt: stamp }));
      const counts = { items: live, projects: projects.length, tags: tags.length };
      projects = [];
      itemProjects = [];
      tags = [];
      itemTags = [];
      annotationTags = [];
      return counts;
    },
    async discardItems(ids) {
      if (!ids.length) return { removed: 0, filesLeft: 0 };
      await api.trashItems(ids);
      return purge(new Set(ids));
    },
    async emptyTrash(onProgress) {
      return purge(null, onProgress);
    },

    async saveNote(id, content, expectedRevision) {
      const note = get(id);
      if (!note || note.kind !== 'note' || note.revision !== expectedRevision) throw new ConflictError(id);
      versions.unshift({ id: newId(), itemId: id, title: note.title, body: note.body, savedAt: note.updatedAt });
      const saved = touch(note, { title: content.title.trim() || 'Untitled', body: content.body });
      syncNote(saved);
      return structuredClone(saved);
    },
    listNoteVersions: (itemId) => later(versions.filter((v) => v.itemId === itemId)),

    listTags: () => later([...tags].sort((a, b) => a.path.localeCompare(b.path))),
    listItemTags: () => later(itemTags),
    async setItemTags(itemId, paths) {
      const wanted = ensureTags(paths).map((t) => t.id);
      itemTags = [...itemTags.filter((r) => r.itemId !== itemId), ...wanted.map((tagId) => ({ itemId, tagId }))];
    },
    async addTagToItems(itemIds, path) {
      const [tag] = ensureTags([path]);
      for (const id of itemIds) {
        const item = get(id);
        if (item?.kind === 'note') {
          if (!parseNoteTags(item.body ?? '').some((t) => t.toLowerCase() === tag.path.toLowerCase())) {
            syncNote(touch(item, { body: `${(item.body ?? '').trimEnd()}\n\n#${tag.path}` }));
          }
        } else if (!itemTags.some((r) => r.itemId === id && r.tagId === tag.id)) {
          itemTags = [...itemTags, { itemId: id, tagId: tag.id }];
        }
      }
    },
    async removeTagFromItems(itemIds, path) {
      const tag = tags.find((t) => t.path.toLowerCase() === path.toLowerCase());
      const ids = new Set(itemIds);
      for (const id of itemIds) {
        const item = get(id);
        if (item?.kind !== 'note' || !item.body) continue;
        const body = removeTrailingTag(item.body, path);
        if (body !== item.body) syncNote(touch(item, { body }));
      }
      if (tag) itemTags = itemTags.filter((r) => !(r.tagId === tag.id && ids.has(r.itemId) && get(r.itemId)?.kind !== 'note'));
    },
    async renameTag(oldPath, newPath) {
      const target = normalizeTagPath(newPath);
      if (!target) throw new DataError(`"${newPath}" is not a valid tag.`);
      tags = tags.map((t) => (isTagUnder(t.path, oldPath) ? { ...t, path: target + t.path.slice(oldPath.length) } : t));
      for (const note of items.filter((i) => i.kind === 'note' && i.body)) {
        const body = renameTagInText(note.body!, oldPath, target);
        if (body !== note.body) syncNote(touch(note, { body }));
      }
    },
    async deleteTag(path) {
      for (const note of items.filter((i) => i.kind === 'note' && i.body)) {
        const body = unTagInText(note.body!, path);
        if (body !== note.body) syncNote(touch(note, { body }));
      }
      const gone = new Set(tags.filter((t) => isTagUnder(t.path, path)).map((t) => t.id));
      tags = tags.filter((t) => !gone.has(t.id));
      itemTags = itemTags.filter((r) => !gone.has(r.tagId));
      annotationTags = annotationTags.filter((r) => !gone.has(r.tagId));
    },
    async setTagColorByPath(path, color) {
      const [tag] = ensureTags([path]);
      tags = tags.map((t) => (t.id === tag.id ? { ...t, color } : t));
      return { ...tag, color };
    },
    async setTagColor(tagId, color) {
      tags = tags.map((t) => (t.id === tagId ? { ...t, color } : t));
    },

    listProjects: () => later([...projects].sort((a, b) => a.name.localeCompare(b.name))),
    async createProject(input) {
      const now = new Date().toISOString();
      const p: Project = {
        id: newId(),
        parentId: input.parentId ?? null,
        name: input.name.trim(),
        description: input.description ?? null,
        color: input.color ?? '#a89b85',
        archived: false,
        createdAt: now,
        updatedAt: now,
      };
      projects = [...projects, p];
      return structuredClone(p);
    },
    async updateProject(id, patch) {
      projects = projects.map((p) => (p.id === id ? { ...p, ...patch, updatedAt: new Date().toISOString() } : p));
      return structuredClone(projects.find((p) => p.id === id)!);
    },
    async deleteProject(id) {
      projects = projects.filter((p) => p.id !== id).map((p) => (p.parentId === id ? { ...p, parentId: null } : p));
      itemProjects = itemProjects.filter((r) => r.projectId !== id);
    },
    listItemProjects: () => later(itemProjects),
    async setItemProjects(itemId, projectIds) {
      itemProjects = [...itemProjects.filter((r) => r.itemId !== itemId), ...projectIds.map((projectId) => ({ itemId, projectId }))];
    },
    async addItemsToProject(itemIds, projectId) {
      for (const itemId of itemIds) {
        if (!itemProjects.some((r) => r.itemId === itemId && r.projectId === projectId)) itemProjects = [...itemProjects, { itemId, projectId }];
      }
    },

    async removeItemsFromProject(itemIds, projectId) {
      const ids = new Set(itemIds);
      itemProjects = itemProjects.filter((r) => !(r.projectId === projectId && ids.has(r.itemId)));
    },

    // ── Author names ──
    listAuthorMatches: () => later(authorMatches),
    async saveAuthorMatches(saved, removed) {
      const same = (x: Pick<AuthorMatch, 'a' | 'b'>) => (y: AuthorMatch) => x.a === y.a && x.b === y.b;
      authorMatches = [...authorMatches.filter((m) => ![...saved, ...removed].some((x) => same(x)(m))), ...saved];
    },

    // ── Citations between items ──
    listReferences: () => later(references),
    listReferenceChecks: () => later(referenceChecks),
    async saveReferences(citingItemId, found, state) {
      const kept = references.filter((r) => r.citingItemId === citingItemId && r.status !== 'auto');
      const decided = new Set(kept.map((r) => r.citedItemId).filter((id): id is string => id != null));
      references = [
        ...references.filter((r) => r.citingItemId !== citingItemId),
        ...kept,
        ...found.filter((f) => f.citedItemId == null || !decided.has(f.citedItemId)).map((f) => ({ ...f, id: newId(), citingItemId, status: 'auto' as const })),
      ];
      referenceChecks = [...referenceChecks.filter((c) => c.itemId !== citingItemId), { itemId: citingItemId, state, checkedAt: new Date().toISOString() }];
    },
    async setReferenceStatus(id, status) {
      references = references.map((r) => (r.id === id ? { ...r, status } : r));
    },
    async decideReference(citingItemId, draft, status) {
      if (!draft.citedItemId) return;
      const same = (r: ItemReference) => r.citingItemId === citingItemId && r.citedItemId === draft.citedItemId;
      if (references.some(same)) references = references.map((r) => (same(r) ? { ...r, status } : r));
      else references = [...references, { ...draft, id: crypto.randomUUID(), citingItemId, status }];
    },
    async clearReferenceChecks(itemIds) {
      const gone = new Set(itemIds);
      referenceChecks = referenceChecks.filter((c) => !gone.has(c.itemId));
    },
    async loadPageTexts(itemId) {
      return [...(pages.get(itemId) ?? [])];
    },

    listLinks: () => later(links),
    async addLink(fromItemId, toItemId) {
      if (!links.some((l) => l.fromItemId === fromItemId && l.toItemId === toItemId && l.origin === 'manual')) {
        links = [...links, { fromItemId, toItemId, origin: 'manual' }];
      }
    },
    async removeLink(fromItemId, toItemId) {
      links = links.filter((l) => !(l.fromItemId === fromItemId && l.toItemId === toItemId && l.origin === 'manual'));
    },

    listAnnotations: (itemId) => later(annotations.filter((a) => !a.deletedAt && (!itemId || a.itemId === itemId))),
    async createAnnotation(draft) {
      const a = newAnnotation(draft);
      annotations = [...annotations, a];
      return structuredClone(a);
    },
    async importAnnotations(itemId, drafts) {
      const known = new Set(annotations.filter((a) => a.itemId === itemId && a.pdfRef).map((a) => a.pdfRef));
      const made = drafts.filter((d) => d.itemId === itemId && d.pdfRef && !known.has(d.pdfRef)).map(newAnnotation);
      annotations = [...annotations, ...made];
      return structuredClone(made);
    },
    async updateAnnotation(id, patch) {
      annotations = annotations.map((a) => (a.id === id ? { ...a, ...patch, updatedAt: new Date().toISOString() } : a));
      return structuredClone(annotations.find((a) => a.id === id)!);
    },
    async deleteAnnotation(id) {
      annotations = annotations.map((a) => (a.id === id ? { ...a, deletedAt: new Date().toISOString() } : a));
    },
    async restoreAnnotation(id) {
      annotations = annotations.map((a) => (a.id === id ? { ...a, deletedAt: null } : a));
    },
    async listAnnotationTags() {
      return structuredClone(annotationTags);
    },
    async setAnnotationTags(annotationId, paths) {
      const wanted = ensureTags(paths).map((t) => t.id);
      annotationTags = [...annotationTags.filter((r) => r.annotationId !== annotationId), ...wanted.map((tagId) => ({ annotationId, tagId }))];
    },
    async attachNoteToAnnotations(itemId, annotationIds) {
      for (const annotationId of annotationIds) {
        if (!noteAnnotations.some((r) => r.itemId === itemId && r.annotationId === annotationId)) {
          noteAnnotations = [...noteAnnotations, { itemId, annotationId }];
        }
      }
      return noteAnnotations.filter((r) => r.itemId === itemId).map((r) => r.annotationId);
    },
    listNoteAnnotations: (itemId) => later(noteAnnotations.filter((r) => r.itemId === itemId).map((r) => r.annotationId)),

    async savePageTexts(itemId, texts) {
      pages.set(itemId, texts);
    },
    async findPages(search, itemIds) {
      const only = itemIds ? new Set(itemIds) : null;
      const live = new Set(items.filter((i) => !i.deletedAt).map((i) => i.id));
      const hits: PageHit[] = [];
      for (const [itemId, texts] of pages) {
        if (!live.has(itemId) || (only && !only.has(itemId))) continue;
        // Like the database (migration 013): the first three matching pages, and how many match.
        const found = texts.flatMap((text, k) => (passagesOf(text, search).length ? [k + 1] : []));
        for (const page of found.slice(0, 3)) hits.push({ itemId, page, pageCount: found.length });
      }
      return later(hits);
    },

    async pagePassages(search, wanted) {
      // Up to five per page, like the database.
      return later(wanted.flatMap((w) => passagesOf(pages.get(w.itemId)?.[w.page - 1] ?? '', search).slice(0, 5).map((snippet) => ({ itemId: w.itemId, page: w.page, snippet }))));
    },

    async searchPages(search, itemIds) {
      return passagesInBatches(api, search, await api.findPages(search, itemIds));
    },

    async librarySnapshot() {
      const kept = new Set(annotations.filter((a) => !a.deletedAt).map((a) => a.id));
      return later(
        structuredClone({
          items,
          annotations: annotations.filter((a) => kept.has(a.id)),
          tags,
          itemTags,
          annotationTags: annotationTags.filter((t) => kept.has(t.annotationId)),
          projects,
          itemProjects,
          links,
          noteAnnotations: noteAnnotations.filter((n) => kept.has(n.annotationId)).map((n) => ({ noteId: n.itemId, annotationId: n.annotationId })),
          sourceTypes: profile.sourceTypes,
          palette: profile.palette,
        }),
      );
    },

    async restoreRecords(r, onProgress) {
      // Like the database: anything already there (same id or same pair) is left as it is.
      const add = <T>(list: T[], rows: T[], key: (x: T) => string): T[] => {
        const have = new Set(list.map(key));
        return [...list, ...structuredClone(rows).filter((x) => !have.has(key(x)))];
      };
      for (const type of r.sourceTypes) await api.addSourceType(type);
      projects = add(projects, r.projects, (p) => p.id);
      tags = add(tags, r.tags, (t) => t.id);
      items = add(items, r.items, (i) => i.id);
      annotations = add(annotations, r.annotations, (a) => a.id);
      itemTags = add(itemTags, r.itemTags, (t) => `${t.itemId}|${t.tagId}`);
      annotationTags = add(annotationTags, r.annotationTags, (t) => `${t.annotationId}|${t.tagId}`);
      itemProjects = add(itemProjects, r.itemProjects, (p) => `${p.itemId}|${p.projectId}`);
      links = add(links, r.links, (l) => `${l.fromItemId}|${l.toItemId}|${l.origin}`);
      noteAnnotations = add(noteAnnotations, r.noteAnnotations.map((n) => ({ itemId: n.noteId, annotationId: n.annotationId })), (n) => `${n.itemId}|${n.annotationId}`);
      const total = [r.projects, r.tags, r.items, r.annotations, r.itemTags, r.annotationTags, r.itemProjects, r.links, r.noteAnnotations].reduce((n, l) => n + l.length, 0);
      onProgress?.(total, total);
    },

    async markOpened(itemId) {
      activity.set(itemId, new Date().toISOString());
    },
    async listRecent(limit = 12) {
      const list: RecentItem[] = [...activity.entries()].map(([itemId, openedAt]) => ({ itemId, openedAt }));
      return list.sort((a, b) => b.openedAt.localeCompare(a.openedAt)).slice(0, limit);
    },

    async sendFeedback(draft) {
      const message = draft.message.trim();
      if (!message) throw new DataError('Could not send the message: it is empty');
      const entry: Feedback = { id: newId(), createdAt: new Date().toISOString(), message, name: draft.name?.trim() || null, email: draft.email?.trim() || null };
      feedback = [entry, ...feedback];
    },
    async listFeedback(password) {
      checkPassword(password);
      return later(feedback);
    },
    async deleteFeedback(password, id) {
      checkPassword(password);
      feedback = feedback.filter((f) => f.id !== id);
    },
  };

  /** Items in the trash (all, or only `only`) leave Qipu for good, with their files. */
  async function purge(only: Set<string> | null, onProgress?: (done: number, total: number) => void) {
    const gone = new Set(items.filter((i) => i.deletedAt && (!only || only.has(i.id))).map((i) => i.id));
    if (!gone.size) return { removed: 0, filesLeft: 0 };
    const inUse = new Set(items.filter((i) => !gone.has(i.id)).flatMap(storedFileIds));
    const todo = items.filter((i) => gone.has(i.id)).flatMap(storedFileIds).filter((id) => !inUse.has(id));
    onProgress?.(0, todo.length);
    for (const [n, fileId] of todo.entries()) {
      onProgress?.(n + 1, todo.length);
      files.delete(fileId);
      labels.delete(fileId);
      trashFolder.delete(fileId);
    }
    for (const [fileId, copy] of noteFiles) if (gone.has(copy.itemId)) noteFiles.delete(fileId);
    const goneAnnotations = new Set(annotations.filter((a) => gone.has(a.itemId)).map((a) => a.id));
    items = items.filter((i) => !gone.has(i.id));
    itemTags = itemTags.filter((x) => !gone.has(x.itemId));
    itemProjects = itemProjects.filter((x) => !gone.has(x.itemId));
    links = links.filter((x) => !gone.has(x.fromItemId) && !gone.has(x.toItemId));
    references = references.filter((x) => !gone.has(x.citingItemId) && !(x.citedItemId && gone.has(x.citedItemId)));
    referenceChecks = referenceChecks.filter((x) => !gone.has(x.itemId));
    annotations = annotations.filter((a) => !goneAnnotations.has(a.id));
    annotationTags = annotationTags.filter((x) => !goneAnnotations.has(x.annotationId));
    noteAnnotations = noteAnnotations.filter((x) => !gone.has(x.itemId) && !goneAnnotations.has(x.annotationId));
    for (const id of gone) pages.delete(id);
    return { removed: gone.size, filesLeft: 0 };
  }

  return api;
}

const SAMPLE_SENTENCES = [
    'The gift is never free: it creates a bond between giver and receiver.',
    'In many societies, to give, to receive and to return are three obligations.',
    'Reciprocity organises work in the Andes: ayni between households,',
    'minga for the whole community, and the feria where goods change hands.',
    'Exchange is not only economic; it is moral, political and religious at once.',
    'The spirit of the thing given, the hau, wants to return to its place of origin.',
    'Markets and gifts coexist; the question is how people move between them.',
];

/** The lines of a sample PDF's page n. */
const samplePageLines = (name: string, n: number) => [
  `${name.replace(/\.pdf$/i, '')} - page ${n}`,
  ...Array.from({ length: 24 }, (_, i) => SAMPLE_SENTENCES[(i + n) % SAMPLE_SENTENCES.length]),
];

/** The text of a sample PDF's four pages (what processing it would store). */
const samplePageTexts = (name: string) => [1, 2, 3, 4].map((n) => samplePageLines(name, n).join(' '));

/** A small made-up PDF with real text, so the reader can be tried in the sample library. */
async function samplePdf(name: string): Promise<Blob> {
  const { makePdf } = await import('@/lib/pdf/testPdf');
  const page = (n: number) => samplePageLines(name, n).map((text, i) => ({ text, size: i === 0 ? 16 : 11 }));
  const bytes = makePdf([page(1), page(2), page(3), page(4)]);
  return new Blob([bytes.slice().buffer], { type: 'application/pdf' });
}
