// Google Drive calls used by the data layer (never by screens directly).
// Qipu uses the `drive.file` permission: it only sees files and folders it created,
// or that the user picked in Google's picker.

import { DriveNotConnectedError, isMissingScopeError } from '@/lib/google/driveAuth';
import { MARKDOWN_COPY_KINDS, type GoogleDocInfo, type MarkdownCopyKind } from './types';

const API = 'https://www.googleapis.com/drive/v3';
const UPLOAD = 'https://www.googleapis.com/upload/drive/v3';
export const FOLDER_MIME = 'application/vnd.google-apps.folder';

export class DriveError extends Error {
  constructor(message: string, public readonly status: number) {
    super(message);
    this.name = 'DriveError';
  }
}

async function fail(res: Response, what: string): Promise<never> {
  const body = (await res.json().catch(() => null)) as { error?: { message?: string } } | null;
  // Signed in without ticking Drive on Google's screen: treat it as "not connected", so Connect Drive shows.
  if (isMissingScopeError(res.status, body)) throw new DriveNotConnectedError(true);
  throw new DriveError(`Could not ${what} in Google Drive: ${body?.error?.message ?? res.statusText} (${res.status})`, res.status);
}

/** Create a NEW folder. Drive never replaces a folder with the same name: it makes another one. */
export async function createFolder(token: string, name: string, parentId: string | null): Promise<{ id: string; name: string }> {
  const res = await fetch(`${API}/files?fields=id,name`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ name, mimeType: FOLDER_MIME, parents: [parentId ?? 'root'] }),
  });
  if (!res.ok) await fail(res, 'create the folder');
  return (await res.json()) as { id: string; name: string };
}

/**
 * Upload a file into a folder with a resumable upload (works for large books and reports progress).
 * Returns Drive's id, name and size.
 */
export async function uploadFile(
  token: string,
  folderId: string,
  file: Blob,
  name: string,
  onProgress?: (fraction: number) => void,
  appProperties?: Record<string, string>,
): Promise<{ id: string; name: string; size: number }> {
  const type = file.type || 'application/octet-stream';
  const start = await fetch(`${UPLOAD}/files?uploadType=resumable&fields=id,name,size`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json; charset=UTF-8',
      'X-Upload-Content-Type': type,
      'X-Upload-Content-Length': String(file.size),
    },
    body: JSON.stringify({ name, parents: [folderId], ...(appProperties ? { appProperties } : {}) }),
  });
  if (!start.ok) await fail(start, 'start the upload');
  const session = start.headers.get('Location');
  if (!session) throw new DriveError('Google Drive did not return an upload address.', 500);

  const parse = (raw: { id: string; name: string; size?: string }) => ({ id: raw.id, name: raw.name, size: Number(raw.size ?? file.size) });

  // In the browser, XMLHttpRequest reports upload progress; fetch does not.
  if (typeof XMLHttpRequest !== 'undefined') {
    return new Promise((resolve, reject) => {
      const xhr = new XMLHttpRequest();
      xhr.open('PUT', session);
      xhr.setRequestHeader('Content-Type', type);
      xhr.upload.onprogress = (e) => e.lengthComputable && onProgress?.(e.loaded / e.total);
      xhr.onload = () => {
        if (xhr.status >= 200 && xhr.status < 300) resolve(parse(JSON.parse(xhr.responseText)));
        else reject(new DriveError(`Could not upload the file to Google Drive (${xhr.status}).`, xhr.status));
      };
      xhr.onerror = () => reject(new DriveError('The upload to Google Drive was interrupted.', 0));
      xhr.send(file);
    });
  }
  const res = await fetch(session, { method: 'PUT', headers: { 'Content-Type': type }, body: file });
  if (!res.ok) await fail(res, 'upload the file');
  onProgress?.(1);
  return parse((await res.json()) as { id: string; name: string; size?: string });
}

/** Download a file's content (e.g. a PDF for the reader). */
export async function downloadFile(token: string, fileId: string): Promise<Blob> {
  const res = await fetch(`${API}/files/${encodeURIComponent(fileId)}?alt=media`, {
    headers: { Authorization: `Bearer ${token}` },
  });
  if (!res.ok) await fail(res, 'download the file');
  return res.blob();
}

