// Qipu's own data shapes. Screens use these, never database rows.
// They do not depend on Supabase, so a future local (offline) backend can produce them too.

import type { Locale } from '@/i18n/locales';

export type ItemKind = 'bibliography' | 'source' | 'note';

/** Bibliography types offered in the UI (CSL names). The database accepts every CSL type, for imports. */
export const BIBLIOGRAPHY_TYPES = [
  'book',
  'chapter',
  'article-journal',
  'thesis',
  'report',
  'paper-conference',
] as const;

/** Built-in source types (translated in the UI). Users can add their own labels. */
export const BUILTIN_SOURCE_TYPES = ['interview', 'document', 'archival', 'webpage', 'post', 'image'] as const;
/** Source types kept from the web: a link, a date accessed and a PDF print (spec §11, New kinds of sources). */
export const WEB_SOURCE_TYPES: readonly string[] = ['webpage', 'post'];

/** Where an item's content is: none, a PDF or an image file in the Qipu folder, or a pasted text. */
export type ContentSource = 'none' | 'drive_pdf' | 'drive_image' | 'pasted';

/** An item whose file is an image (an Image source; spec §11). */
export const isImageItem = (item: Pick<Item, 'contentSource' | 'drive'>) => item.contentSource === 'drive_image' && !!item.drive;

/** A person in CSL: either family/given or a single literal name (e.g. an alias "Doña R."). */
export interface CslName {
  family?: string;
  given?: string;
  literal?: string;
}

/** CSL date: [[year, month?, day?]]. Partial dates are normal ("1987", "2019-03"). */
export interface CslDate {
  'date-parts'?: (number | string)[][];
  literal?: string;
}

/** CSL-JSON fields Qipu uses. Title and type live on the item itself. Unknown fields are kept. */
export interface CslData {
  author?: CslName[];
  editor?: CslName[];
  interviewer?: CslName[];
  issued?: CslDate;
  accessed?: CslDate;
  'container-title'?: string;
  publisher?: string;
  'publisher-place'?: string;
  volume?: string;
  issue?: string;
  page?: string;
  edition?: string;
  DOI?: string;
  ISBN?: string;
  URL?: string;
  archive?: string;
  archive_location?: string;
  medium?: string;
  language?: string;
  abstract?: string;
  /** The user's own general comment on the item (CSL's and BibTeX's standard "annote" field). */
  annote?: string;
  [field: string]: unknown;
}

/** An item's general comment (sources and bibliography), or '' when it has none. */
export function itemComment(item: { csl: CslData }): string {
  return typeof item.csl.annote === 'string' ? item.csl.annote.trim() : '';
}

/** A social media post's own words, copied exactly (its metadata `postText`), or '' when none. */
export function postText(item: { metadata?: Record<string, unknown> }): string {
  const v = item.metadata?.postText;
  return typeof v === 'string' ? v.trim() : '';
}

/** Names of the plain-text subfolder inside the Qipu folder (one per language). */
export const TEXT_FOLDER_NAMES = ['textoplano', 'plaintext', 'textosimples'] as const;

/** Names of the notes subfolder inside the Qipu folder (one per language). */
export const NOTE_FOLDER_NAMES = ['Notas', 'Notes'] as const; // Notas: Spanish and Portuguese
/** Names of the references subfolder inside the Qipu folder: one @citekey.md per annotated or cited work. */
export const REFERENCE_FOLDER_NAMES = ['Referencias', 'References', 'Referências'] as const;
/** Names of the subfolder for notes exported as Google Docs, inside the Qipu folder. */
export const EXPORT_FOLDER_NAMES = ['Exportaciones', 'Exports', 'Exportações'] as const;
/** Qipu's trash folder, inside the Qipu folder: files of items in Qipu's trash wait there. */
export const TRASH_FOLDER_NAMES = ['Papelera', 'Trash', 'Lixeira'] as const;
/** Library backups, inside the Qipu folder: one subfolder per backup (same name in every language). */
export const BACKUP_FOLDER_NAME = 'Backup';

