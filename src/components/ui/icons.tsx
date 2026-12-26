// Qipu's icons, all in one place. Screens import icons from here, never from an icon library.
// One family, Tabler (decided 2026-12-16), in two styles: FILLED for things and places (kinds and
// types of item, Library, projects, trash, tags, settings) and OUTLINE, at one line weight, for
// actions and controls (buttons, arrows, reader and editor tools). To change an icon everywhere,
// change it here. Colors come from tokens.ts (text-kind-note…), never from here.

import {
  IconAdjustmentsHorizontal,
  IconUserFilled,
  IconArchiveFilled,
  IconArrowDown,
  IconArrowLeft,
  IconArrowUp,
  IconArrowBackUp,
  IconCamera,
  IconAt,
  IconBlockquote,
  IconBold,
  IconBookFilled,
  IconBookmarkFilled,
  IconBrandGoogleDrive,
  IconBrowser,
  IconCloudCheck,
  IconCloudDown,
  IconCloudOff,
  IconCloudUp,
  IconCalendarTime,
  IconCheck,
  IconListCheck,
  IconChevronDown,
  IconChevronRight,
  IconChevronUp,
  IconCircle,
  IconClipboardText,
  IconColumns3,
  IconCopy,
  IconDeviceDesktop,
  IconDeviceLaptop,
  IconDots,
  IconDownload,
  IconEraser,
  IconExternalLink,
  IconFile,
  IconFileDescriptionFilled,
  IconFileText,
  IconPhoto,
  IconFileTextFilled,
  IconFingerprint,
  IconFolderFilled,
  IconFolderOpenFilled,
  IconFolderSymlink,
  IconH1,
  IconH2,
  IconH3,
  IconHash,
  IconHighlightFilled,
  IconInboxFilled,
  IconInfoCircle,
  IconItalic,
  IconLayoutDashboardFilled,
  IconLayoutSidebar,
  IconLayoutSidebarRight,
  IconLetterT,
  IconLibraryFilled,
  IconLink,
  IconList,
  IconListNumbers,
  IconLoader2,
  IconLogout,
  IconMessage2,
  IconMessageFilled,
  IconMinus,
  IconMoon,
  IconPalette,
  IconPencil,
  IconPencilFilled,
  IconPhotoFilled,
  IconThumbUpFilled,
  IconPlus,
  IconFocusCentered,
  IconArrowRight,
  IconArrowsHorizontal,
  IconBooks,
  IconChevronLeft,
  IconNote,
  IconBoxMargin,
  IconZoomIn,
  IconZoomOut,
  IconPointer,
  IconPresentationFilled,
  IconQuoteFilled,
  IconRefresh,
  IconReportAnalyticsFilled,
  IconRotate,
  IconSchoolFilled,
  IconScribble,
  IconSearch,
  IconSettingsFilled,
  IconSquare,
  IconStar,
  IconSun,
  IconTableFilled,
  IconTagFilled,
  IconTopologyStar3,
  IconTrashFilled,
  IconUpload,
  IconPaperclip,
  IconWorld,
  IconWorldFilled,
  IconX,
} from '@tabler/icons-react';
import type { Icon as TablerIcon } from '@tabler/icons-react';
import type { ItemKind } from '@/data/types';

/** Line weight of every outline icon (a screen may pass strokeWidth to change it). */
export const ICON_STROKE = 1.7;

/** Any Qipu icon: takes size, className, strokeWidth (outline only) and the usual SVG props. */
export type QipuIcon = TablerIcon;
/** An icon of a kind or type of item (filled). */
export type ItemIcon = QipuIcon;

/** An outline icon at Qipu's line weight. */
function outline(Icon: TablerIcon): QipuIcon {
  const Outline = (props: React.ComponentProps<TablerIcon>) => <Icon stroke={ICON_STROKE} {...props} />;
  Outline.displayName = Icon.displayName;
  return Outline as unknown as QipuIcon;
}