/** Find a folder (not in the trash) with one of these names directly inside `parentId`. */
export async function findFolder(token: string, parentId: string, names: string[]): Promise<{ id: string; name: string } | null> {
  const quote = (s: string) => `'${s.replace(/\\/g, '\\\\').replace(/'/g, "\\'")}'`;
  const q = [
    `${quote(parentId)} in parents`,
    `mimeType = ${quote(FOLDER_MIME)}`,
    'trashed = false',
    `(${names.map((n) => `name = ${quote(n)}`).join(' or ')})`,
  ].join(' and ');
  const res = await fetch(`${API}/files?${new URLSearchParams({ q, fields: 'files(id,name)', pageSize: '10' })}`, {
    headers: { Authorization: `Bearer ${token}` },
  });
  if (!res.ok) await fail(res, 'look for the folder');
  const { files } = (await res.json()) as { files: { id: string; name: string }[] };
  return files[0] ?? null;
}

/** Replace the content of a file Qipu made earlier (keeps its id, name and place). */
export async function replaceFileContent(token: string, fileId: string, file: Blob): Promise<{ id: string; name: string; size: number }> {
  const res = await fetch(`${UPLOAD}/files/${encodeURIComponent(fileId)}?uploadType=media&fields=id,name,size`, {
    method: 'PATCH',
    headers: { Authorization: `Bearer ${token}`, 'Content-Type': file.type || 'application/octet-stream' },
    body: file,
  });
  if (!res.ok) await fail(res, 'update the file');
  const raw = (await res.json()) as { id: string; name: string; size?: string };
  return { id: raw.id, name: raw.name, size: Number(raw.size ?? file.size) };
}

/** Rename a file Qipu made (only the name changes; the id, content and place stay). */
export async function renameFile(token: string, fileId: string, name: string): Promise<{ id: string; name: string; size: number | null }> {
  const res = await fetch(`${API}/files/${encodeURIComponent(fileId)}?fields=id,name,size`, {
    method: 'PATCH',
    headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ name }),
  });
  if (!res.ok) await fail(res, 'rename the file');
  const raw = (await res.json()) as { id: string; name: string; size?: string };
  return { id: raw.id, name: raw.name, size: raw.size !== undefined ? Number(raw.size) : null };
}

/** Copy a file (one the user picked in Google's picker) into a folder, without downloading it. */
export async function copyFile(
  token: string,
  fileId: string,
  name: string,
  folderId: string,
  label?: { label: FileLabel; itemId: string },
): Promise<{ id: string; name: string; size: number | null; md5: string | null }> {
  const res = await fetch(`${API}/files/${encodeURIComponent(fileId)}/copy?fields=id,name,size,md5Checksum`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
    // A copy keeps the original's appProperties (e.g. a label): set the right ones, or clear them.
    body: JSON.stringify({ name, parents: [folderId], appProperties: label ? { qipu: label.label, qipuId: label.itemId } : { qipu: null, qipuId: null } }),
  });
  if (!res.ok) await fail(res, 'copy the file');
  const raw = (await res.json()) as { id: string; name: string; size?: string; md5Checksum?: string };
  return { id: raw.id, name: raw.name, size: raw.size !== undefined ? Number(raw.size) : null, md5: raw.md5Checksum ?? null };
}

// ── Labels: which item a file belongs to ─────────────────────────────────────
// PDFs and their plain-text copies carry appProperties { qipu: 'pdf' | 'plaintext', qipuId: <item id> }
// (invisible in Drive, private to Qipu). With them Qipu always knows which item a file belongs to,
// even after it is renamed or moved, never makes a second .txt for an item, and can tell that a PDF
// being added is already in the library (Drive keeps an MD5 fingerprint of every file).

export type FileLabel = 'pdf' | 'plaintext';

export interface DriveLabelledFile {
  id: string;
  name: string;
  label: FileLabel;
  itemId: string;
  md5: string | null;
}

