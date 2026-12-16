// A copy of opened PDFs in this browser (Cache Storage), so a book is downloaded from Drive once.
// Files in Drive never change under the same id here (Qipu only renames them), so the copy stays valid.
// Best effort: private windows or full storage simply skip the cache.

const CACHE = 'qipu-files-v1';
const key = (fileId: string) => `/qipu-file/${encodeURIComponent(fileId)}`;

export async function cachedFile(fileId: string): Promise<Blob | null> {
  try {
    if (typeof caches === 'undefined') return null;
    const res = await (await caches.open(CACHE)).match(key(fileId));
    return res ? await res.blob() : null;
  } catch {
    return null;
  }
}

export async function rememberFile(fileId: string, blob: Blob): Promise<void> {
  try {
    if (typeof caches === 'undefined') return;
    await (await caches.open(CACHE)).put(key(fileId), new Response(blob, { headers: { 'Content-Type': blob.type || 'application/pdf' } }));
  } catch {
    // no room or not allowed: fine, it will be downloaded again next time
  }
}

/** Forget every cached file (on sign out). */
export async function clearFileCache(): Promise<void> {
  try {
    if (typeof caches !== 'undefined') await caches.delete(CACHE);
  } catch {
    // nothing to do
  }
}
