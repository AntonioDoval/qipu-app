// An article's own page, fetched from inside its site by the buttons on a list there: as if the
// person had opened it, and with no permission but the one the buttons already have.

import { grab, type RawPage } from './grab';
import { dspaceItem, fromDspace } from './homePage';

const PAGE_MS = 12_000;
const MOST = 5_000_000;

export async function readHere(address: string): Promise<RawPage | null> {
  if (!URL.canParse(address)) return null;
  const there = new URL(address);
  const plain = (host: string) => host.replace(/^www\./, '');
  if (plain(there.host) !== plain(location.host)) return null;
  const catalogue = dspaceItem(there.pathname);
  try {
    const res = await fetch(location.origin + (catalogue ?? there.pathname + there.search), { signal: AbortSignal.timeout(PAGE_MS) });
    if (!res.ok) return null;
    if (catalogue) return fromDspace(await res.json(), location.origin);
    if (!/html/i.test(res.headers.get('content-type') ?? '')) return null;
    const bytes = await res.arrayBuffer();
    if (bytes.byteLength > MOST) return null;
    return grab(new DOMParser().parseFromString(decode(bytes, res.headers.get('content-type') ?? ''), 'text/html'), res.url || address);
  } catch {
    return null; // offline, refused, too slow
  }
}

/** In its own alphabet: many older journals don't use UTF-8. */
export function decode(bytes: ArrayBuffer, type: string): string {
  const start = new TextDecoder('latin1').decode(bytes.slice(0, 2048));
  const charset = /charset=["']?([\w-]+)/i.exec(type)?.[1] ?? /<meta[^>]+charset=["']?([\w-]+)/i.exec(start)?.[1] ?? 'utf-8';
  try {
    return new TextDecoder(charset).decode(bytes);
  } catch {
    return new TextDecoder().decode(bytes);
  }
}