const quoteQ = (s: string) => `'${s.replace(/\\/g, '\\\\').replace(/'/g, "\\'")}'`;
type RawLabelled = { id: string; name: string; md5Checksum?: string; appProperties?: Record<string, string> };
const toLabelled = (f: RawLabelled): DriveLabelledFile => ({
  id: f.id,
  name: f.name,
  label: f.appProperties?.qipu === 'plaintext' ? 'plaintext' : 'pdf',
  itemId: f.appProperties?.qipuId ?? '',
  md5: f.md5Checksum ?? null,
});

async function listWhere(token: string, q: string, what: string): Promise<DriveLabelledFile[]> {
  const found: DriveLabelledFile[] = [];
  let pageToken: string | undefined;
  do {
    const params = new URLSearchParams({ q, fields: 'nextPageToken, files(id,name,md5Checksum,appProperties)', pageSize: '1000', spaces: 'drive' });
    if (pageToken) params.set('pageToken', pageToken);
    const res = await fetch(`${API}/files?${params}`, { headers: { Authorization: `Bearer ${token}` } });
    if (!res.ok) await fail(res, what);
    const body = (await res.json()) as { nextPageToken?: string; files: RawLabelled[] };
    found.push(...body.files.map(toLabelled).filter((f) => f.itemId));
    pageToken = body.nextPageToken;
  } while (pageToken);
  return found;
}

/** Every labelled PDF and plain-text copy Qipu can see, outside Drive's own trash. */
export function listLabelledFiles(token: string): Promise<DriveLabelledFile[]> {
  return listWhere(
    token,
    "(appProperties has { key='qipu' and value='pdf' } or appProperties has { key='qipu' and value='plaintext' }) and trashed = false",
    'list the files',
  );
}

/** The file with this label for this item (the first one found), or null. */
export async function findLabelledFile(token: string, label: FileLabel, itemId: string): Promise<DriveLabelledFile | null> {
  const q = `appProperties has { key='qipu' and value=${quoteQ(label)} } and appProperties has { key='qipuId' and value=${quoteQ(itemId)} } and trashed = false`;
  return (await listWhere(token, q, 'look for the file'))[0] ?? null;
}

/** Put the label on a file (replacing any other item id it had). */
export async function labelFile(token: string, fileId: string, label: FileLabel, itemId: string): Promise<void> {
  const res = await fetch(`${API}/files/${encodeURIComponent(fileId)}?fields=id`, {
    method: 'PATCH',
    headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ appProperties: { qipu: label, qipuId: itemId } }),
  });
  if (!res.ok) await fail(res, 'label the file');
}

/** Drive's MD5 fingerprint of a file (null when Qipu cannot see it or Drive keeps none). */
export async function fileMd5(token: string, fileId: string): Promise<string | null> {
  const res = await fetch(`${API}/files/${encodeURIComponent(fileId)}?fields=md5Checksum`, { headers: { Authorization: `Bearer ${token}` } });
  if (res.status === 404 || res.status === 403) return null;
  if (!res.ok) await fail(res, 'read the file');
  return ((await res.json()) as { md5Checksum?: string }).md5Checksum ?? null;
}

// ── Copies of notes, pasted texts, references and the library (file over app) ─
// Each copy carries appProperties { qipu: 'note' | 'text' | 'reference' | 'library', qipuId, qipuHash }, so Qipu finds its
// copies wherever they are in the Drive (drive.file only sees Qipu's own files) and knows which are
// current.

export interface DriveCopy {
  id: string;
  kind: MarkdownCopyKind;
  name: string;
  parents: string[];
  itemId: string;
  hash: string;
}

type RawMarkdownCopy = { id: string; name: string; parents?: string[]; appProperties?: Record<string, string> };
const toMarkdownCopy = (f: RawMarkdownCopy): DriveCopy => ({
  id: f.id,
  kind: MARKDOWN_COPY_KINDS.find((k) => k === f.appProperties?.qipu) ?? 'note',
  name: f.name,
  parents: f.parents ?? [],
  itemId: f.appProperties?.qipuId ?? '',
  hash: f.appProperties?.qipuHash ?? '',
});

