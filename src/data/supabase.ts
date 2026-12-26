// The Supabase implementation of QipuData. The only file that talks to the database.
// Row-level security in the database guarantees each user only reaches their own rows;
// this file never needs to filter by user for safety.

import type { PostgrestError } from '@supabase/supabase-js';
import type { QipuSupabaseClient } from '@/lib/supabase/client';
import type { Database, Json } from '@/types/database';
import { foldText } from '@/lib/format';
import { parseNoteLinks, parseNoteTags, removeTrailingTag, renameLinks, renameTagInText, unTagInText } from '@/lib/notes';
import { citedKeys, renameCitekey } from '@/lib/pandocCite';
import { noteImageFiles, renameNoteImage } from '@/lib/noteImages';
import { isTagUnder, normalizeTagPath } from '@/lib/tags';
import { sha256Hex } from '@/lib/fileHash';
import { toTsQuery } from '@/lib/searchWords';
import { docsUrl } from '@/lib/googleDocs';
import { defaultLocale, isLocale } from '@/i18n/locales';
import {
  copyFile,
  createFolder,
  exportGoogleDoc,
  createGoogleDocFromWord,
  googleDocMeta,
  createMarkdownCopy,
  downloadFile,
  DriveError,
  fileMeta,
  listFolderFiles,
  listChildren,
  listLabelledFiles,
  findLabelledFile,
  labelFile,
  fileMd5,
  moveFile,
  trashFile,
  findFolder,
  listMarkdownCopies as listDriveCopies,
  renameFile,
  replaceFileContent,
  updateMarkdownCopy,
  uploadFile,
  type DriveCopy,
} from './drive';
import { accountOnboarding } from './onboarding';
import type { QipuData } from './repository';
import { storedFileIds } from './links';
import { passagesInBatches } from './pageSearch';
import {
  ConflictError,
  DataError,
  StorageNotSetUpError,
  WrongPasswordError,
  NOTE_FOLDER_NAMES,
  EXPORT_FOLDER_NAMES,
  REFERENCE_FOLDER_NAMES,
  TRASH_FOLDER_NAMES,
  BACKUP_FOLDER_NAME,
  TEXT_FOLDER_NAMES,
  type MarkdownCopy,
  type Annotation,
  type AnnotationDraft,
  type AnnotationKind,
  type AnnotationPatch,
  type AnnotationPosition,
  type ColorSlot,
  type ContentSource,
  type CslData,
  type Item,
  type ItemReference,
  type ReferenceCheck,
  type ItemDraft,
  type ItemKind,
  type PaletteSlot,
  type Profile,
  type Project,
  type Tag,
  type TextQuote,
} from './types';

type Tables = Database['public']['Tables'];
type ItemRow = Omit<Tables['items']['Row'], 'search_vector'>;
type AnnotationRow = Tables['annotations']['Row'];
type ProjectRow = Tables['projects']['Row'];

// Every item column except the search index (large, and of no use to the app).
const ITEM_COLUMNS =
  'id, user_id, kind, type, title, citekey, csl, metadata, body, content_source, drive_file_id, file_name, file_size, file_sha256, page_count, has_text_layer, anchor_item_id, year, date_value, date_precision, creators_text, sort_creator, revision, deleted_at, created_at, updated_at' as const;

const PAGE_SIZE = 1000; // Supabase returns at most 1000 rows per request
const ID_CHUNK = 100; // keeps "id in (…)" lists short enough for a URL

// ─── small helpers ────────────────────────────────────────────────────────────

function check(error: PostgrestError | null, what: string): void {
  if (error) throw new DataError(`Could not ${what}: ${error.message}`, error);
}

function must<T>(result: { data: T | null; error: PostgrestError | null }, what: string): NonNullable<T> {
  check(result.error, what);
  if (result.data === null || result.data === undefined) throw new DataError(`Could not ${what}: nothing was returned`);
  return result.data as NonNullable<T>;
}

/** Run `job` over the list, at most `limit` at the same time. */
async function eachLimited<T>(list: T[], limit: number, job: (x: T) => Promise<void>): Promise<void> {
  let next = 0;
  const worker = async () => {
    while (next < list.length) await job(list[next++]);
  };
  await Promise.all(Array.from({ length: Math.min(limit, list.length) }, worker));
}

function chunks<T>(list: T[], size = ID_CHUNK): T[][] {
  const out: T[][] = [];
  for (let i = 0; i < list.length; i += size) out.push(list.slice(i, i + size));
  return out;
}

/** Reads every row of a query, 1000 at a time. `page(from, to)` must order the rows. */
async function fetchAll<T>(
  page: (from: number, to: number) => PromiseLike<{ data: T[] | null; error: PostgrestError | null }>,
  what: string,
): Promise<T[]> {
  const all: T[] = [];
  for (let from = 0; ; from += PAGE_SIZE) {
    const { data, error } = await page(from, from + PAGE_SIZE - 1);
    check(error, what);
    all.push(...(data ?? []));
    if (!data || data.length < PAGE_SIZE) return all;
  }
}

// Values Qipu stores as JSON are never null (newer generated types say so for NOT NULL columns).
/** The SQL state migration 016 raises for a wrong /admin password. */
const WRONG_PASSWORD = '28P01';
/** An optional text field: trimmed, and null when empty. */
const optionalText = (value?: string) => value?.trim() || null;

const asJson = (value: unknown) => value as NonNullable<Json>;
const now = () => new Date().toISOString();
// Postgres text cannot contain the NUL character, which PDF text extraction sometimes produces.
const cleanText = (text: string) => text.replace(/\u0000/g, '');

// ─── row ↔ Qipu shapes ────────────────────────────────────────────────────────

function toItem(r: ItemRow): Item {
  return {
    id: r.id,
    kind: r.kind as ItemKind,
    type: r.type,
    title: r.title,
    citekey: r.citekey,
    csl: (r.csl ?? {}) as unknown as CslData,
    metadata: (r.metadata ?? {}) as Record<string, unknown>,
    body: r.body,
    contentSource: r.content_source as ContentSource,
    drive: r.drive_file_id
      ? { fileId: r.drive_file_id, fileName: r.file_name, fileSize: r.file_size, sha256: r.file_sha256 }
      : null,
    pageCount: r.page_count,
    hasTextLayer: r.has_text_layer,
    anchorItemId: r.anchor_item_id,
    year: r.year,
    datePrecision: r.date_precision as Item['datePrecision'],
    creatorsText: r.creators_text,
    sortCreator: r.sort_creator,
    revision: r.revision,
    deletedAt: r.deleted_at,
    createdAt: r.created_at,
    updatedAt: r.updated_at,
  };
}

function itemFields(d: Partial<ItemDraft>): Partial<Tables['items']['Insert']> {
  const row: Partial<Tables['items']['Insert']> = {};
  if (d.kind !== undefined) row.kind = d.kind;
  if (d.type !== undefined) row.type = d.type;
  if (d.title !== undefined) row.title = d.title.trim();
  if (d.citekey !== undefined) row.citekey = d.citekey;
  if (d.csl !== undefined) row.csl = asJson(d.csl);
  if (d.metadata !== undefined) row.metadata = asJson(d.metadata);
  if (d.body !== undefined) row.body = d.body === null ? null : cleanText(d.body);
  if (d.contentSource !== undefined) row.content_source = d.contentSource;
  if (d.drive !== undefined) {
    row.drive_file_id = d.drive?.fileId ?? null;
    row.file_name = d.drive?.fileName ?? null;
    row.file_size = d.drive?.fileSize ?? null;
    row.file_sha256 = d.drive?.sha256 ?? null;
  }
  if (d.pageCount !== undefined) row.page_count = d.pageCount;
  if (d.hasTextLayer !== undefined) row.has_text_layer = d.hasTextLayer;
  if (d.anchorItemId !== undefined) row.anchor_item_id = d.anchorItemId;
  if (d.createdAt !== undefined) row.created_at = d.createdAt;
  return row;
}

function annotationRow(draft: AnnotationDraft, userId: string): Tables['annotations']['Insert'] {
  return {
    user_id: userId,
    item_id: draft.itemId,
    kind: draft.kind,
    color: draft.color,
    page: draft.page ?? null,
    position: draft.position ? asJson(draft.position) : null,
    quote: draft.quote ? asJson(draft.quote) : null,
    text: draft.text != null ? cleanText(draft.text) : null,
    locator: draft.locator ?? null,
    ...(draft.originalColor ? { original_color: draft.originalColor } : {}),
    ...(draft.pdfRef ? { pdf_ref: draft.pdfRef } : {}),
  };
}

