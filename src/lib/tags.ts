// Tag paths: "andes/ayni". Same rule as the database check on tags.path.

const TAG_PATH = /^[^\s/#]+(\/[^\s/#]+)*$/;

export function isValidTagPath(path: string): boolean {
  return path.length > 0 && path.length <= 200 && TAG_PATH.test(path);
}

/** "#Andes/ayni " → "Andes/ayni". Returns null if it is not a valid path. */
export function normalizeTagPath(input: string): string | null {
  const path = input.trim().replace(/^#+/, '');
  return isValidTagPath(path) ? path : null;
}

/** "a/b/c" → ["a", "a/b", "a/b/c"]: the tag and all its parents. */
export function tagAndParents(path: string): string[] {
  const parts = path.split('/');
  return parts.map((_, i) => parts.slice(0, i + 1).join('/'));
}

/** True when `path` is `ancestor` itself or lies under it ("andes/ayni" is under "andes"). */
export function isTagUnder(path: string, ancestor: string): boolean {
  const p = path.toLowerCase();
  const a = ancestor.toLowerCase();
  return p === a || p.startsWith(a + '/');
}

/** A tag's color, or its nearest parent's when it has none (tags inherit colors). */
export function effectiveTagColor(path: string, colorByPath: Map<string, string | null>): string | null {
  const parts = path.toLowerCase().split('/');
  for (let n = parts.length; n > 0; n--) {
    const c = colorByPath.get(parts.slice(0, n).join('/'));
    if (c) return c;
  }
  return null;
}

// Tags cannot contain spaces (in notes a #tag ends at the first space), so a space is stored as
// "_" and shown as a space everywhere: the user sees "Tesis grado"; in a note it is #Tesis_grado.

/** How a tag (or one level of it) is shown: "Tesis_grado" → "Tesis grado". */
export function tagLabel(path: string): string {
  return path.replace(/_/g, ' ');
}

/** What the user typed (or an imported label) → a valid tag path: "Tesis grado" → "Tesis_grado". */
export function toTagPath(input: string): string | null {
  const path = input
    .trim()
    .replace(/^#+/, '')
    .replace(/\s*\/\s*/g, '/')
    .replace(/[\s#]+/g, '_')
    .replace(/\/{2,}/g, '/')
    .replace(/^\/|\/$/g, '');
  return path && isValidTagPath(path) ? path : null;
}
