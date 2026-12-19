'use client';

// The picture of an Image source, for showing it small (a canvas card): read once from its file
// in the Qipu folder and kept for this browser tab.

import { useEffect, useState } from 'react';
import { getData, isImageItem, type Item } from '@/data';

const pictures = new Map<string, Promise<string | null>>();

/** An address the browser can show for this item's image, or null (not an image, or not loaded yet). */
export function usePicture(item: Pick<Item, 'contentSource' | 'drive'> | undefined): string | null {
  const drive = item && isImageItem(item) ? item.drive : null;
  const key = drive?.fileId ?? null;
  const [loaded, setLoaded] = useState<{ key: string; url: string | null } | null>(null);
  useEffect(() => {
    if (!drive || !key) return;
    let alive = true;
    let found = pictures.get(key);
    if (!found) {
      found = getData()
        .readFile(drive)
        .then((blob) => URL.createObjectURL(blob))
        .catch(() => null);
      pictures.set(key, found);
    }
    void found.then((url) => alive && setLoaded({ key, url }));
    return () => {
      alive = false;
    };
  }, [drive, key]);
  return key && loaded?.key === key ? loaded.url : null;
}