/**
 * What a copy in Drive holds (file over app): a note (in the "Notas" folder, editable in Qipu), a
 * pasted text (next to the PDFs in the Qipu folder; read-only in Qipu, like a PDF), a reference's
 * file (@citekey.md in the "Referencias" folder: its details, highlights and the notes citing it), or
 * the library itself (library.json, CSL-JSON, in the Qipu folder; its item id is "library").
 * Qipu writes them; it never reads them back.
 */
export type MarkdownCopyKind = 'note' | 'text' | 'reference' | 'library';
export const MARKDOWN_COPY_KINDS: readonly MarkdownCopyKind[] = ['note', 'text', 'reference', 'library'];

/** A file Qipu keeps in step in the user's storage (Drive): see MarkdownCopyKind. */
export interface MarkdownCopy {
  fileId: string;
  kind: MarkdownCopyKind;
  itemId: string;
  name: string;
  /** Fingerprint of the content it holds, to tell whether it is current. */
  hash: string;
  /** In Qipu's trash folder (the item is in Qipu's trash). */
  trashed: boolean;
  /** The folders it is in (to move it in and out of the trash folder). */
  parents: string[];
}

/** What a copy should be: name, full text, fingerprint, and whether it belongs in Qipu's trash folder. */
export interface MarkdownCopyDraft {
  kind: MarkdownCopyKind;
  itemId: string;
  name: string;
  content: string;
  hash: string;
  trashed: boolean;
}

export interface DriveFile {
  fileId: string;
  fileName: string | null;
  fileSize: number | null;
  sha256: string | null;
}

/** A Google Doc the user picked in Google's picker. Qipu only reads it, through Drive; it never changes it. */
export interface GoogleDocInfo {
  fileId: string;
  name: string;
  /** When the Doc last changed (ISO). */
  modifiedTime: string;
}

export interface Item {
  id: string;
  kind: ItemKind;
  /** bibliography: CSL type · source: built-in key or the user's label · note: 'note' */
  type: string;
  title: string;
  /** Bibliography only; generated automatically (malinowski1922, malinowski1922b…) and stable. */
  citekey: string | null;
  csl: CslData;
  metadata: Record<string, unknown>;
  /** Notes: Markdown. Pasted-text sources: the text. */
  body: string | null;
  contentSource: ContentSource;
  drive: DriveFile | null;
  pageCount: number | null;
  hasTextLayer: boolean | null;
  /** Notes only: the text this note comments on. */
  anchorItemId: string | null;
  // Derived by the database from csl:
  year: number | null;
  datePrecision: 'year' | 'month' | 'day' | null;
  creatorsText: string;
  sortCreator: string;
  /** Increases on every save; used to detect two tabs editing the same item. */
  revision: number;
  deletedAt: string | null;
  createdAt: string;
  updatedAt: string;
}

/** What is needed to create an item. Everything else is filled in by the database. */
export interface ItemDraft {
  kind: ItemKind;
  type: string;
  title: string;
  csl?: CslData;
  metadata?: Record<string, unknown>;
  body?: string | null;
  contentSource?: ContentSource;
  drive?: DriveFile | null;
  pageCount?: number | null;
  hasTextLayer?: boolean | null;
  anchorItemId?: string | null;
  citekey?: string | null;
  /** Only when importing: keep the date it was added elsewhere (e.g. in Paperpile). */
  createdAt?: string;
}

/** Fields that can be changed with updateItem (title changes go through renameItem). */
export type ItemPatch = Partial<
  Pick<ItemDraft, 'kind' | 'type' | 'csl' | 'metadata' | 'contentSource' | 'drive' | 'pageCount' | 'hasTextLayer' | 'anchorItemId' | 'citekey'>
>;

export interface Tag {
  id: string;
  /** Full path: "andes/ayni". */
  path: string;
  color: string | null;
}

export interface Project {
  id: string;
  parentId: string | null;
  name: string;
  description: string | null;
  color: string;
  archived: boolean;
  createdAt: string;
  updatedAt: string;
}

export type AnnotationKind = 'highlight' | 'square' | 'circle' | 'star' | 'ink' | 'comment';
export type ColorSlot = 1 | 2 | 3 | 4 | 5;

/** One more piece of a highlight that continues elsewhere (possibly on another page). */
export interface HighlightFragment {
  page: number;
  rects: [number, number, number, number][];
  text: string;
  quote?: TextQuote;
}

