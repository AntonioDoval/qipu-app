// Images in notes (spec §11, New kinds of sources: Images). A note shows an Image source as a
// standard Markdown image pointing to the image file in the Qipu folder, relative to the note's
// own file in Notes/ ("![Feria de Huancayo](../Feria%20de%20Huancayo_2026.jpg)"), so Obsidian,
// Pandoc and any Markdown reader show the picture. Qipu finds the item by the file's name: the
// note counts as linking to it, and when the image is renamed (its details changed) the notes
// that show it are rewritten.

/** An image destination as written in Markdown: spaces and brackets escaped, the rest kept. */
function encodePath(name: string): string {
  return name.replace(/%/g, '%25').replace(/ /g, '%20').replace(/\(/g, '%28').replace(/\)/g, '%29').replace(/</g, '%3C').replace(/>/g, '%3E');
}

/** An image's Markdown in a note: its title as the description, its file relative to Notes/. */
export function imageMarkdown(item: { title: string; drive: { fileName: string | null } | null }): string | null {
  const name = item.drive?.fileName;
  if (!name) return null;
  const alt = item.title.replace(/[[\]\n]/g, ' ').replace(/\s+/g, ' ').trim();
  return `![${alt}](../${encodePath(name)})`;
}

/** `![…](…)` images in a text (destination as written, from and to), outside code. */
const IMAGE = /!\[([^\]\n]*)\]\(\s*(<[^>\n]+>|[^)\s]+)(?:\s+"[^"\n]*")?\s*\)/g;

/** The file name an image destination points to in the Qipu folder ("../Feria_2026.jpg" → "Feria_2026.jpg"), or null for a web image. */
export function imageFileName(destination: string): string | null {
  let d = destination.trim().replace(/^<|>$/g, '');
  if (/^[a-z][a-z0-9+.-]*:/i.test(d) || d.startsWith('//')) return null; // https:, data:…
  d = d.replace(/^\.\//, '').replace(/^\.\.\//, '');
  if (d.includes('/')) return null; // only files in the Qipu folder itself
  try {
    return decodeURIComponent(d) || null;
  } catch {
    return d || null;
  }
}

/** Every image file a note shows from the Qipu folder, once each. */
export function noteImageFiles(body: string): string[] {
  const names = new Set<string>();
  for (const m of body.matchAll(IMAGE)) {
    const name = imageFileName(m[2]);
    if (name) names.add(name);
  }
  return [...names];
}

/** The note with every image pointing to `oldName` now pointing to `newName` (its description kept). */
export function renameNoteImage(body: string, oldName: string, newName: string): string {
  if (oldName === newName) return body;
  return body.replace(IMAGE, (whole, alt: string, dest: string) =>
    imageFileName(dest) === oldName ? `![${alt}](../${encodePath(newName)})` : whole,
  );
}