function toAnnotation(r: AnnotationRow): Annotation {
  return {
    id: r.id,
    itemId: r.item_id,
    kind: r.kind as AnnotationKind,
    color: r.color as ColorSlot,
    page: r.page,
    position: r.position as AnnotationPosition | null,
    quote: r.quote as TextQuote | null,
    text: r.text,
    locator: r.locator,
    originalColor: r.original_color ?? null,
    pdfRef: r.pdf_ref ?? null,
    deletedAt: r.deleted_at,
    createdAt: r.created_at,
    updatedAt: r.updated_at,
  };
}

function toProject(r: ProjectRow): Project {
  return {
    id: r.id,
    parentId: r.parent_id,
    name: r.name,
    description: r.description,
    color: r.color,
    archived: r.archived,
    createdAt: r.created_at,
    updatedAt: r.updated_at,
  };
}

const HEX = /^#[0-9a-fA-F]{6}$/;

// ─── the implementation ───────────────────────────────────────────────────────

export function createSupabaseData(
  client: QipuSupabaseClient,
  options: { userId?: string; driveToken?: () => Promise<string>; backupFolder?: string } = {},
): QipuData {
  // Drive access tokens come from our server (lib/google/driveAuth); tests can pass their own.
  const textFolders = new Map<string, { id: string; name: string }>();
  // The notes and trash subfolders, per Qipu folder, found once per session.
  const qipuFolders = new Map<string, { notes?: string; references?: string; exports?: string; trash?: string; backup?: string }>();
  const driveToken = options.driveToken ?? (async () => (await import('@/lib/google/driveAuth')).getDriveAccessToken());
  // `userId` is only passed by tests (their database has no sign-in service); the app asks Supabase.
  let userId: string | null = options.userId ?? null;
  const backupFolder = options.backupFolder ?? BACKUP_FOLDER_NAME;

  async function uid(): Promise<string> {
    if (userId) return userId;
    const { data, error } = await client.auth.getUser();
    if (error || !data.user) throw new DataError('You are not signed in.', error);
    userId = data.user.id;
    return userId;
  }

  /**
   * A subfolder of the Qipu folder: the notes ("Notas"/"Notes") or Qipu's trash ("Papelera"/"Trash").
   * With a `create` name, a missing one is made; without, null.
   */
  async function qipuFolder(token: string, root: string, which: 'notes' | 'references' | 'exports' | 'trash' | 'backup', create: string | null): Promise<string | null> {
    const known = qipuFolders.get(root) ?? {};
    qipuFolders.set(root, known);
    if (!known[which]) {
      const names: readonly string[] = { notes: NOTE_FOLDER_NAMES, references: REFERENCE_FOLDER_NAMES, exports: EXPORT_FOLDER_NAMES, trash: TRASH_FOLDER_NAMES, backup: [backupFolder] }[which];
      known[which] = (await findFolder(token, root, [...names, ...(create ? [create] : [])]))?.id;
      if (!known[which] && create) known[which] = (await createFolder(token, create, root)).id;
    }
    return known[which] ?? null;
  }

  function fromDriveCopy(f: DriveCopy, trashId: string | null, trashed?: boolean): MarkdownCopy {
    return {
      fileId: f.id,
      kind: f.kind,
      itemId: f.itemId,
      name: f.name,
      hash: f.hash,
      parents: f.parents,
      trashed: trashed ?? (!!trashId && f.parents.includes(trashId)),
    };
  }

  async function getItemRow(id: string): Promise<ItemRow | null> {
    const { data, error } = await client.from('items').select(ITEM_COLUMNS).eq('id', id).maybeSingle();
    check(error, 'load the item');
    return data;
  }

  /** Make sure these tag paths exist; returns them (existing spelling kept, matched case-insensitively). */
  async function ensureTags(paths: string[]): Promise<Tag[]> {
    const wanted = new Map<string, string>();
    for (const p of paths) {
      const path = normalizeTagPath(p);
      if (!path) throw new DataError(`"${p}" is not a valid tag (no spaces, no #, levels separated by /).`);
      if (!wanted.has(path.toLowerCase())) wanted.set(path.toLowerCase(), path);
    }
    if (wanted.size === 0) return [];
    const existing = await api.listTags();
    const byKey = new Map(existing.map((t) => [t.path.toLowerCase(), t]));
    const missing = [...wanted.entries()].filter(([key]) => !byKey.has(key)).map(([, path]) => ({ path }));
    if (missing.length) {
      const { data, error } = await client.from('tags').insert(missing).select('id, path, color');
      if (error?.code === '23505') return ensureTags(paths); // created meanwhile (e.g. another tab): read again
      check(error, 'create tags');
      for (const t of data ?? []) byKey.set(t.path.toLowerCase(), t);
    }
    return [...wanted.keys()].map((key) => byKey.get(key)!);
  }

  /** Make an item's or annotation's tags exactly `paths`: delete the rest, add what is missing. */
  async function replaceTagLinks(owner: 'item' | 'annotation', ownerId: string, paths: string[]): Promise<void> {
    const tags = await ensureTags(paths);
    const wanted = new Set(tags.map((t) => t.id));
    const { data, error } =
      owner === 'item'
        ? await client.from('item_tags').select('tag_id').eq('item_id', ownerId)
        : await client.from('annotation_tags').select('tag_id').eq('annotation_id', ownerId);
    check(error, 'load tags');
    const current = new Set((data ?? []).map((r) => r.tag_id));
    const remove = [...current].filter((id) => !wanted.has(id));
    const add = [...wanted].filter((id) => !current.has(id));
    if (remove.length) {
      const res =
        owner === 'item'
          ? await client.from('item_tags').delete().eq('item_id', ownerId).in('tag_id', remove)
          : await client.from('annotation_tags').delete().eq('annotation_id', ownerId).in('tag_id', remove);
      check(res.error, 'remove tags');
    }
    if (add.length) {
      const res =
        owner === 'item'
          ? await client.from('item_tags').insert(add.map((tag_id) => ({ item_id: ownerId, tag_id })))
          : await client.from('annotation_tags').insert(add.map((tag_id) => ({ annotation_id: ownerId, tag_id })));
      check(res.error, 'add tags');
    }
  }

  /** Bring a note's tags and text links ([[Title]] and [@citekey] citations) in line with its Markdown. */
  async function syncNoteReferences(note: Item): Promise<void> {
    const body = note.body ?? '';
    await replaceTagLinks('item', note.id, parseNoteTags(body));

    const titles = parseNoteLinks(body);
    const keys = citedKeys(body);
    const { data: current, error } = await client
      .from('item_links')
      .select('to_item_id')
      .eq('from_item_id', note.id)
      .eq('origin', 'text');
    check(error, 'load the note\'s links');
    const currentIds = new Set((current ?? []).map((r) => r.to_item_id));

    const wanted = new Set<string>();
    if (titles.length) {
      // Resolve titles to items. A link that already points to an item with that title keeps
      // pointing there, so two items with the same title don't swap.
      const all = await fetchAll(
        (from, to) =>
          client.from('items').select('id, title').is('deleted_at', null).order('created_at').order('id').range(from, to),
        'resolve links',
      );
      const byTitle = new Map<string, string[]>();
      for (const it of all) {
        if (it.id === note.id) continue;
        const key = foldText(it.title);
        byTitle.set(key, [...(byTitle.get(key) ?? []), it.id]);
      }
      for (const title of titles) {
        const candidates = byTitle.get(foldText(title)) ?? [];
        const kept = candidates.find((id) => currentIds.has(id));
        const target = kept ?? candidates[0];
        if (target) wanted.add(target); // no match yet: the link shows as "create this note"
      }
    }
    if (keys.length) {
      // Citations point to the reference or source with that citekey (one per person).
      const { data: cited, error: citedError } = await client
        .from('items')
        .select('id')
        .is('deleted_at', null)
        .in('citekey', keys);
      check(citedError, 'resolve citations');
      for (const r of cited ?? []) if (r.id !== note.id) wanted.add(r.id);
    }
    const images = noteImageFiles(body);
    if (images.length) {
      // An image shown in the note (![…](../File.jpg)) links to the Image source with that file.
      const { data: shown, error: shownError } = await client
        .from('items')
        .select('id')
        .is('deleted_at', null)
        .eq('content_source', 'drive_image')
        .in('file_name', images);
      check(shownError, 'resolve images');
      for (const r of shown ?? []) wanted.add(r.id);
    }

    const remove = [...currentIds].filter((id) => !wanted.has(id));
    const add = [...wanted].filter((id) => !currentIds.has(id));
    if (remove.length) {
      const res = await client
        .from('item_links')
        .delete()
        .eq('from_item_id', note.id)
        .eq('origin', 'text')
        .in('to_item_id', remove);
      check(res.error, 'remove links');
    }
    if (add.length) {
      const res = await client
        .from('item_links')
        .insert(add.map((to_item_id) => ({ from_item_id: note.id, to_item_id, origin: 'text' })));
      check(res.error, 'add links');
    }
  }

  /** Rewrite the text of every note that links to or cites this item (after a rename or a new citekey). */
  async function rewriteLinkingNotes(id: string, rewrite: (body: string) => string): Promise<void> {
    const { data: links, error } = await client
      .from('item_links')
      .select('from_item_id')
      .eq('to_item_id', id)
      .eq('origin', 'text');
    check(error, 'find notes that link here');
    for (const { from_item_id } of links ?? []) {
      for (let attempt = 0; attempt < 2; attempt++) {
        const note = await api.getItem(from_item_id);
        if (!note || note.kind !== 'note' || !note.body) break;
        const body = rewrite(note.body);
        if (body === note.body) break;
        try {
          await api.saveNote(note.id, { title: note.title, body }, note.revision);
          break;
        } catch (e) {
          if (!(e instanceof ConflictError)) throw e; // edited at the same moment: read again and retry once
        }
      }
    }
  }

  const api: QipuData = {
    ...accountOnboarding(() => client.auth),

    // ── Profile ──────────────────────────────────────────────────────────────
    async getProfile(): Promise<Profile> {
      const id = await uid();
      const { data: r, error } = await client
        .from('profiles')
        .select('id, email, full_name, avatar_url, locale, palette, source_types, drive_folder_id, drive_folder_name, citation_style')
        .eq('id', id)
        .single();
      check(error, 'load your profile');
      if (!r) throw new DataError('Your profile was not found.');
      return {
        id: r.id,
        email: r.email,
        fullName: r.full_name,
        avatarUrl: r.avatar_url,
        locale: isLocale(r.locale) ? r.locale : defaultLocale,
        palette: (r.palette as unknown as PaletteSlot[]) ?? [],
        sourceTypes: r.source_types ?? [],
        storage: r.drive_folder_id ? { folderId: r.drive_folder_id, folderName: r.drive_folder_name ?? 'Qipu' } : null,
        citationStyle: r.citation_style ?? 'apa',
      };
    },

    async setCitationStyle(style, customStyle) {
      if (!/^[a-z0-9-]{1,80}$/.test(style)) throw new DataError('Unknown citation style.');
      const row: { citation_style: string; custom_style?: string } = { citation_style: style };
      if (customStyle !== undefined) row.custom_style = customStyle;
      const res = await client.from('profiles').update(row).eq('id', await uid());
      check(res.error, 'save the citation style');
    },

    async getCustomStyle() {
      const { data, error } = await client.from('profiles').select('custom_style').eq('id', await uid()).single();
      check(error, 'load your citation style');
      return data?.custom_style ?? null;
    },

    async updatePalette(palette) {
      if (palette.length !== 5 || palette.some((p) => !HEX.test(p.color))) {
        throw new DataError('The palette needs exactly 5 colors written as #RRGGBB.');
      }
      const clean = palette.map((p) => ({ color: p.color, name: p.name?.trim() || null }));
      const res = await client.from('profiles').update({ palette: asJson(clean) }).eq('id', await uid());
      check(res.error, 'save the colors');
    },

    async addSourceType(label) {
      const name = label.trim();
      if (!name) return;
      const profile = await api.getProfile();
      if (profile.sourceTypes.some((t) => foldText(t) === foldText(name))) return;
      const res = await client
        .from('profiles')
        .update({ source_types: [...profile.sourceTypes, name] })
        .eq('id', profile.id);
      check(res.error, 'save the source type');
    },

    // ── Files ────────────────────────────────────────────────────────────────
    async createStorageFolder(name, parentId) {
      const folderName = name.trim() || 'Qipu';
      const folder = await createFolder(await driveToken(), folderName, parentId);
      const res = await client
        .from('profiles')
        .update({ drive_folder_id: folder.id, drive_folder_name: folder.name })
        .eq('id', await uid());
      check(res.error, 'remember the Qipu folder');
      return { folderId: folder.id, folderName: folder.name };
    },

    async storeFile(file, name, opts) {
      const profile = await api.getProfile();
      if (!profile.storage) throw new StorageNotSetUpError();
      const [uploaded, sha256] = await Promise.all([
        uploadFile(await driveToken(), profile.storage.folderId, file, name, opts?.onProgress),
        sha256Hex(file),
      ]);
      return { fileId: uploaded.id, fileName: uploaded.name, fileSize: uploaded.size, sha256 };
    },

    async readFile(file) {
      const { cachedFile, rememberFile } = await import('@/lib/pdf/fileCache');
      const cached = await cachedFile(file.fileId);
      if (cached) return cached;
      const blob = await downloadFile(await driveToken(), file.fileId);
      void rememberFile(file.fileId, blob);
      return blob;
    },

    async readTextCopy(file) {
      return (await downloadFile(await driveToken(), file.fileId)).text();
    },

    async copyIntoStorage(sourceFileId, name, label) {
      const profile = await api.getProfile();
      if (!profile.storage) throw new StorageNotSetUpError();
      const copy = await copyFile(await driveToken(), sourceFileId, name, profile.storage.folderId, label);
      return { fileId: copy.id, fileName: copy.name, fileSize: copy.size, sha256: null };
    },

    async renameStoredFile(file, name) {
      const renamed = await renameFile(await driveToken(), file.fileId, name);
      return { ...file, fileName: renamed.name, fileSize: renamed.size ?? file.fileSize };
    },

    async listMarkdownCopies() {
      const profile = await api.getProfile();
      if (!profile.storage) throw new StorageNotSetUpError();
      const token = await driveToken();
      const [files, trashId] = await Promise.all([listDriveCopies(token), qipuFolder(token, profile.storage.folderId, 'trash', null)]);
      return files.map((f) => fromDriveCopy(f, trashId));
    },

    async writeMarkdownCopy(draft, existing, names) {
      const profile = await api.getProfile();
      if (!profile.storage) throw new StorageNotSetUpError();
      const root = profile.storage.folderId;
      const token = await driveToken();
      // Notes go to Notas, references to Referencias, pasted texts (next to the PDFs) and library.json
      // to the Qipu folder; all to Papelera while their item is in Qipu's trash.
      const target = async () =>
        draft.trashed
          ? (await qipuFolder(token, root, 'trash', names.trash))!
          : draft.kind === 'note'
            ? (await qipuFolder(token, root, 'notes', names.notes))!
            : draft.kind === 'reference'
              ? (await qipuFolder(token, root, 'references', names.references))!
              : root;

      if (existing) {
        const sameText = existing.hash === draft.hash;
        const moving = existing.trashed !== draft.trashed;
        if (sameText && !moving && existing.name === draft.name) return existing;
        try {
          const to = moving ? await target() : null;
          const updated = await updateMarkdownCopy(
            token,
            existing.fileId,
            { kind: draft.kind, itemId: draft.itemId, name: draft.name, content: sameText ? null : draft.content, hash: draft.hash },
            to ? { from: existing.parents, to } : undefined,
          );
          return fromDriveCopy(updated, draft.trashed ? to : null, draft.trashed);
        } catch (e) {
          // Deleted in Drive meanwhile: make it again below.
          if (!(e instanceof DriveError) || e.status !== 404) throw e;
        }
      }
      try {
        return fromDriveCopy(await createMarkdownCopy(token, await target(), draft), null, draft.trashed);
      } catch (e) {
        // The subfolder was removed meanwhile: look for it (or make it) again, once.
        if (!(e instanceof DriveError) || e.status !== 404) throw e;
        qipuFolders.delete(root);
        return fromDriveCopy(await createMarkdownCopy(token, await target(), draft), null, draft.trashed);
      }
    },

    async listTrashFolder() {
      const profile = await api.getProfile();
      if (!profile.storage) throw new StorageNotSetUpError();
      const token = await driveToken();
      const trash = await qipuFolder(token, profile.storage.folderId, 'trash', null);
      return trash ? (await listFolderFiles(token, trash)).map((f) => ({ fileId: f.id, from: f.from })) : [];
    },

    async moveStoredFileToTrash(fileId, trashFolderName) {
      const profile = await api.getProfile();
      if (!profile.storage) throw new StorageNotSetUpError();
      const token = await driveToken();
      const trash = (await qipuFolder(token, profile.storage.folderId, 'trash', trashFolderName))!;
      const meta = await fileMeta(token, fileId);
      if (!meta) throw new DataError('Qipu cannot see this file in Drive.');
      if (meta.parents.includes(trash)) return;
      await moveFile(token, fileId, { add: [trash], remove: meta.parents, from: meta.parents });
    },

    async moveStoredFileOutOfTrash(file) {
      const profile = await api.getProfile();
      if (!profile.storage) throw new StorageNotSetUpError();
      const root = profile.storage.folderId;
      const token = await driveToken();
      const trash = await qipuFolder(token, root, 'trash', null);
      const remove = trash ? [trash] : [];
      try {
        await moveFile(token, file.fileId, { add: file.from.length ? file.from : [root], remove, from: null });
      } catch (e) {
        // Its old folder is gone or out of Qipu's reach: put it in the Qipu folder.
        if (!file.from.length || !(e instanceof DriveError) || (e.status !== 404 && e.status !== 403)) throw e;
        await moveFile(token, file.fileId, { add: [root], remove, from: null });
      }
    },

    async writeBackup(folderName, files) {
      const profile = await api.getProfile();
      if (!profile.storage) throw new StorageNotSetUpError();
      const token = await driveToken();
      const parent = (await qipuFolder(token, profile.storage.folderId, 'backup', backupFolder))!;
      let folder: { id: string; name: string };
      try {
        folder = await createFolder(token, folderName, parent);
      } catch (e) {
        // The Backup folder was removed in Drive since Qipu found it: look for it again.
        if (!(e instanceof DriveError) || e.status !== 404) throw e;
        qipuFolders.delete(profile.storage.folderId);
        folder = await createFolder(token, folderName, (await qipuFolder(token, profile.storage.folderId, 'backup', backupFolder))!);
      }
      for (const f of files) await uploadFile(token, folder.id, new Blob([f.content], { type: f.type }), f.name);
      return { folderId: folder.id, name: folder.name, createdAt: now() };
    },

    async updateBackup(folderId, files) {
      const token = await driveToken();
      const there = new Map((await listChildren(token, folderId, 'files')).map((f) => [f.name, f.id]));
      for (const f of files) {
        const blob = new Blob([f.content], { type: f.type });
        const id = there.get(f.name);
        if (id) await replaceFileContent(token, id, blob);
        else await uploadFile(token, folderId, blob, f.name);
      }
    },

    async listBackups() {
      const profile = await api.getProfile();
      if (!profile.storage) return [];
      const token = await driveToken();
      const parent = await qipuFolder(token, profile.storage.folderId, 'backup', null);
      if (!parent) return [];
      const folders = await listChildren(token, parent, 'folders');
      return folders
        .map((f) => ({ folderId: f.id, name: f.name, createdAt: f.createdTime }))
        .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    },

    async readBackupFile(folderId, fileName) {
      const token = await driveToken();
      const file = (await listChildren(token, folderId, 'files')).find((f) => f.name === fileName);
      return file ? (await downloadFile(token, file.id)).text() : null;
    },

    async trashBackup(folderId) {
      await trashFile(await driveToken(), folderId);
    },

    async freeCitekey(base) {
      const { data, error } = await client.rpc('next_citekey', { base });
      check(error, 'choose a citekey');
      return data as string;
    },

    async storeTextCopy(text, name, opts) {
      const profile = await api.getProfile();
      if (!profile.storage) throw new StorageNotSetUpError();
      const token = await driveToken();
      const blob = new Blob([text], { type: 'text/plain;charset=utf-8' });
      const done = (f: { id: string; name: string; size: number }) => ({ fileId: f.id, fileName: f.name, fileSize: f.size, sha256: null });
      const gone = (e: unknown) => e instanceof DriveError && (e.status === 404 || e.status === 403);
      // Never two copies for one item: overwrite the one it remembers, or else the one labelled with it.
      if (opts.replace) {
        try {
          const f = await replaceFileContent(token, opts.replace.fileId, blob);
          await labelFile(token, f.id, 'plaintext', opts.itemId).catch(() => undefined);
          return done(f);
        } catch (e) {
          if (!gone(e)) throw e; // deleted or moved out of reach: look further below
        }
      }
      const labelled = await findLabelledFile(token, 'plaintext', opts.itemId);
      if (labelled) {
        try {
          return done(await replaceFileContent(token, labelled.id, blob));
        } catch (e) {
          if (!gone(e)) throw e;
        }
      }
      const parent = profile.storage.folderId;
      // Remember the subfolder for this session, so a batch of uploads looks it up only once.
      let folder = textFolders.get(parent);
      if (!folder) {
        folder =
          (await findFolder(token, parent, [...TEXT_FOLDER_NAMES, opts.folderName])) ??
          (await createFolder(token, opts.folderName, parent));
        textFolders.set(parent, folder);
      }
      try {
        return done(await uploadFile(token, folder.id, blob, name, undefined, { qipu: 'plaintext', qipuId: opts.itemId }));
      } catch (e) {
        textFolders.delete(parent); // the subfolder may have been removed meanwhile; look again next time
        throw e;
      }
    },

    async listLabelledFiles() {
      return (await listLabelledFiles(await driveToken())).map((f) => ({ fileId: f.id, name: f.name, label: f.label, itemId: f.itemId, md5: f.md5 }));
    },

    async labelStoredFile(fileId, label, itemId) {
      await labelFile(await driveToken(), fileId, label, itemId);
    },

    async trashFolderId() {
      const profile = await api.getProfile();
      if (!profile.storage) return null;
      return qipuFolder(await driveToken(), profile.storage.folderId, 'trash', null);
    },

    async storedFileMd5(fileId) {
      return fileMd5(await driveToken(), fileId);
    },

    async googleDocInfo(fileId) {
      return googleDocMeta(await driveToken(), fileId);
    },

    async readGoogleDoc(fileId) {
      const token = await driveToken();
      const info = await googleDocMeta(token, fileId);
      if (!info) throw new DataError('Qipu can no longer open this Google Doc.');
      return { ...info, markdown: await (await exportGoogleDoc(token, fileId, 'text/markdown')).text() };
    },

    async googleDocPdf(fileId) {
      return exportGoogleDoc(await driveToken(), fileId, 'application/pdf');
    },

    async saveAsGoogleDoc(name, word, folderName) {
      const profile = await api.getProfile();
      if (!profile.storage) throw new StorageNotSetUpError();
      const token = await driveToken();
      const root = profile.storage.folderId;
      const save = async () => createGoogleDocFromWord(token, (await qipuFolder(token, root, 'exports', folderName))!, name, word);
      let doc: { id: string };
      try {
        doc = await save();
      } catch (e) {
        // The subfolder was removed meanwhile: look for it (or make it) again, once.
        if (!(e instanceof DriveError) || e.status !== 404) throw e;
        qipuFolders.delete(root);
        doc = await save();
      }
      return { fileId: doc.id, url: docsUrl(doc.id) };
    },

    // ── Items ────────────────────────────────────────────────────────────────
    async listItems(options) {
      const rows = await fetchAll((from, to) => {
        const q = client.from('items').select(ITEM_COLUMNS);
        return (options?.trash ? q.not('deleted_at', 'is', null) : q.is('deleted_at', null))
          .order('created_at', { ascending: false })
          .order('id')
          .range(from, to);
      }, 'load the library');
      return rows.map(toItem);
    },

    async countTrash() {
      const { count, error } = await client.from('items').select('id', { count: 'exact', head: true }).not('deleted_at', 'is', null);
      check(error, 'count the trash');
      return count ?? 0;
    },

    async getItem(id) {
      const row = await getItemRow(id);
      return row ? toItem(row) : null;
    },

    async createItem(draft) {
      const row = { ...itemFields(draft), user_id: await uid() } as Tables['items']['Insert'];
      const created = toItem(must(await client.from('items').insert(row).select(ITEM_COLUMNS).single(), 'create the item'));
      if (created.kind === 'note' && created.body) await syncNoteReferences(created);
      return created;
    },

    async updateItem(id, patch, expectedRevision) {
      const before = patch.citekey !== undefined || patch.drive !== undefined ? await getItemRow(id) : null;
      const oldKey = patch.citekey !== undefined ? (before?.citekey ?? null) : null;
      const oldImage = before?.content_source === 'drive_image' ? before.file_name : null;
      let q = client.from('items').update(itemFields(patch)).eq('id', id);
      if (expectedRevision !== undefined) q = q.eq('revision', expectedRevision);
      const { data, error } = await q.select(ITEM_COLUMNS).maybeSingle();
      check(error, 'save the item');
      if (!data) throw expectedRevision !== undefined ? new ConflictError(id) : new DataError('Item not found.');
      const saved = toItem(data);
      // A new citekey: notes that cite [@old] now cite [@new].
      if (oldKey && saved.citekey && oldKey !== saved.citekey) {
        await rewriteLinkingNotes(id, (body) => renameCitekey(body, oldKey, saved.citekey!));
      }
      // A renamed image: notes that show it point to its new file name.
      const newImage = saved.drive?.fileName;
      if (oldImage && newImage && oldImage !== newImage) {
        await rewriteLinkingNotes(id, (body) => renameNoteImage(body, oldImage, newImage));
      }
      return saved;
    },

    async replacePastedText(id, body, metadata) {
      const { data, error } = await client
        .from('items')
        .update(itemFields({ body, metadata }))
        .eq('id', id)
        .eq('content_source', 'pasted')
        .select(ITEM_COLUMNS)
        .maybeSingle();
      check(error, 'save the text');
      if (!data) throw new DataError('Item not found.');
      return toItem(data);
    },

    async renameItem(id, title) {
      const before = await getItemRow(id);
      if (!before) throw new DataError('Item not found.');
      const renamed = toItem(
        must(await client.from('items').update({ title: title.trim() }).eq('id', id).select(ITEM_COLUMNS).single(), 'rename the item'),
      );
      // Rewrite [[Old title]] in the notes that link to this item through their text.
      await rewriteLinkingNotes(id, (body) => renameLinks(body, before.title, renamed.title));
      return renamed;
    },

    async trashItems(ids) {
      for (const part of chunks(ids)) {
        const res = await client.from('items').update({ deleted_at: now() }).in('id', part);
        check(res.error, 'move to the trash');
      }
    },

    async restoreItems(ids) {
      for (const part of chunks(ids)) {
        const res = await client.from('items').update({ deleted_at: null }).in('id', part);
        check(res.error, 'restore from the trash');
      }
    },

    async clearLibrary() {
      // Row-level security limits each statement to this user's rows; the filter only satisfies
      // the client, which refuses an update or delete without one.
      const items = await client.from('items').update({ deleted_at: now() }).is('deleted_at', null).select('id');
      check(items.error, 'move everything to the trash');
      const projects = await client.from('projects').delete().not('id', 'is', null).select('id');
      check(projects.error, 'delete the projects');
      // Removing the tags also removes them from items and highlights (on delete cascade). Notes keep
      // their words: a "#tag" in a note's text stays there.
      const tags = await client.from('tags').delete().not('id', 'is', null).select('id');
      check(tags.error, 'delete the tags');
      return { items: items.data?.length ?? 0, projects: projects.data?.length ?? 0, tags: tags.data?.length ?? 0 };
    },

    async discardItems(ids) {
      if (!ids.length) return { removed: 0, filesLeft: 0 };
      await api.trashItems(ids);
      return purge(new Set(ids));
    },

    async emptyTrash(onProgress) {
      return purge(null, onProgress);
    },

    // ── Notes ────────────────────────────────────────────────────────────────
    async saveNote(id, content, expectedRevision) {
      const { data, error } = await client
        .from('items')
        .update({ title: content.title.trim() || 'Untitled', body: cleanText(content.body) })
        .eq('id', id)
        .eq('kind', 'note')
        .eq('revision', expectedRevision)
        .select(ITEM_COLUMNS)
        .maybeSingle();
      check(error, 'save the note');
      if (!data) throw new ConflictError(id);
      const note = toItem(data);
      await syncNoteReferences(note);
      return note;
    },

    async listNoteVersions(itemId) {
      const { data, error } = await client
        .from('note_versions')
        .select('id, note_id, title, body, saved_at')
        .eq('note_id', itemId)
        .order('created_at', { ascending: false });
      check(error, 'load the note\'s history');
      return (data ?? []).map((v) => ({ id: v.id, itemId: v.note_id, title: v.title, body: v.body, savedAt: v.saved_at }));
    },

    // ── Tags ─────────────────────────────────────────────────────────────────
    async listTags() {
      const rows = await fetchAll(
        (from, to) => client.from('tags').select('id, path, color').order('path').order('id').range(from, to),
        'load tags',
      );
      return rows;
    },

    async listItemTags() {
      const rows = await fetchAll(
        (from, to) => client.from('item_tags').select('item_id, tag_id').order('item_id').order('tag_id').range(from, to),
        'load tags',
      );
      return rows.map((r) => ({ itemId: r.item_id, tagId: r.tag_id }));
    },

    async setItemTags(itemId, paths) {
      const item = await getItemRow(itemId);
      if (item?.kind === 'note') throw new DataError('A note\'s tags come from its text: write #tag in the note.');
      await replaceTagLinks('item', itemId, paths);
    },

    async addTagToItems(itemIds, path) {
      const [tag] = await ensureTags([path]);
      for (const part of chunks(itemIds)) {
        const { data, error } = await client.from('items').select(ITEM_COLUMNS).in('id', part);
        check(error, 'load items');
        const notes = (data ?? []).filter((r) => r.kind === 'note').map(toItem);
        const others = (data ?? []).filter((r) => r.kind !== 'note');
        if (others.length) {
          const res = await client
            .from('item_tags')
            .upsert(others.map((r) => ({ item_id: r.id, tag_id: tag.id })), { onConflict: 'item_id,tag_id', ignoreDuplicates: true });
          check(res.error, 'add the tag');
        }
        for (const note of notes) {
          if (parseNoteTags(note.body ?? '').some((t) => t.toLowerCase() === tag.path.toLowerCase())) continue;
          const body = `${(note.body ?? '').trimEnd()}\n\n#${tag.path}`;
          await api.saveNote(note.id, { title: note.title, body }, note.revision);
        }
      }
    },

    async removeTagFromItems(itemIds, path) {
      const tag = (await api.listTags()).find((t) => t.path.toLowerCase() === path.toLowerCase());
      for (const part of chunks(itemIds)) {
        const { data, error } = await client.from('items').select(ITEM_COLUMNS).in('id', part);
        check(error, 'load items');
        const rows = data ?? [];
        // Notes: take off the "#path" line that adding the tag wrote at the end (saving re-reads their tags).
        for (const note of rows.filter((r) => r.kind === 'note').map(toItem)) {
          const body = removeTrailingTag(note.body ?? '', path);
          if (body !== (note.body ?? '')) await api.saveNote(note.id, { title: note.title, body }, note.revision);
        }
        const others = rows.filter((r) => r.kind !== 'note').map((r) => r.id);
        if (tag && others.length) {
          const res = await client.from('item_tags').delete().eq('tag_id', tag.id).in('item_id', others);
          check(res.error, 'remove the tag');
        }
      }
    },

    async renameTag(oldPath, newPath) {
      const target = normalizeTagPath(newPath);
      if (!target) throw new DataError(`"${newPath}" is not a valid tag (no spaces, no #, levels separated by /).`);
      const tags = await api.listTags();
      const affected = tags.filter((t) => isTagUnder(t.path, oldPath));
      if (affected.length === 0) return;
      const renamed = affected.map((t) => ({ ...t, path: target + t.path.slice(oldPath.length) }));
      const others = new Set(tags.filter((t) => !affected.includes(t)).map((t) => t.path.toLowerCase()));
      const clash = renamed.find((t) => others.has(t.path.toLowerCase()));
      if (clash) throw new DataError(`A tag called "${clash.path}" already exists. Merging tags is not available yet.`);

      for (const t of renamed) {
        const res = await client.from('tags').update({ path: t.path }).eq('id', t.id);
        check(res.error, 'rename the tag');
      }
      // Rewrite #old in the notes that carry it.
      const ids = affected.map((t) => t.id);
      const { data: links, error } = await client.from('item_tags').select('item_id').in('tag_id', ids);
      check(error, 'find notes with this tag');
      const itemIds = [...new Set((links ?? []).map((l) => l.item_id))];
      for (const part of chunks(itemIds)) {
        const { data, error: e2 } = await client.from('items').select(ITEM_COLUMNS).in('id', part).eq('kind', 'note');
        check(e2, 'load notes');
        for (const note of (data ?? []).map(toItem)) {
          const body = renameTagInText(note.body ?? '', oldPath, target);
          if (body !== note.body) await api.saveNote(note.id, { title: note.title, body }, note.revision);
        }
      }
    },

    async deleteTag(path) {
      const tags = (await api.listTags()).filter((t) => isTagUnder(t.path, path));
      if (tags.length === 0) return;
      const ids = tags.map((t) => t.id);
      // Notes first: their tags come from their text, so the "#" must go there.
      const { data: links, error } = await client.from('item_tags').select('item_id').in('tag_id', ids);
      check(error, 'find notes with this tag');
      const itemIds = [...new Set((links ?? []).map((l) => l.item_id))];
      for (const part of chunks(itemIds)) {
        const { data, error: e2 } = await client.from('items').select(ITEM_COLUMNS).in('id', part).eq('kind', 'note');
        check(e2, 'load notes');
        for (const note of (data ?? []).map(toItem)) {
          const body = unTagInText(note.body ?? '', path);
          if (body !== note.body) await api.saveNote(note.id, { title: note.title, body }, note.revision);
        }
      }
      // Removing the tags also removes them from items and highlights (on delete cascade).
      for (const part of chunks(ids)) {
        const res = await client.from('tags').delete().in('id', part);
        check(res.error, 'delete the tag');
      }
    },

    async setTagColorByPath(path, color) {
      const [tag] = await ensureTags([path]);
      await api.setTagColor(tag.id, color);
      return { ...tag, color };
    },

    async setTagColor(tagId, color) {
      if (color !== null && !HEX.test(color)) throw new DataError('Colors are written as #RRGGBB.');
      const res = await client.from('tags').update({ color }).eq('id', tagId);
      check(res.error, 'save the tag color');
    },

    // ── Projects ─────────────────────────────────────────────────────────────
    async listProjects() {
      const rows = await fetchAll(
        (from, to) => client.from('projects').select('*').order('name').order('id').range(from, to),
        'load projects',
      );
      return rows.map(toProject);
    },

    async createProject(input) {
      const row = {
        user_id: await uid(),
        name: input.name.trim(),
        parent_id: input.parentId ?? null,
        description: input.description ?? null,
        ...(input.color ? { color: input.color } : {}),
      };
      return toProject(must(await client.from('projects').insert(row).select('*').single(), 'create the project'));
    },

    async updateProject(id, patch) {
      const row: Tables['projects']['Update'] = {};
      if (patch.name !== undefined) row.name = patch.name.trim();
      if (patch.parentId !== undefined) row.parent_id = patch.parentId;
      if (patch.description !== undefined) row.description = patch.description;
      if (patch.color !== undefined) row.color = patch.color;
      if (patch.archived !== undefined) row.archived = patch.archived;
      return toProject(must(await client.from('projects').update(row).eq('id', id).select('*').single(), 'save the project'));
    },

    async deleteProject(id) {
      const res = await client.from('projects').delete().eq('id', id);
      check(res.error, 'delete the project');
    },

    async listItemProjects() {
      const rows = await fetchAll(
        (from, to) =>
          client.from('item_projects').select('item_id, project_id').order('item_id').order('project_id').range(from, to),
        'load projects',
      );
      return rows.map((r) => ({ itemId: r.item_id, projectId: r.project_id }));
    },

    async setItemProjects(itemId, projectIds) {
      const wanted = new Set(projectIds);
      const { data, error } = await client.from('item_projects').select('project_id').eq('item_id', itemId);
      check(error, 'load the item\'s projects');
      const current = new Set((data ?? []).map((r) => r.project_id));
      const remove = [...current].filter((id) => !wanted.has(id));
      const add = [...wanted].filter((id) => !current.has(id));
      if (remove.length) check((await client.from('item_projects').delete().eq('item_id', itemId).in('project_id', remove)).error, 'remove from projects');
      if (add.length) check((await client.from('item_projects').insert(add.map((project_id) => ({ item_id: itemId, project_id })))).error, 'add to projects');
    },

    async addItemsToProject(itemIds, projectId) {
      for (const part of chunks(itemIds)) {
        const res = await client
          .from('item_projects')
          .upsert(part.map((item_id) => ({ item_id, project_id: projectId })), { onConflict: 'item_id,project_id', ignoreDuplicates: true });
        check(res.error, 'add to the project');
      }
    },

    async removeItemsFromProject(itemIds, projectId) {
      for (const part of chunks(itemIds)) {
        const res = await client.from('item_projects').delete().eq('project_id', projectId).in('item_id', part);
        check(res.error, 'remove from the project');
      }
    },

    // ── Author names (migration 021) ─────────────────────────────────────────
    async listAuthorMatches() {
      const rows = await fetchAll(
        (from, to) => client.from('author_matches').select('name_a, name_b, same').order('name_a').order('name_b').range(from, to),
        'load the author names you checked',
      );
      return rows.map((r) => ({ a: r.name_a, b: r.name_b, same: r.same }));
    },

    async saveAuthorMatches(saved, removed) {
      for (const m of removed) {
        const res = await client.from('author_matches').delete().eq('name_a', m.a).eq('name_b', m.b);
        check(res.error, 'save the author names');
      }
      for (const part of chunks(saved)) {
        const res = await client
          .from('author_matches')
          .upsert(part.map((m) => ({ name_a: m.a, name_b: m.b, same: m.same })), { onConflict: 'user_id,name_a,name_b' });
        check(res.error, 'save the author names');
      }
    },

    // ── Citations between items (migration 019) ──────────────────────────────
    async listReferences() {
      const rows = await fetchAll(
        (from, to) =>
          client
            .from('item_references')
            .select('id, citing_item_id, cited_item_id, page, confidence, via, status, doi, isbn, snippet')
            .order('id')
            .range(from, to),
        'load the citations between items',
      );
      return rows.map((r) => ({
        id: r.id,
        citingItemId: r.citing_item_id,
        citedItemId: r.cited_item_id,
        page: r.page,
        confidence: r.confidence as 'sure' | 'probable',
        via: r.via as ItemReference['via'],
        status: r.status as ItemReference['status'],
        doi: r.doi,
        isbn: r.isbn,
        snippet: r.snippet,
      }));
    },

    async listReferenceChecks() {
      const rows = await fetchAll(
        (from, to) => client.from('item_reference_checks').select('item_id, state, checked_at').order('item_id').range(from, to),
        'load which items were read for citations',
      );
      return rows.map((r) => ({ itemId: r.item_id, state: r.state as ReferenceCheck['state'], checkedAt: r.checked_at }));
    },

    async saveReferences(citingItemId, found, state) {
      const existing = await client.from('item_references').select('id, cited_item_id, status').eq('citing_item_id', citingItemId);
      check(existing.error, 'load the item\'s citations');
      const decided = new Set((existing.data ?? []).filter((r) => r.status !== 'auto' && r.cited_item_id).map((r) => r.cited_item_id as string));
      const del = await client.from('item_references').delete().eq('citing_item_id', citingItemId).eq('status', 'auto');
      check(del.error, 'replace the item\'s citations');
      const rows = found
        .filter((f) => f.citedItemId == null || !decided.has(f.citedItemId))
        .map((f) => ({
          citing_item_id: citingItemId,
          cited_item_id: f.citedItemId,
          page: f.page,
          confidence: f.confidence,
          via: f.via,
          doi: f.doi,
          isbn: f.isbn,
          snippet: f.snippet.slice(0, 1000),
        }));
      for (const part of chunks(rows, 100)) {
        let res = await client.from('item_references').insert(part);
        // Before migration 020 the database refuses the newer kinds of match: save the rest.
        if (res.error?.code === '23514') res = await client.from('item_references').insert(part.filter((r) => r.via !== 'author-year' && r.via !== 'manual'));
        check(res.error, 'save the citations');
      }
      const mark = await client.from('item_reference_checks').upsert({ item_id: citingItemId, state, checked_at: new Date().toISOString() }, { onConflict: 'item_id' });
      check(mark.error, 'mark the item as read');
    },

    async setReferenceStatus(id, status) {
      const res = await client.from('item_references').update({ status }).eq('id', id);
      check(res.error, 'save your decision on the citation');
    },

    async decideReference(citingItemId, draft, status) {
      if (!draft.citedItemId) return;
      const updated = await client.from('item_references').update({ status }).eq('citing_item_id', citingItemId).eq('cited_item_id', draft.citedItemId).select('id');
      check(updated.error, 'save your decision on the citation');
      if (updated.data?.length) return;
      const res = await client.from('item_references').insert({
        citing_item_id: citingItemId,
        cited_item_id: draft.citedItemId,
        page: draft.page,
        confidence: draft.confidence,
        via: draft.via,
        status,
        snippet: draft.snippet.slice(0, 1000),
      });
      if (res.error?.code === '23514') throw new Error('MIGRATION_020');
      check(res.error, 'save your decision on the citation');
    },

    async clearReferenceChecks(itemIds) {
      for (const part of chunks(itemIds)) {
        const res = await client.from('item_reference_checks').delete().in('item_id', part);
        check(res.error, 'forget which items were read');
      }
    },

    async loadPageTexts(itemId) {
      const texts: string[] = [];
      for (let from = 0; ; from += 200) {
        const { data, error } = await client.from('item_pages').select('page, text').eq('item_id', itemId).order('page').range(from, from + 199);
        check(error, 'load the PDF text');
        for (const r of data ?? []) texts[r.page - 1] = r.text;
        if (!data || data.length < 200) break;
      }
      return Array.from(texts, (t) => t ?? '');
    },

    // ── Links ────────────────────────────────────────────────────────────────
    async listLinks() {
      const rows = await fetchAll(
        (from, to) =>
          client
            .from('item_links')
            .select('from_item_id, to_item_id, origin')
            .order('from_item_id')
            .order('to_item_id')
            .order('origin')
            .range(from, to),
        'load links',
      );
      return rows.map((r) => ({ fromItemId: r.from_item_id, toItemId: r.to_item_id, origin: r.origin as 'manual' | 'text' }));
    },

    async addLink(fromItemId, toItemId) {
      const res = await client
        .from('item_links')
        .upsert({ from_item_id: fromItemId, to_item_id: toItemId, origin: 'manual' }, { onConflict: 'from_item_id,to_item_id,origin', ignoreDuplicates: true });
      check(res.error, 'add the link');
    },

    async removeLink(fromItemId, toItemId) {
      const res = await client
        .from('item_links')
        .delete()
        .eq('from_item_id', fromItemId)
        .eq('to_item_id', toItemId)
        .eq('origin', 'manual');
      check(res.error, 'remove the link');
    },

    // ── Annotations ──────────────────────────────────────────────────────────
    async listAnnotations(itemId) {
      const rows = await fetchAll((from, to) => {
        let q = client.from('annotations').select('*').is('deleted_at', null);
        if (itemId) q = q.eq('item_id', itemId);
        return q.order('created_at').order('id').range(from, to);
      }, 'load annotations');
      return rows.map(toAnnotation);
    },

    async createAnnotation(draft: AnnotationDraft) {
      const row = annotationRow(draft, await uid());
      return toAnnotation(must(await client.from('annotations').insert(row).select('*').single(), 'save the annotation'));
    },

    async importAnnotations(itemId, drafts) {
      // Those already brought in (even if deleted since) are left out: importing again adds only new ones.
      const { data, error } = await client.from('annotations').select('pdf_ref').eq('item_id', itemId).not('pdf_ref', 'is', null);
      check(error, 'load the annotations');
      const known = new Set((data ?? []).map((r) => r.pdf_ref));
      const todo = drafts.filter((d) => d.itemId === itemId && d.pdfRef && !known.has(d.pdfRef));
      const user = await uid();
      const created: Annotation[] = [];
      for (const part of chunks(todo, 200)) {
        const res = await client.from('annotations').insert(part.map((d) => annotationRow(d, user))).select('*');
        check(res.error, 'save the annotations');
        created.push(...(res.data ?? []).map(toAnnotation));
      }
      return created;
    },

    async updateAnnotation(id, patch: AnnotationPatch) {
      const row: Tables['annotations']['Update'] = {};
      if (patch.color !== undefined) row.color = patch.color;
      if (patch.originalColor !== undefined) row.original_color = patch.originalColor;
      if (patch.position !== undefined) row.position = patch.position ? asJson(patch.position) : null;
      if (patch.locator !== undefined) row.locator = patch.locator;
      if (patch.text !== undefined) row.text = patch.text;
      return toAnnotation(must(await client.from('annotations').update(row).eq('id', id).select('*').single(), 'save the annotation'));
    },

    async deleteAnnotation(id) {
      check((await client.from('annotations').update({ deleted_at: now() }).eq('id', id)).error, 'delete the annotation');
    },

    async restoreAnnotation(id) {
      check((await client.from('annotations').update({ deleted_at: null }).eq('id', id)).error, 'restore the annotation');
    },

    async listAnnotationTags() {
      const rows = await fetchAll(
        (from, to) =>
          client.from('annotation_tags').select('annotation_id, tag_id').order('annotation_id').order('tag_id').range(from, to),
        'load annotation tags',
      );
      return rows.map((r) => ({ annotationId: r.annotation_id, tagId: r.tag_id }));
    },

    async setAnnotationTags(annotationId, paths) {
      await replaceTagLinks('annotation', annotationId, paths);
    },

    async attachNoteToAnnotations(itemId, annotationIds) {
      if (annotationIds.length) {
        const res = await client
          .from('note_annotations')
          .upsert(annotationIds.map((annotation_id) => ({ note_id: itemId, annotation_id })), {
            onConflict: 'note_id,annotation_id',
            ignoreDuplicates: true,
          });
        check(res.error, 'attach the note');
      }
      return api.listNoteAnnotations(itemId);
    },

    async listNoteAnnotations(itemId) {
      const { data, error } = await client.from('note_annotations').select('annotation_id').eq('note_id', itemId);
      check(error, 'load the note\'s highlights');
      return (data ?? []).map((r) => r.annotation_id);
    },

    // ── PDF text and search ──────────────────────────────────────────────────
    async savePageTexts(itemId, pages) {
      const rows = pages.map((text, i) => ({ item_id: itemId, page: i + 1, text: cleanText(text).slice(0, 200000) }));
      for (const part of chunks(rows, 50)) {
        const res = await client.from('item_pages').upsert(part, { onConflict: 'item_id,page' });
        check(res.error, 'save the PDF text');
      }
    },

    async findPages(search, itemIds) {
      const tsq = toTsQuery(search);
      if (!tsq || (itemIds && itemIds.length === 0)) return [];
      const { data, error } = await client.rpc('search_pages', itemIds ? { tsq, only_items: itemIds } : { tsq });
      check(error, 'search');
      return (data ?? []).map((row) => ({ itemId: row.item_id, page: row.page, pageCount: row.page_count }));
    },

    async pagePassages(search, pages) {
      const tsq = toTsQuery(search);
      if (!tsq || !pages.length) return [];
      const { data, error } = await client.rpc('page_passages', { tsq, item_ids: pages.map((p) => p.itemId), pages: pages.map((p) => p.page) });
      check(error, 'search');
      // Several passages per page, separated by ⟪⟫; keep those with a marked word.
      return (data ?? []).flatMap((row) =>
        (row.passages ?? '')
          .split('⟪⟫')
          .map((p) => p.replace(/\s+/g, ' ').trim())
          .filter((p) => p.includes('⟦'))
          .map((snippet) => ({ itemId: row.item_id, page: row.page, snippet })),
      );
    },

    async searchPages(search, itemIds) {
      return passagesInBatches(api, search, await api.findPages(search, itemIds));
    },

    // ── The whole library at once (backups) ───────────────────────────────────
    async librarySnapshot() {
      const [live, trash, annotations, tags, itemTags, annotationTags, projects, itemProjects, links, noteRows, profile] = await Promise.all([
        api.listItems(),
        api.listItems({ trash: true }),
        api.listAnnotations(),
        api.listTags(),
        api.listItemTags(),
        api.listAnnotationTags(),
        api.listProjects(),
        api.listItemProjects(),
        api.listLinks(),
        fetchAll(
          (from, to) => client.from('note_annotations').select('note_id, annotation_id').order('note_id').order('annotation_id').range(from, to),
          "load the notes' highlights",
        ),
        api.getProfile(),
      ]);
      const kept = new Set(annotations.map((a) => a.id));
      return {
        items: [...live, ...trash],
        annotations,
        tags,
        itemTags,
        annotationTags: annotationTags.filter((t) => kept.has(t.annotationId)),
        projects,
        itemProjects,
        links,
        noteAnnotations: noteRows.filter((r) => kept.has(r.annotation_id)).map((r) => ({ noteId: r.note_id, annotationId: r.annotation_id })),
        sourceTypes: profile.sourceTypes,
        palette: profile.palette,
      };
    },

    async restoreRecords(r, onProgress) {
      const user_id = await uid();
      const lists = [r.projects, r.tags, r.items, r.annotations, r.itemTags, r.annotationTags, r.itemProjects, r.links, r.noteAnnotations];
      const total = lists.reduce((n, l) => n + l.length, 0);
      let done = 0;
      // Rows that are already there (same key) are skipped, never changed.
      const put = async <T extends object>(table: keyof Tables, rows: T[], onConflict: string) => {
        for (const chunk of chunks(rows, 200)) {
          // eslint-disable-next-line @typescript-eslint/no-explicit-any -- one helper for nine tables
          const res = await (client.from(table) as any).upsert(chunk, { onConflict, ignoreDuplicates: true });
          check(res.error, 'restore the backup');
          done += chunk.length;
          onProgress?.(done, total);
        }
      };
      for (const type of r.sourceTypes) await api.addSourceType(type);
      await put(
        'projects',
        r.projects.map((p) => ({ id: p.id, user_id, parent_id: p.parentId, name: p.name, description: p.description, color: p.color, archived: p.archived, created_at: p.createdAt, updated_at: p.updatedAt })),
        'id',
      );
      await put('tags', r.tags.map((t) => ({ id: t.id, user_id, path: t.path, color: t.color })), 'id');
      // The item a note points to (its anchor) must already be saved when the note is checked
      // (row-level security), so they go in waves: first items that point to nothing new, then the rest.
      const pending = new Map(r.items.map((i) => [i.id, i]));
      while (pending.size) {
        let wave = [...pending.values()].filter((i) => !i.anchorItemId || !pending.has(i.anchorItemId));
        if (!wave.length) wave = [...pending.values()].map((i) => ({ ...i, anchorItemId: null })); // a loop: drop the anchors
        for (const i of wave) pending.delete(i.id);
        await put('items', wave.map((i) => ({ ...itemFields(i), id: i.id, user_id, deleted_at: i.deletedAt, updated_at: i.updatedAt })), 'id');
      }
      await put(
        'annotations',
        r.annotations.map((a) => ({ ...annotationRow(a, user_id), id: a.id, deleted_at: a.deletedAt, created_at: a.createdAt, updated_at: a.updatedAt })),
        'id',
      );
      await put('item_tags', r.itemTags.map((t) => ({ item_id: t.itemId, tag_id: t.tagId })), 'item_id,tag_id');
      await put('annotation_tags', r.annotationTags.map((t) => ({ annotation_id: t.annotationId, tag_id: t.tagId })), 'annotation_id,tag_id');
      await put('item_projects', r.itemProjects.map((p) => ({ item_id: p.itemId, project_id: p.projectId })), 'item_id,project_id');
      await put('item_links', r.links.map((l) => ({ from_item_id: l.fromItemId, to_item_id: l.toItemId, origin: l.origin })), 'from_item_id,to_item_id,origin');
      await put('note_annotations', r.noteAnnotations.map((n) => ({ note_id: n.noteId, annotation_id: n.annotationId })), 'note_id,annotation_id');
    },

    // ── Recently opened ──────────────────────────────────────────────────────
    async markOpened(itemId) {
      const res = await client
        .from('item_activity')
        .upsert({ user_id: await uid(), item_id: itemId, opened_at: now() }, { onConflict: 'user_id,item_id' });
      check(res.error, 'remember the opened item');
    },

    async listRecent(limit = 12) {
      const { data, error } = await client
        .from('item_activity')
        .select('item_id, opened_at')
        .order('opened_at', { ascending: false })
        .limit(limit);
      check(error, 'load recent items');
      return (data ?? []).map((r) => ({ itemId: r.item_id, openedAt: r.opened_at }));
    },

    // ── Comments and suggestions ─────────────────────────────────────────────
    async sendFeedback(draft) {
      const { error } = await client
        .from('feedback')
        .insert({ message: draft.message.trim(), name: optionalText(draft.name), email: optionalText(draft.email) });
      check(error, 'send the message');
    },

    async listFeedback(password) {
      const { data, error } = await client.rpc('feedback_for_admin', { p_password: password });
      if (error?.code === WRONG_PASSWORD) throw new WrongPasswordError();
      check(error, 'load the messages');
      return (data ?? []).map((r) => ({ id: r.id, createdAt: r.created_at, message: r.message, name: r.name, email: r.email }));
    },

    async deleteFeedback(password, id) {
      const { error } = await client.rpc('delete_feedback_for_admin', { p_password: password, p_id: id });
      if (error?.code === WRONG_PASSWORD) throw new WrongPasswordError();
      check(error, 'delete the message');
    },
  };


  /** Items in the trash (all of them, or only `only`) leave Qipu for good; their files go to Drive's trash. */
  async function purge(only: Set<string> | null, onProgress?: (done: number, total: number) => void) {
    const [all, live] = await Promise.all([api.listItems({ trash: true }), api.listItems()]);
    const trashed = only ? all.filter((i) => only.has(i.id)) : all;
    if (!trashed.length) return { removed: 0, filesLeft: 0 };
    const ids = new Set(trashed.map((i) => i.id));
    const inUse = new Set(live.flatMap(storedFileIds));
    const fileIds = new Set(trashed.flatMap(storedFileIds));
    const profile = await api.getProfile();
    let filesLeft = 0;
    if (profile.storage || fileIds.size) {
      // Files first: if Drive is not connected, nothing is removed and the user can connect and retry.
      const token = await driveToken();
      if (profile.storage) for (const c of await listDriveCopies(token)) if (ids.has(c.itemId)) fileIds.add(c.id);
      const todo = [...fileIds].filter((id) => !inUse.has(id));
      let done = 0;
      onProgress?.(0, todo.length);
      // A few at a time: much faster than one by one, and gentle enough for Drive's limits.
      // A file already deleted in Drive counts as done; one Drive refuses is left where it is.
      await eachLimited(todo, 6, async (fileId) => {
        try {
          await trashFile(token, fileId);
        } catch {
          filesLeft++;
        }
        onProgress?.(++done, todo.length);
      });
    }
    // Removing an item also removes its page text, annotations and links, so a batch can be heavy.
    // Small batches; one that still runs out of time ("statement timeout") is split in half.
    const remove = async (part: string[]): Promise<void> => {
      const res = await client.from('items').delete().in('id', part).not('deleted_at', 'is', null);
      if (res.error?.code === '57014' && part.length > 1) {
        const half = Math.ceil(part.length / 2);
        await remove(part.slice(0, half));
        await remove(part.slice(half));
        return;
      }
      check(res.error, 'empty the trash');
    };
    for (const part of chunks([...ids], 10)) await remove(part);
    return { removed: ids.size, filesLeft };
  }

  return api;
}
