// Items made from a Google Doc: what they remember about it, and cleaning Drive's Markdown.

import type { Item } from '@/data/types';

/** Kept in an item's metadata.googleDoc: which Doc it came from and which version it shows. */
export interface GoogleDocLink {
  fileId: string;
  /** When it was first brought into Qipu (ISO). */
  importedAt: string;
  /** The Doc's last change at the time of the import or of the last update (ISO). */
  modifiedTime: string;
}

export function googleDocLink(item: Pick<Item, 'metadata'>): GoogleDocLink | null {
  const g = item.metadata.googleDoc as Partial<GoogleDocLink> | undefined;
  return g && typeof g.fileId === 'string' && typeof g.modifiedTime === 'string'
    ? { fileId: g.fileId, importedAt: typeof g.importedAt === 'string' ? g.importedAt : g.modifiedTime, modifiedTime: g.modifiedTime }
    : null;
}

export function docsUrl(fileId: string): string {
  return `https://docs.google.com/document/d/${encodeURIComponent(fileId)}/edit`;
}

/** Has the Doc changed since the version Qipu shows? */
export function changedSince(link: GoogleDocLink, current: { modifiedTime: string }): boolean {
  return Date.parse(current.modifiedTime) > Date.parse(link.modifiedTime);
}

/**
 * Drive's Markdown of a Doc, ready to keep as text: images (embedded as huge data: addresses) are
 * left out, since Qipu keeps text only for now; the Doc still has them. Trailing spaces and runs of
 * blank lines are tidied.
 */
export function cleanDocMarkdown(md: string): string {
  return (
    md
      .replace(/\r\n?/g, '\n')
      // [image1]: <data:image/png;base64,…>
      .replace(/^\[[^\]\n]+\]:\s*<?data:[^\n]*$/gm, '')
      // ![][image1] · ![alt](data:…)
      .replace(/!\[[^\]\n]*\]\[[^\]\n]*\]/g, '')
      .replace(/!\[[^\]\n]*\]\(<?data:[^)\n]*\)/g, '')
      .replace(/[ \t]+$/gm, '')
      .replace(/\n{3,}/g, '\n\n')
      .trim() + '\n'
  );
}
