// The PDFs the extension has fetched and Qipu has not taken yet, by capture number. In IndexedDB:
// chrome.storage takes no files. The window and the background see the same ones.

const OLD_MS = 30 * 24 * 3600 * 1000;
const FILES = 'files';
interface Kept {
  file: Blob;
  at: number;
}

function open(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const r = indexedDB.open('qipu', 1);
    r.onupgradeneeded = () => r.result.createObjectStore(FILES);
    r.onsuccess = () => resolve(r.result);
    r.onerror = () => reject(r.error);
  });
}
async function run<T>(mode: IDBTransactionMode, work: (files: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  const db = await open();
  try {
    return await new Promise((resolve, reject) => {
      const tx = db.transaction(FILES, mode);
      const r = work(tx.objectStore(FILES));
      tx.oncomplete = () => resolve(r.result);
      tx.onabort = () => reject(tx.error);
    });
  } finally {
    db.close();
  }
}

export const putFile = (id: string, file: Blob) => run('readwrite', (f) => f.put({ file, at: Date.now() } satisfies Kept, id));
export const getFile = async (id: string): Promise<Blob | null> => ((await run('readonly', (f) => f.get(id))) as Kept | undefined)?.file ?? null;
export const dropFile = (id: string) => run('readwrite', (f) => f.delete(id));
export const dropAllFiles = () => run('readwrite', (f) => f.clear());

/** Those nothing refers to any more (a window closed without saving), and very old ones. */
export async function tidyFiles(inUse: Set<string>): Promise<void> {
  const ids = (await run('readonly', (f) => f.getAllKeys())) as string[];
  for (const id of ids) {
    const at = ((await run('readonly', (f) => f.get(id))) as Kept | undefined)?.at ?? 0;
    const age = Date.now() - at;
    if (age > OLD_MS || (!inUse.has(id) && age > 3600_000)) await dropFile(id);
  }
}
