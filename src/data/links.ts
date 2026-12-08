// Where a stored file or folder can be opened by the person (Google Drive today; a local
// desktop version would give a file path instead).

export const storedFileUrl = (fileId: string) => `https://drive.google.com/file/d/${encodeURIComponent(fileId)}/view`;
export const storedFolderUrl = (folderId: string) => `https://drive.google.com/drive/folders/${encodeURIComponent(folderId)}`;