// ── Kinds of item: one general icon each (kind filters, upload, and types without their own icon) ──
export const BibliographyIcon: ItemIcon = IconFileTextFilled;
export const SourceIcon: ItemIcon = IconQuoteFilled;
export const NoteIcon: ItemIcon = IconPencilFilled;

// ── Types of item: one icon each ─────────────────────────────────────────────
export const BookIcon: ItemIcon = IconBookFilled;
/** A matrix: a note of type matrix (§7C). */
export const MatrixIcon: ItemIcon = IconTableFilled;
/** A canvas: a note of type canvas (§7D). */
export const CanvasIcon: ItemIcon = IconLayoutDashboardFilled;

/**
 * The icon of each type. A type that is not here (an imported bibliography type, a source type the
 * person added) shows its kind's general icon. Bibliography types are CSL names; a text note is 'note'.
 */
const TYPE_ICONS: Record<ItemKind, Record<string, ItemIcon>> = {
  bibliography: {
    book: BookIcon,
    chapter: IconBookmarkFilled,
    'article-journal': IconFileTextFilled,
    thesis: IconSchoolFilled,
    report: IconReportAnalyticsFilled,
    'paper-conference': IconPresentationFilled,
  },
  source: {
    interview: IconMessageFilled,
    document: IconFileDescriptionFilled,
    archival: IconArchiveFilled,
    webpage: IconWorldFilled,
    post: IconThumbUpFilled,
    image: IconPhotoFilled,
  },
  note: { note: NoteIcon, matrix: MatrixIcon, canvas: CanvasIcon },
};

/** One general icon per kind of item. */
export const KIND_ICONS: Record<ItemKind, ItemIcon> = { bibliography: BibliographyIcon, source: SourceIcon, note: NoteIcon };
/** Which icon an item gets: "kind/type" when its type has its own icon, otherwise its kind. */
export function iconKey(kind: ItemKind, type?: string): string {
  return type && TYPE_ICONS[kind][type] ? `${kind}/${type}` : kind;
}
/** Every item icon, by iconKey. */
export const ITEM_ICONS: Record<string, ItemIcon> = {
  ...KIND_ICONS,
  ...Object.fromEntries(
    (Object.keys(TYPE_ICONS) as ItemKind[]).flatMap((kind) =>
      Object.entries(TYPE_ICONS[kind]).map(([type, icon]) => [`${kind}/${type}`, icon]),
    ),
  ),
};
/** Their colors (Tailwind classes generated from tokens.ts). */
export const KIND_COLORS: Record<ItemKind, string> = {
  bibliography: 'text-kind-bibliography',
  source: 'text-kind-source',
  note: 'text-kind-note',
};

// ── The app's places (filled) ────────────────────────────────────────────────────
export const LibraryIcon: QipuIcon = IconLibraryFilled;
export const TrashIcon: QipuIcon = IconTrashFilled;
export const PersonIcon: QipuIcon = IconUserFilled;
export const ProjectIcon: QipuIcon = IconFolderFilled;
export const ProjectOpenIcon: QipuIcon = IconFolderOpenFilled;
export const TagIcon: QipuIcon = IconTagFilled;
/** Google Drive (outline: Tabler has no filled Drive). */
export const DriveIcon = outline(IconBrandGoogleDrive);
/** Whether the work in this browser is in Drive (bottom of the sidebar). */
export const CloudSavedIcon = outline(IconCloudCheck);
export const CloudSavingIcon = outline(IconCloudUp);
export const CloudArrivingIcon = outline(IconCloudDown);
export const CloudOffIcon = outline(IconCloudOff);
export const OpenExternalIcon = outline(IconExternalLink);
/** A PDF file (the library's "Has" column, attach and import). */
/** The page itself, in the phone's reader (beside Type, its words as running text). */
export const PageIcon = outline(IconFile);
export const PdfIcon = outline(IconFileText);
/** An image file (the library's "Has" column). */
export const ImageFileIcon = outline(IconPhoto);

