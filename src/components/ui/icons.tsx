// Qipu's icons: one family (Lucide), one line weight, and one place to change them.
// Screens import icons from here, never from 'lucide-react'. To change an icon everywhere, change
// it here: the kinds of item (KIND), the app's places (Library, Trash…), and the plain UI glyphs.
// Colors come from tokens.ts (text-kind-note…), never from here.

import * as L from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import type { ItemKind } from '@/data/types';

/** Line weight of every icon. */
export const ICON_STROKE = 1.7;

function styled(Icon: LucideIcon): LucideIcon {
  const Styled = (props: React.ComponentProps<LucideIcon>) => <Icon strokeWidth={ICON_STROKE} {...props} />;
  Styled.displayName = Icon.displayName;
  return Styled as unknown as LucideIcon;
}

// ── Kinds of item, and the app's places ──────────────────────────────────────
export const NoteIcon = styled(L.PenLine);
export const SourceIcon = styled(L.NotebookPen);
/** Bibliography: a page with a folded corner, for books and articles alike (decided 2026-12-09). */
export const BibliographyIcon = styled(L.File);
/** An open book: kept for books, unused while BOOK_TYPES below is empty. */
export const BookIcon = styled(L.BookOpen);
export const LibraryIcon = styled(L.LibraryBig);
export const TrashIcon = styled(L.Trash2);
export const ProjectIcon = styled(L.Folder);
export const ProjectOpenIcon = styled(L.FolderOpen);
export const TagIcon = styled(L.Tag);
export const DriveIcon = styled(L.HardDrive);
export const OpenExternalIcon = styled(L.ExternalLink);
/** A PDF file (the library's "Has" column, attach and import). */
export const PdfIcon = styled(L.FileText);
/** A matrix: a note of type matrix (§7C). */
export const MatrixIcon = styled(L.Table2);
/** A canvas: a note of type canvas (§7D, coming later). */
export const CanvasIcon = styled(L.LayoutDashboard);

/** One icon per kind of item. */
export const KIND_ICONS: Record<ItemKind, LucideIcon> = { bibliography: BibliographyIcon, source: SourceIcon, note: NoteIcon };
/**
 * Bibliography types shown as an open book instead of a page. Empty for now (decided 2026-12-09):
 * every bibliography item is a page. Put 'book' back in to show books as a book again.
 */
const BOOK_TYPES = new Set<string>();
/** Which icon an item gets: its kind's, the book for the types in BOOK_TYPES, or a matrix's or canvas's. */
export function iconKey(kind: ItemKind, type?: string): ItemKind | 'book' | 'matrix' | 'canvas' {
  if (kind === 'note' && (type === 'matrix' || type === 'canvas')) return type;
  return kind === 'bibliography' && type && BOOK_TYPES.has(type) ? 'book' : kind;
}
export const ITEM_ICONS: Record<ReturnType<typeof iconKey>, LucideIcon> = { ...KIND_ICONS, book: BookIcon, matrix: MatrixIcon, canvas: CanvasIcon };
/** Their colors (Tailwind classes generated from tokens.ts). */
export const KIND_COLORS: Record<ItemKind, string> = { bibliography: 'text-kind-bibliography', source: 'text-kind-source', note: 'text-kind-note' };

// ── Plain UI glyphs ──────────────────────────────────────────────────────────
export const ArrowDown = styled(L.ArrowDown);
export const ArrowLeft = styled(L.ArrowLeft);
export const ArrowUp = styled(L.ArrowUp);
export const Bold = styled(L.Bold);
export const CalendarClock = styled(L.CalendarClock);
export const Check = styled(L.Check);
export const ChevronDown = styled(L.ChevronDown);
export const ChevronRight = styled(L.ChevronRight);
export const ChevronUp = styled(L.ChevronUp);
export const Circle = styled(L.Circle);
export const ClipboardPaste = styled(L.ClipboardPaste);
export const Columns3 = styled(L.Columns3);
export const Copy = styled(L.Copy);
export const Download = styled(L.Download);
export const Eraser = styled(L.Eraser);
export const Fingerprint = styled(L.Fingerprint);
export const Folder = styled(L.Folder);
export const FolderClosed = styled(L.FolderClosed);
export const FolderInput = styled(L.FolderInput);
export const FolderOpen = styled(L.FolderOpen);
export const Hash = styled(L.Hash);
export const Heading1 = styled(L.Heading1);
export const Heading2 = styled(L.Heading2);
export const Heading3 = styled(L.Heading3);
export const Highlighter = styled(L.Highlighter);
export const Inbox = styled(L.Inbox);
export const Italic = styled(L.Italic);
export const Link2 = styled(L.Link2);
export const List = styled(L.List);
export const ListOrdered = styled(L.ListOrdered);
export const Loader2 = styled(L.Loader2);
export const LogOut = styled(L.LogOut);
export const MessageSquare = styled(L.MessageSquare);
export const Minus = styled(L.Minus);
export const MoreHorizontal = styled(L.MoreHorizontal);
export const MousePointer2 = styled(L.MousePointer2);
export const Palette = styled(L.Palette);
export const PanelLeft = styled(L.PanelLeft);
export const PanelRight = styled(L.PanelRight);
export const Pencil = styled(L.Pencil);
export const PenTool = styled(L.PenTool);
export const Plus = styled(L.Plus);
export const RefreshCw = styled(L.RefreshCw);
export const RotateCcw = styled(L.RotateCcw);
export const Search = styled(L.Search);
export const Settings = styled(L.Settings);
export const SlidersHorizontal = styled(L.SlidersHorizontal);
export const Square = styled(L.Square);
export const Star = styled(L.Star);
export const TextQuote = styled(L.TextQuote);
export const AtSign = styled(L.AtSign);
export const Info = styled(L.Info);
export const Type = styled(L.Type);
export const Upload = styled(L.Upload);
export const X = styled(L.X);
