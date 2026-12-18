import type { Item } from './types';

// Where a stored file or folder can be opened by the person (Google Drive today; a local
// desktop version would give a file path instead).

export const storedFileUrl = (fileId: string) => `https://drive.google.com/file/d/${encodeURIComponent(fileId)}/view`;
export const storedFolderUrl = (folderId: string) => `https://drive.google.com/drive/folders/${encodeURIComponent(folderId)}`;

/** The files an item keeps in the user's storage besides its Markdown copy: its PDF or image, and its .txt copy. */
export function storedFileIds(item: Pick<Item, 'contentSource' | 'drive' | 'metadata'>): string[] {
  const pdf = item.contentSource === 'drive_pdf' || item.contentSource === 'drive_image' ? item.drive?.fileId : null;
  const txt = (item.metadata.plainText as { fileId?: string } | undefined)?.fileId;
  return [pdf, txt].filter((id): id is string => !!id);
}