// ── Plain UI glyphs: outline, except folders, inbox, settings (places) and highlights ─────
export const ArrowDown = outline(IconArrowDown);
export const ArrowLeft = outline(IconArrowLeft);
export const ArrowUp = outline(IconArrowUp);
export const Bold = outline(IconBold);
export const BrowserIcon = outline(IconBrowser);
export const CalendarClock = outline(IconCalendarTime);
export const Check = outline(IconCheck);
export const CheckCitationsIcon = outline(IconListCheck);
export const ChevronDown = outline(IconChevronDown);
export const ChevronRight = outline(IconChevronRight);
export const ChevronUp = outline(IconChevronUp);
export const Circle = outline(IconCircle);
export const ClipboardPaste = outline(IconClipboardText);
export const Columns3 = outline(IconColumns3);
export const Copy = outline(IconCopy);
export const DesktopIcon = outline(IconDeviceDesktop);
export const Download = outline(IconDownload);
// theme switch: Light · Dark · System
export const SunIcon = outline(IconSun);
export const MoonIcon = outline(IconMoon);
export const LaptopIcon = outline(IconDeviceLaptop);
export const Eraser = outline(IconEraser);
export const Fingerprint = outline(IconFingerprint);
export const Folder: QipuIcon = IconFolderFilled;
export const FolderClosed: QipuIcon = IconFolderFilled;
export const FolderInput = outline(IconFolderSymlink);
export const FolderOpen: QipuIcon = IconFolderOpenFilled;
export const Hash = outline(IconHash);
export const Heading1 = outline(IconH1);
export const Heading2 = outline(IconH2);
export const Heading3 = outline(IconH3);
/** Highlights (reader tool, the library's annotations mark, import): filled, decided 2026-12-16. */
export const Highlighter: QipuIcon = IconHighlightFilled;
export const Inbox: QipuIcon = IconInboxFilled;
export const Italic = outline(IconItalic);
export const LanguageIcon = outline(IconWorld);
export const Link2 = outline(IconLink);
export const GraphIcon = outline(IconTopologyStar3);
export const List = outline(IconList);
export const ListOrdered = outline(IconListNumbers);
export const Loader2 = outline(IconLoader2);
export const LogOut = outline(IconLogout);
export const MessageSquare = outline(IconMessage2);
export const Minus = outline(IconMinus);
export const MoreHorizontal = outline(IconDots);
export const MousePointer2 = outline(IconPointer);
export const Palette = outline(IconPalette);
export const PanelLeft = outline(IconLayoutSidebar);
export const PanelRight = outline(IconLayoutSidebarRight);
export const Pencil = outline(IconPencil);
export const PenTool = outline(IconScribble);
export const Plus = outline(IconPlus);
export const RefreshCw = outline(IconRefresh);
export const RotateCcw = outline(IconRotate);
export const Search = outline(IconSearch);
export const Settings: QipuIcon = IconSettingsFilled;
export const SlidersHorizontal = outline(IconAdjustmentsHorizontal);
export const Square = outline(IconSquare);
export const Star = outline(IconStar);
export const TextQuote = outline(IconBlockquote);
export const AtSign = outline(IconAt);
export const Info = outline(IconInfoCircle);
export const Type = outline(IconLetterT);
export const Upload = outline(IconUpload);
/** Attach PDF (a reference without a file). */
export const AttachIcon = outline(IconPaperclip);
export const X = outline(IconX);
// on the phone: take a photo, undo in a note
export const CameraIcon = outline(IconCamera);
export const UndoIcon = outline(IconArrowBackUp);
// zoom on a canvas
export const ZoomIn = outline(IconZoomIn);
export const ZoomOut = outline(IconZoomOut);
export const FitView = outline(IconFocusCentered);
// a canvas's groups and arrow ends
export const GroupIcon = outline(IconBoxMargin);
export const ArrowEndIcon = outline(IconArrowRight);
export const ArrowBothIcon = outline(IconArrowsHorizontal);
// the new-card dialog: free text, a text card, something from the library
export const ChevronLeft = outline(IconChevronLeft);
export const TextCardIcon = outline(IconNote);
export const FromLibraryIcon = outline(IconBooks);