/** Every copy Qipu made (of notes, pasted texts, references and the library) that is not in Drive's own trash. */
export async function listMarkdownCopies(token: string): Promise<DriveCopy[]> {
  const found: DriveCopy[] = [];
  let pageToken: string | undefined;
  do {
    const params = new URLSearchParams({
      q: `(${MARKDOWN_COPY_KINDS.map((k) => `appProperties has { key='qipu' and value='${k}' }`).join(' or ')}) and trashed = false`,
      fields: 'nextPageToken, files(id,name,parents,appProperties)',
      pageSize: '1000',
      spaces: 'drive',
    });
    if (pageToken) params.set('pageToken', pageToken);
    const res = await fetch(`${API}/files?${params}`, { headers: { Authorization: `Bearer ${token}` } });
    if (!res.ok) await fail(res, 'list the Markdown copies');
    const body = (await res.json()) as { nextPageToken?: string; files: RawMarkdownCopy[] };
    found.push(...body.files.map(toMarkdownCopy).filter((f) => f.itemId));
    pageToken = body.nextPageToken;
  } while (pageToken);
  return found;
}

/** library.json and canvases (.canvas, JSON Canvas) are JSON; every other copy is Markdown. */
const copyMime = (kind: MarkdownCopyKind, name = '') => (kind === 'library' || name.endsWith('.canvas') ? 'application/json' : 'text/markdown');

/** Metadata and content in one request (Drive's multipart upload). */
function multipart(metadata: object, content: string, mime: string): { body: Blob; type: string } {
  const boundary = `qipu${Math.random().toString(36).slice(2)}`;
  const body = new Blob([
    `--${boundary}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n${JSON.stringify(metadata)}\r\n`,
    `--${boundary}\r\nContent-Type: ${mime}; charset=UTF-8\r\n\r\n`,
    content,
    `\r\n--${boundary}--`,
  ]);
  return { body, type: `multipart/related; boundary=${boundary}` };
}

type CopyFields = { kind: MarkdownCopyKind; itemId: string; name: string; hash: string };
const copyProperties = (c: CopyFields) => ({ qipu: c.kind, qipuId: c.itemId, qipuHash: c.hash });