/**
 * Rectangles, a box, or pen paths, in PDF user-space points (not screen pixels).
 * A highlight can continue in more fragments ("continue highlight"): the first one is `rects` on
 * the annotation's page; the others are in `more`, in the order they were added.
 */
export type AnnotationPosition =
  | { rects: [number, number, number, number][]; more?: HighlightFragment[] }
  | { box: [number, number, number, number] }
  | { paths: [number, number][][] }
  | CommentPosition;

/**
 * A comment: your own words on the page (in `text`). `at` is its top-left corner in PDF points;
 * `show` says whether it appears as visible text on the page or as a small comment icon.
 */
export interface CommentPosition {
  at: [number, number];
  show: 'text' | 'icon';
}

/** W3C TextQuoteSelector plus character offsets in the page (PDF) or whole text (pasted). */
export interface TextQuote {
  exact: string;
  prefix: string;
  suffix: string;
  start?: number;
  end?: number;
}

export interface Annotation {
  id: string;
  itemId: string;
  kind: AnnotationKind;
  color: ColorSlot;
  /** PDF page; null for pasted text. */
  page: number | null;
  position: AnnotationPosition | null;
  quote: TextQuote | null;
  /** A highlight's quoted text, or a comment's own words; for lists and search. */
  text: string | null;
  /** "p. 81", editable. */
  locator: string | null;
  /**
   * Brought in from the PDF's own annotations with "keep the original colors": its exact color
   * ("#ffeb3b"), shown instead of the slot's. It still counts as `color` for filters and names.
   */
  originalColor: string | null;
  /** The PDF annotation it was brought in from ("12R"); null for annotations made in Qipu. */
  pdfRef: string | null;
  deletedAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface AnnotationDraft {
  itemId: string;
  kind: AnnotationKind;
  color: ColorSlot;
  page?: number | null;
  position?: AnnotationPosition | null;
  quote?: TextQuote | null;
  text?: string | null;
  locator?: string | null;
  originalColor?: string | null;
  pdfRef?: string | null;
}

/** To show the Qipu color instead of an original PDF color, also pass `originalColor: null`. */
export type AnnotationPatch = Partial<Pick<AnnotationDraft, 'color' | 'position' | 'locator' | 'text' | 'originalColor'>>;

/** A tag given to an annotation (annotations don't inherit their item's tags; spec §7). */
export interface AnnotationTag {
  annotationId: string;
  tagId: string;
}

export interface ItemTag {
  itemId: string;
  tagId: string;
}

export interface ItemProject {
  itemId: string;
  projectId: string;
}

export interface ItemLink {
  fromItemId: string;
  toItemId: string;
  /** 'text': created by a [[link]] in a note (kept in sync automatically) · 'manual': added by hand. */
  origin: 'manual' | 'text';
}

/** One detected citation of a work by an item (migration 019; docs/ui-spec.md §11). */
export interface ItemReference {
  id: string;
  citingItemId: string;
  /** The cited item; null when the work is not in the library but a DOI or ISBN was found. */
  citedItemId: string | null;
  page: number;
  confidence: 'sure' | 'probable';
  via: 'doi' | 'isbn' | 'title' | 'title-start' | 'title-only' | 'short-title' | 'edition' | 'author-year' | 'manual';
  /** 'auto': found by Qipu · 'confirmed' / 'rejected': the person's decision (a rejected one stays, so it is not suggested again). */
  status: 'auto' | 'confirmed' | 'rejected';
  doi: string | null;
  isbn: string | null;
  snippet: string;
}

/** A citation as found, before it is saved. */
export type ReferenceDraft = Omit<ItemReference, 'id' | 'citingItemId' | 'status'>;

/** An item whose text was already read for citations ('no_text': a scan, or no text stored). */
export interface ReferenceCheck {
  itemId: string;
  state: 'done' | 'no_text';
  checkedAt: string;
}

/** The person's answer about two author names, as written in the items: the same person or not (migration 021). `a` < `b`. */
export interface AuthorMatch {
  a: string;
  b: string;
  same: boolean;
}

/** One place in a PDF's text where a search matched (several per page are possible). */
/** A PDF page that matches a search (the first step of the search; migration 013). */
export interface PageHit {
  itemId: string;
  page: number;
  /** How many pages of this item match (only its first three come back). */
  pageCount: number;
}

/** A passage of a matching PDF page (the second step). */
export interface PagePassage extends PageHit {
  /** Text around the match; matched words are wrapped in ⟦ ⟧ (see splitSnippet). Empty when the
   * page matches but has no passage (yet, while `pending`; or none could be made). */
  snippet: string;
  /** Its passages are still being fetched. */
  pending?: boolean;
}

export interface PaletteSlot {
  color: string;
  name: string | null;
}

export interface Profile {
  id: string;
  email: string;
  fullName: string | null;
  avatarUrl: string | null;
  locale: Locale;
  palette: PaletteSlot[];
  /** The user's own source types (built-in ones are not stored). */
  sourceTypes: string[];
  /** The folder where Qipu keeps the user's files (chosen by the user), or null if not set up yet. */
  storage: StorageLocation | null;
  /** CSL id of the citation style ("apa"…), or "custom" for the .csl file the user uploaded. */
  citationStyle: string;
}

export interface StorageLocation {
  folderId: string;
  folderName: string;
}

/**
 * Which item a stored file belongs to: an invisible label Qipu puts on each PDF ('pdf') and
 * plain-text copy ('plaintext'). `md5` is Drive's fingerprint of the file's content.
 */
export interface LabelledFile {
  fileId: string;
  name: string;
  label: 'pdf' | 'plaintext';
  itemId: string;
  md5: string | null;
}

/** A file in Qipu's trash folder, and the folders it was moved from (empty when unknown). */
export interface TrashedFile {
  fileId: string;
  from: string[];
}

export interface NoteVersion {
  id: string;
  itemId: string;
  title: string;
  body: string | null;
  savedAt: string;
}

export interface RecentItem {
  itemId: string;
  openedAt: string;
}

/** The item changed somewhere else (e.g. another tab) since it was loaded. */
export class ConflictError extends Error {
  constructor(public readonly itemId: string) {
    super('This item was changed somewhere else since you opened it.');
    this.name = 'ConflictError';
  }
}

/** Files cannot be stored until the user has chosen (and Qipu has created) its folder. */
export class StorageNotSetUpError extends Error {
  constructor() {
    super('Choose where Qipu keeps your files first.');
    this.name = 'StorageNotSetUpError';
  }
}

/** The /admin page was given the wrong password (or none has been set yet). */
export class WrongPasswordError extends Error {
  constructor() {
    super('Wrong password.');
    this.name = 'WrongPasswordError';
  }
}

/** Anything else that went wrong while reading or saving. */
export class DataError extends Error {
  constructor(message: string, public readonly cause?: unknown) {
    super(message);
    this.name = 'DataError';
  }
}

/** A note's link to the annotations it was made from. */
export interface NoteAnnotation {
  noteId: string;
  annotationId: string;
}

/**
 * Everything a library backup holds: the whole library, items in the trash included. Not in it:
 * the PDFs (they stay in Drive), the text read from them (it can be read again), deleted
 * annotations, note history and recently opened.
 */
export interface LibrarySnapshot {
  items: Item[];
  annotations: Annotation[];
  tags: Tag[];
  itemTags: ItemTag[];
  annotationTags: AnnotationTag[];
  projects: Project[];
  itemProjects: ItemProject[];
  links: ItemLink[];
  noteAnnotations: NoteAnnotation[];
  sourceTypes: string[];
  palette: PaletteSlot[];
}

/** One backup in Drive: a folder inside Qipu/Backup, named by its date and time. */
export interface BackupFolder {
  folderId: string;
  name: string;
  createdAt: string;
}

/** A file of a backup, as written to Drive. */
export interface BackupFile {
  name: string;
  content: string;
  type: string;
}

/** A comment or suggestion sent from Settings → Help and suggestions. Name and email are optional. */
export interface FeedbackDraft {
  message: string;
  name?: string;
  email?: string;
}

/** A sent message, as the /admin page lists it. */
export interface Feedback {
  id: string;
  createdAt: string;
  message: string;
  name: string | null;
  email: string | null;
}
