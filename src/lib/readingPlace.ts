// Where the person was in a text, remembered on this device so reopening it returns there
// (spec §1: "Reopening a text returns to the page you were on."). For a PDF it is the page number;
// for the text reader (pasted texts, Google Docs) how far down the page was scrolled, from 0 to 1,
// so it still holds at another zoom. Kept in browser storage only: it is a convenience of this
// device, not research data. A link that points somewhere (a highlight, a searched word, a
// citation's page) wins over the remembered place; the readers decide that.

const KEY = 'qipu.readingPlaces';
/** How many texts to remember; the ones opened longest ago are forgotten first. */
const KEEP = 300;

type Places = Record<string, { at: number; when: number }>;

function readAll(): Places {
  try {
    const value: unknown = JSON.parse(localStorage.getItem(KEY) ?? '{}');
    return value && typeof value === 'object' && !Array.isArray(value) ? (value as Places) : {};
  } catch {
    return {};
  }
}

/** Keeps only the `keep` places used most recently. */
export function trimPlaces(places: Places, keep = KEEP): Places {
  const ids = Object.keys(places);
  if (ids.length <= keep) return places;
  const newest = ids.sort((a, b) => places[b].when - places[a].when).slice(0, keep);
  return Object.fromEntries(newest.map((id) => [id, places[id]]));
}

/** The remembered place of an item, or null. */
export function loadReadingPlace(itemId: string): number | null {
  const at = readAll()[itemId]?.at;
  return typeof at === 'number' && Number.isFinite(at) ? at : null;
}

/** The texts read last, newest first (the phone's "Continue reading"). */
export function lastRead(): { id: string; at: number }[] {
  const places = readAll();
  return Object.keys(places)
    .sort((a, b) => (places[b].when ?? 0) - (places[a].when ?? 0))
    .map((id) => ({ id, at: places[id].at }))
    .filter((p) => Number.isFinite(p.at));
}

/** Remembers where the person is in an item. */
export function saveReadingPlace(itemId: string, at: number): void {
  if (!Number.isFinite(at)) return;
  try {
    const places = readAll();
    places[itemId] = { at, when: Date.now() };
    localStorage.setItem(KEY, JSON.stringify(trimPlaces(places)));
  } catch {
    // storage blocked or full (private window): the place just isn't remembered
  }
}

/** True when the address points somewhere in the text (a highlight, a searched word or a page). */
export function linkPointsSomewhere(search: string): boolean {
  const params = new URLSearchParams(search);
  return ['a', 'q', 'p'].some((k) => !!params.get(k));
}