/** A new copy in this folder. */
export async function createMarkdownCopy(token: string, folderId: string, note: CopyFields & { content: string }): Promise<DriveCopy> {
  const { body, type } = multipart(
    { name: note.name, mimeType: copyMime(note.kind, note.name), parents: [folderId], appProperties: copyProperties(note) },
    note.content,
    copyMime(note.kind, note.name),
  );
  const res = await fetch(`${UPLOAD}/files?uploadType=multipart&fields=id,name,parents,appProperties`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}`, 'Content-Type': type },
    body,
  });
  if (!res.ok) await fail(res, 'save the Markdown copy');
  return toMarkdownCopy((await res.json()) as RawMarkdownCopy);
}

/**
 * Update a copy: its name, its content (only when given) and, to follow a note in and out of the
 * trash, its folder. The file keeps its id.
 */
export async function updateMarkdownCopy(
  token: string,
  fileId: string,
  note: CopyFields & { content: string | null },
  move?: { from: string[]; to: string },
): Promise<DriveCopy> {
  const params = new URLSearchParams({ fields: 'id,name,parents,appProperties' });
  if (move) {
    params.set('addParents', move.to);
    if (move.from.length) params.set('removeParents', move.from.join(','));
  }
  const metadata = { name: note.name, appProperties: copyProperties(note) };
  const res =
    note.content === null
      ? await fetch(`${API}/files/${encodeURIComponent(fileId)}?${params}`, {
          method: 'PATCH',
          headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
          body: JSON.stringify(metadata),
        })
      : await (async () => {
          const { body, type } = multipart(metadata, note.content!, copyMime(note.kind, note.name));
          params.set('uploadType', 'multipart');
          return fetch(`${UPLOAD}/files/${encodeURIComponent(fileId)}?${params}`, {
            method: 'PATCH',
            headers: { Authorization: `Bearer ${token}`, 'Content-Type': type },
            body,
          });
        })();
  if (!res.ok) await fail(res, 'update the Markdown copy');
  return toMarkdownCopy((await res.json()) as RawMarkdownCopy);
}

// ── What each device gives the others (browser library, data/browser/sync.ts) ──
// Two files per device, in the "Sync" subfolder, with appProperties { qipu: 'sync', qipuDevice,
// qipuPart, qipuSince, qipuTo }: one list request says whether there is anything new to read.

export interface DeviceFile {
  id: string;
  device: string;
  part: 'library' | 'changes';
  /** It holds that device's changes after `since` and up to `to`. */
  since: number;
  to: number;
  /** What the person calls that device, and when it last synced. */
  name?: string;
  last?: number;
}

type RawDeviceFile = { id: string; trashed?: boolean; modifiedTime?: string; appProperties?: Record<string, string> };
const toDeviceFile = ({ id, modifiedTime, appProperties: p }: RawDeviceFile): DeviceFile => ({
  id,
  device: p?.qipuDevice ?? '',
  part: p?.qipuPart === 'changes' ? 'changes' : 'library',
  since: Number(p?.qipuSince) || 0,
  to: Number(p?.qipuTo) || 0,
  name: p?.qipuName,
  last: Number(p?.qipuLast) || Date.parse(modifiedTime ?? '') || undefined,
});
const deviceLabels = (file: Pick<DeviceFile, 'name' | 'last'>) => ({ ...(file.name ? { qipuName: file.name } : {}), ...(file.last ? { qipuLast: String(file.last) } : {}) });

/** What this device is called and when it last synced, on a file of its own whose content stays as it is. */
export async function labelDeviceFile(token: string, id: string, file: Pick<DeviceFile, 'name' | 'last'>, fileName: string): Promise<void> {
  const res = await fetch(`${API}/files/${encodeURIComponent(id)}?fields=id`, {
    method: 'PATCH',
    headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ name: fileName, appProperties: deviceLabels(file) }),
  });
  if (!res.ok && res.status !== 404) await fail(res, "save this device's name");
}

export async function listDeviceFiles(token: string): Promise<DeviceFile[]> {
  const found: DeviceFile[] = [];
  let pageToken: string | undefined;
  do {
    const params = new URLSearchParams({ q: "appProperties has { key='qipu' and value='sync' } and trashed = false", fields: 'nextPageToken, files(id,modifiedTime,appProperties)', pageSize: '1000', spaces: 'drive' });
    if (pageToken) params.set('pageToken', pageToken);
    const res = await fetch(`${API}/files?${params}`, { headers: { Authorization: `Bearer ${token}` } });
    if (!res.ok) await fail(res, "look for your devices' changes");
    const body = (await res.json()) as { nextPageToken?: string; files: RawDeviceFile[] };
    found.push(...body.files.map(toDeviceFile).filter((f) => f.device));
    pageToken = body.nextPageToken;
  } while (pageToken);
  return found;
}

/** Drive's one-request upload is meant for files up to 5 MB; larger ones go in two steps. */
const ONE_REQUEST = 4_000_000;

/**
 * Write one of this device's files: over `where.id`, or new in `where.folderId`. What it holds and
 * its content change together, or not at all. Null when that file is gone or in Drive's trash.
 */
export async function writeDeviceFile(
  token: string,
  where: { id: string } | { folderId: string },
  file: Omit<DeviceFile, 'id'>,
  fileName: string,
  content: string,
): Promise<DeviceFile | null> {
  const isNew = 'folderId' in where;
  const mime = 'application/json';
  const metadata = {
    name: fileName,
    ...(isNew ? { mimeType: mime, parents: [where.folderId] } : {}),
    appProperties: { qipu: 'sync', qipuDevice: file.device, qipuPart: file.part, qipuSince: String(file.since), qipuTo: String(file.to), ...deviceLabels(file) },
  };
  const address = (type: string) => `${UPLOAD}/files${isNew ? '' : `/${encodeURIComponent(where.id)}`}?uploadType=${type}&fields=id,trashed,appProperties`;
  const method = isNew ? 'POST' : 'PATCH';
  const auth = { Authorization: `Bearer ${token}` };
  const blob = new Blob([content], { type: mime });
  let res: Response;
  if (blob.size <= ONE_REQUEST) {
    const { body, type } = multipart(metadata, content, mime);
    res = await fetch(address('multipart'), { method, headers: { ...auth, 'Content-Type': type }, body });
  } else {
    res = await fetch(address('resumable'), {
      method,
      headers: { ...auth, 'Content-Type': 'application/json; charset=UTF-8', 'X-Upload-Content-Type': mime, 'X-Upload-Content-Length': String(blob.size) },
      body: JSON.stringify(metadata),
    });
    const session = res.ok && res.headers.get('Location');
    if (session) res = await fetch(session, { method: 'PUT', headers: { 'Content-Type': mime }, body: blob });
    else if (res.ok) throw new DriveError('Google Drive did not return an upload address.', 500);
  }
  if (!isNew && res.status === 404) return null;
  if (!res.ok) await fail(res, "save this device's changes");
  const written = (await res.json()) as RawDeviceFile;
  return written.trashed ? null : toDeviceFile(written);
}

// ── Qipu's trash folder ──────────────────────────────────────────────────────
// Files of items in Qipu's trash are moved into the "Papelera"/"Trash" folder inside the Qipu folder,
// remembering where they were (appProperties.qipuFrom: the folder ids), and moved back on restore.

/** The files (not folders) Qipu can see directly inside a folder, with where they came from. */
export async function listFolderFiles(token: string, folderId: string): Promise<{ id: string; from: string[] }[]> {
  const found: { id: string; from: string[] }[] = [];
  let pageToken: string | undefined;
  do {
    const params = new URLSearchParams({
      q: `'${folderId.replace(/'/g, "\\'")}' in parents and mimeType != '${FOLDER_MIME}' and trashed = false`,
      fields: 'nextPageToken, files(id,appProperties)',
      pageSize: '1000',
      spaces: 'drive',
    });
    if (pageToken) params.set('pageToken', pageToken);
    const res = await fetch(`${API}/files?${params}`, { headers: { Authorization: `Bearer ${token}` } });
    if (!res.ok) await fail(res, 'list the trash folder');
    const body = (await res.json()) as { nextPageToken?: string; files: { id: string; appProperties?: Record<string, string> }[] };
    found.push(...body.files.map((f) => ({ id: f.id, from: (f.appProperties?.qipuFrom ?? '').split(',').filter(Boolean) })));
    pageToken = body.nextPageToken;
  } while (pageToken);
  return found;
}

