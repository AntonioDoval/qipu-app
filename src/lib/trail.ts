// The record behind the top bar's ← Back: the items opened one after another (see useTrail).

/** Where a visit to `id` leaves the record. `back`: the move was a step back. */
export function nextTrail(trail: string[], id: string | null, back: boolean): string[] {
  if (!id) return [];
  if (trail[trail.length - 1] === id) return trail;
  if (back && trail[trail.length - 2] === id) return trail.slice(0, -1);
  if (back) {
    // Back to something further down the record (or not in it): cut it back to there.
    const at = trail.lastIndexOf(id);
    if (at >= 0) return trail.slice(0, at + 1);
  }
  return [...trail, id];
}