/** The folders or files Qipu can see directly inside a folder, with their names and when they were made. */
export async function listChildren(token: string, folderId: string, what: 'folders' | 'files'): Promise<{ id: string; name: string; createdTime: string }[]> {
  const found: { id: string; name: string; createdTime: string }[] = [];
  let pageToken: string | undefined;
  do {
    const params = new URLSearchParams({
      q: `'${folderId.replace(/'/g, "\\'")}' in parents and mimeType ${what === 'folders' ? '=' : '!='} '${FOLDER_MIME}' and trashed = false`,
      fields: 'nextPageToken, files(id,name,createdTime)',
      pageSize: '1000',
      spaces: 'drive',
    });
    if (pageToken) params.set('pageToken', pageToken);
    const res = await fetch(`${API}/files?${params}`, { headers: { Authorization: `Bearer ${token}` } });
    if (!res.ok) await fail(res, 'list the folder');
    const body = (await res.json()) as { nextPageToken?: string; files: { id: string; name: string; createdTime: string }[] };
    found.push(...body.files);
    pageToken = body.nextPageToken;
  } while (pageToken);
  return found;
}

/**
 * Move a file between folders (it keeps its id, name and content). `from` is stored on the file
 * (appProperties.qipuFrom) to move it back later; null clears it.
 */
export async function moveFile(token: string, fileId: string, move: { add: string[]; remove: string[]; from: string[] | null }): Promise<void> {
  const params = new URLSearchParams({ addParents: move.add.join(','), fields: 'id' });
  if (move.remove.length) params.set('removeParents', move.remove.join(','));
  // Drive allows 124 bytes per property: keep as many folder ids as fit (normally one).
  let from = move.from?.join(',') ?? null;
  while (from && from.length > 110 && from.includes(',')) from = from.slice(0, from.lastIndexOf(','));
  const res = await fetch(`${API}/files/${encodeURIComponent(fileId)}?${params}`, {
    method: 'PATCH',
    headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ appProperties: { qipuFrom: from } }),
  });
  if (!res.ok) await fail(res, 'move the file');
}

/**
 * Move a file to Drive's own trash (Google keeps it there 30 days before deleting it; the user can
 * restore it from Drive). Only for files the user asked Qipu to remove. A file already gone is fine.
 */
export async function trashFile(token: string, fileId: string): Promise<void> {
  for (let attempt = 0; ; attempt++) {
    const res = await fetch(`${API}/files/${encodeURIComponent(fileId)}?fields=id`, {
      method: 'PATCH',
      headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ trashed: true }),
      signal: AbortSignal.timeout(30_000),
    });
    if (res.ok || res.status === 404) return; // 404: already deleted in Drive
    // Too many requests at once: wait a little and try again (twice at most).
    const busy = res.status === 429 || res.status >= 500 || (res.status === 403 && /rate limit/i.test(await res.clone().text()));
    if (!busy || attempt >= 2) await fail(res, 'move the file to the trash');
    await new Promise((r) => setTimeout(r, 1000 * 2 ** attempt));
  }
}

/** A file's or folder's name and parents (null when Qipu cannot see it). */
export async function fileMeta(token: string, fileId: string): Promise<{ id: string; name: string; parents: string[] } | null> {
  const res = await fetch(`${API}/files/${encodeURIComponent(fileId)}?fields=id,name,parents`, {
    headers: { Authorization: `Bearer ${token}` },
  });
  if (res.status === 404 || res.status === 403) return null;
  if (!res.ok) await fail(res, 'read the folder');
  const raw = (await res.json()) as { id: string; name: string; parents?: string[] };
  return { id: raw.id, name: raw.name, parents: raw.parents ?? [] };
}

// ── Google Docs (picked in the picker; read only) ─────────────────────────────

export const GOOGLE_DOC_MIME = 'application/vnd.google-apps.document';

/** A picked Google Doc's name and last change (null when it is gone, in the trash, or no longer reachable). */
export async function googleDocMeta(token: string, fileId: string): Promise<GoogleDocInfo | null> {
  const res = await fetch(`${API}/files/${encodeURIComponent(fileId)}?fields=id,name,modifiedTime,trashed`, {
    headers: { Authorization: `Bearer ${token}` },
  });
  if (res.status === 404 || res.status === 403) return null;
  if (!res.ok) await fail(res, 'read the Google Doc');
  const raw = (await res.json()) as { id: string; name: string; modifiedTime: string; trashed?: boolean };
  return raw.trashed ? null : { fileId: raw.id, name: raw.name, modifiedTime: raw.modifiedTime };
}

/** A new Google Doc in this folder: Drive converts the Word file given (footnotes, styles and lists included). */
export async function createGoogleDocFromWord(token: string, folderId: string, name: string, word: Blob): Promise<{ id: string; name: string }> {
  const boundary = `qipu${Math.random().toString(36).slice(2)}`;
  const metadata = { name, mimeType: 'application/vnd.google-apps.document', parents: [folderId] };
  const body = new Blob([
    `--${boundary}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n${JSON.stringify(metadata)}\r\n`,
    `--${boundary}\r\nContent-Type: ${word.type || 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'}\r\n\r\n`,
    word,
    `\r\n--${boundary}--`,
  ]);
  const res = await fetch(`${UPLOAD}/files?uploadType=multipart&fields=id,name`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}`, 'Content-Type': `multipart/related; boundary=${boundary}` },
    body,
  });
  if (!res.ok) await fail(res, 'make the Google Doc');
  return (await res.json()) as { id: string; name: string };
}

/** A Google Doc converted by Drive into Markdown or a PDF (Drive's limit: 10 MB). */
export async function exportGoogleDoc(token: string, fileId: string, mimeType: 'text/markdown' | 'application/pdf'): Promise<Blob> {
  const res = await fetch(`${API}/files/${encodeURIComponent(fileId)}/export?mimeType=${encodeURIComponent(mimeType)}`, {
    headers: { Authorization: `Bearer ${token}` },
  });
  if (!res.ok) await fail(res, 'convert the Google Doc');
  return res.blob();
}
