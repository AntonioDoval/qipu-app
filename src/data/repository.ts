// The contract between Qipu's screens and its storage.
// Screens only call these methods. Today they are implemented with Supabase (./supabase.ts);
// a future offline desktop version would implement the same interface with local storage.

import type {
  Annotation,
  BackupFile,
  BackupFolder,
  DriveFile,
  LibrarySnapshot,
  StorageLocation,
  AnnotationDraft,
  AnnotationPatch,
  AnnotationTag,
  GoogleDocInfo,
  Item,
  ItemDraft,
  ItemLink,
  ItemReference,
  AuthorMatch,
  ReferenceCheck,
  ReferenceDraft,
  ItemPatch,
  ItemProject,
  ItemTag,
  MarkdownCopy,
  MarkdownCopyDraft,
  TrashedFile,
  LabelledFile,
  NoteVersion,
  PaletteSlot,
  Profile,
  Project,
  RecentItem,
  Feedback,
  FeedbackDraft,
  PageHit,
  PagePassage,
  Tag,
} from './types';
import type { SyncOptions, SyncResult } from './browser/sync';
import type { Onboarding } from '@/lib/onboarding';
import type { ParsedSearch } from '@/lib/searchWords';

/** Only when the library lives in this browser (the browser-data trial). */
export interface BrowserLibrary {
  /** Since when there are changes that no backup in Drive has (null: Drive has everything), and a count of all changes. */
  /** `mine`: this device's last change, to compare with what the others can read (SyncResult.sentTo). */
  unsaved(): Promise<{ since: string | null; changes: number; mine: number }>;
  /** A backup in Drive has everything up to this count of changes. */
  markSaved(changes: number): Promise<void>;
  /** Delete the library from this browser; every Qipu tab goes to the front page. Drive is not touched. */
  erase(): Promise<void>;
  /**
   * One library on every device: take what the person's other devices left in Drive and leave there
   * what changed here (browser/sync.ts). Throws like the rest when Drive cannot be used.
   */
  syncDevices(options: SyncOptions): Promise<SyncResult>;
  /** Its files go to Drive's trash. What it did stays, here and on the others. DeviceNotReadError: sync first. */
  removeDevice(id: string): Promise<void>;
  /** What this device is called; it reaches Drive with the next syncDevices. False when there is no name in it. */
  nameDevice(name: string): boolean;
}

export interface QipuData {
  inBrowser?: BrowserLibrary;

  // ── Profile and settings ──────────────────────────────────────────────────
  getProfile(): Promise<Profile>;
  /** Five slots (keys 1–5). */
  updatePalette(palette: PaletteSlot[]): Promise<void>;
  /** Remember a source type the user created ("Price list"). */
  addSourceType(label: string): Promise<void>;
  /**
   * Choose the citation style: a built-in style's CSL id, or "custom". `customStyle` (a .csl file's
   * XML) replaces the uploaded style; it is kept when switching to a built-in style, to go back to it.
   */
  setCitationStyle(style: string, customStyle?: string): Promise<void>;
  /** The uploaded .csl style, or null. */
  getCustomStyle(): Promise<string | null>;
  /** What this person has seen of the tour, and their Getting started list. Kept in the account. */
  getOnboarding(): Promise<Onboarding>;
  saveOnboarding(state: Onboarding): Promise<void>;

  // ── Files (Google Drive today; a local folder in a future desktop version) ──
  /**
   * Create a NEW folder for Qipu's files, named and placed where the user chose (parent null = top
   * of the drive), and remember it. Never reuses or overwrites an existing folder.
   */
  createStorageFolder(name: string, parentId: string | null): Promise<StorageLocation>;
  /** Upload a file into the user's Qipu folder (throws StorageNotSetUpError if there is none yet). */
  storeFile(file: Blob, name: string, options?: { onProgress?: (fraction: number) => void }): Promise<DriveFile>;
  /** Read a stored file back (e.g. a PDF for the reader). */
  readFile(file: DriveFile): Promise<Blob>;
  /** The plain-text copy of a PDF (storeTextCopy). Not kept in this browser: it goes to the database. */
  readTextCopy(file: DriveFile): Promise<string>;
  /**
   * Keep a plain-text copy of a document in the user's own storage, inside the Qipu folder's
   * "textoplano" / "plaintext" subfolder (either name is recognised; a missing one is created
   * as `folderName`). Never two per item: it overwrites `replace` (the copy the item remembers) or,
   * failing that, the copy labelled with `itemId`; only when there is none is a new one made.
   */
  storeTextCopy(text: string, name: string, options: { folderName: string; itemId: string; replace?: DriveFile | null }): Promise<DriveFile>;
  /** Every labelled PDF and plain-text copy (which item each belongs to, and its MD5). */
  listLabelledFiles(): Promise<LabelledFile[]>;
  /** Label a stored file with the item it belongs to. */
  labelStoredFile(fileId: string, label: LabelledFile['label'], itemId: string): Promise<void>;
  /** Drive's MD5 fingerprint of a file in the user's Drive (null when unknown). */
  storedFileMd5(fileId: string): Promise<string | null>;
  /**
   * Copy a file the user picked in their Drive into the Qipu folder (the original is not touched).
   * With `label`, the copy carries it from the start (see labelStoredFile).
   */
  copyIntoStorage(sourceFileId: string, name: string, label?: { label: LabelledFile['label']; itemId: string }): Promise<DriveFile>;
  /** Give a stored file a new name (never moves or deletes it). */
  renameStoredFile(file: DriveFile, name: string): Promise<DriveFile>;
  /**
   * The Markdown copies of notes and pasted texts kept in the user's storage (file over app). Throws
   * StorageNotSetUpError when there is no Qipu folder yet.
   */
  listMarkdownCopies(): Promise<MarkdownCopy[]>;
  /**
   * Write a copy: create it (existing null) or update it in place — new text (only when the
   * fingerprint changed), new name, and into or out of the trash folder. Never deletes a file.
   * `folderNames`: names for folders that do not exist yet ("Notas" / "Referencias" / "Papelera" in Spanish).
   */
  writeMarkdownCopy(draft: MarkdownCopyDraft, existing: MarkdownCopy | null, folderNames: { notes: string; references: string; trash: string }): Promise<MarkdownCopy>;
  /** Qipu's trash folder in the user's storage (null while it does not exist, or with no Qipu folder). */
  trashFolderId(): Promise<string | null>;
  /** The files directly in Qipu's trash folder (none while it does not exist). */
  listTrashFolder(): Promise<TrashedFile[]>;
  /**
   * Move a stored file (a PDF) into Qipu's trash folder, made with this name if missing, remembering
   * where it was. Nothing happens when it is already there. Never deletes it.
   */
  moveStoredFileToTrash(fileId: string, trashFolderName: string): Promise<void>;
  /** Move a file out of Qipu's trash folder, back where it was (the Qipu folder when unknown). */
  moveStoredFileOutOfTrash(file: TrashedFile): Promise<void>;
  // ── Library backups (Qipu/Backup/<date>/ in the user's storage) ─────────
  /** Write one backup: a new folder with these files (the Backup folder is made if missing). */
  writeBackup(folderName: string, files: BackupFile[]): Promise<BackupFolder>;
  /** Bring a backup up to date: its files get this content (the browser-data trial; same files as writeBackup). */
  updateBackup(folderId: string, files: BackupFile[]): Promise<void>;
  /** The backups in the Backup folder, newest first (none while it does not exist). */
  listBackups(): Promise<BackupFolder[]>;
  /** One file of a backup as text; null when that backup has no such file. */
  readBackupFile(folderId: string, fileName: string): Promise<string | null>;
  /** Move a whole backup to the storage's own trash (Drive keeps it 30 days). */
  trashBackup(folderId: string): Promise<void>;
  // ── Google Docs (read only: Qipu never changes a Doc) ────────────────────
  /** A picked Doc's name and last change; null when it is gone or Qipu can no longer open it. */
  googleDocInfo(fileId: string): Promise<GoogleDocInfo | null>;
  /** A picked Doc's text as Markdown (Drive converts it). */
  readGoogleDoc(fileId: string): Promise<GoogleDocInfo & { markdown: string }>;
  /** A picked Doc as a PDF (Drive converts it). */
  googleDocPdf(fileId: string): Promise<Blob>;
  /**
   * A new Google Doc made from a Word file (a note exported), in the "Exportaciones" subfolder of the
   * Qipu folder (made with `folderName` if missing). Its address, or null where there is no real Drive (the sample).
   */
  saveAsGoogleDoc(name: string, word: Blob, folderName: string): Promise<{ fileId: string; url: string | null }>;
  /** The first free citekey for this base: base, base+b, base+c… */
  freeCitekey(base: string): Promise<string>;

  // ── Items (bibliography, sources, notes) ──────────────────────────────────
  /** Everything not in the trash, or only what is in the trash. */
  listItems(options?: { trash?: boolean }): Promise<Item[]>;
  /** How many items are in the trash (just the number: cheap). */
  countTrash(): Promise<number>;
  getItem(id: string): Promise<Item | null>;
  createItem(draft: ItemDraft): Promise<Item>;
  /** Pass `expectedRevision` to refuse the save if the item changed elsewhere (throws ConflictError). */
  updateItem(id: string, patch: ItemPatch, expectedRevision?: number): Promise<Item>;
  /** Replace a pasted text's words (e.g. brought up to date from its Google Doc) and its metadata. */
  replacePastedText(id: string, body: string, metadata: Record<string, unknown>): Promise<Item>;
  /** Changes the title and rewrites [[Old title]] in every note that links to the item. */
  renameItem(id: string, title: string): Promise<Item>;
  /** Move to the trash (kept 30 days). Never touches Google Drive. */
  trashItems(ids: string[]): Promise<void>;
  restoreItems(ids: string[]): Promise<void>;
  /**
   * Empty Qipu's trash, only when the user asks: every item in it leaves Qipu for good, with its
   * annotations, tags, project places and links. Its files in the user's storage (PDF, .txt and .md
   * copies) go to Drive's own trash, where Google keeps them 30 days; a file still used by an item
   * outside the trash is left alone. `filesLeft`: files Drive refused to move (they stay where they were).
   * `onProgress` hears how many files have been dealt with, out of how many.
   */
  emptyTrash(onProgress?: (done: number, total: number) => void): Promise<{ removed: number; filesLeft: number }>;
  /**
   * Undo an upload, only when the user asks (Cancel in the upload dialog): these items leave Qipu for
   * good, as when emptying the trash, and their files in the Qipu folder go to Drive's own trash.
   */
  discardItems(ids: string[]): Promise<{ removed: number; filesLeft: number }>;
  /**
   * Start over (for testing, while Qipu holds no real data): deletes every project and tag and moves
   * every item to the trash (nothing is deleted for good; files in Drive are not touched).
   */
  clearLibrary(): Promise<{ items: number; projects: number; tags: number }>;

  // ── Notes ─────────────────────────────────────────────────────────────────
  /**
   * Save a note's title and Markdown. Refuses (ConflictError) if the note changed elsewhere.
   * Also brings the note's tags and [[links]] in line with its text.
   */
  saveNote(id: string, content: { title: string; body: string }, expectedRevision: number): Promise<Item>;
  listNoteVersions(noteId: string): Promise<NoteVersion[]>;

  // ── Tags ──────────────────────────────────────────────────────────────────
  listTags(): Promise<Tag[]>;
  /** All item ↔ tag pairs (notes' tags come from their text). */
  listItemTags(): Promise<ItemTag[]>;
  /** Replace an item's tags (not for notes: their tags come from the text). Creates missing tags. */
  setItemTags(itemId: string, paths: string[]): Promise<void>;
  /** Add one tag to several items (multi-select). Notes get "#path" appended to their text. */
  addTagToItems(itemIds: string[], path: string): Promise<void>;
  /**
   * Take one tag off several items (to undo a drop or addTagToItems). Notes lose the "#path" that
   * ends their text, as addTagToItems wrote it; a #path written elsewhere in a note stays.
   */
  removeTagFromItems(itemIds: string[], path: string): Promise<void>;
  /** Rename a tag and everything under it, also inside note text. */
  renameTag(oldPath: string, newPath: string): Promise<void>;
  setTagColor(tagId: string, color: string | null): Promise<void>;
  /**
   * Delete a tag and the tags under it: items and highlights lose it; in notes, "#tag" stays as a
   * plain word (without #). Nothing else is deleted.
   */
  deleteTag(path: string): Promise<void>;
  /** Color a tag by its path; creates it if it only existed as a parent ("andes" of "andes/ayni"). */
  setTagColorByPath(path: string, color: string | null): Promise<Tag>;

  // ── Projects ──────────────────────────────────────────────────────────────
  listProjects(): Promise<Project[]>;
  createProject(input: { name: string; parentId?: string | null; description?: string | null; color?: string }): Promise<Project>;
  updateProject(id: string, patch: Partial<Pick<Project, 'name' | 'parentId' | 'description' | 'color' | 'archived'>>): Promise<Project>;
  /** Deletes the project only: its items stay, subprojects move up a level. */
  deleteProject(id: string): Promise<void>;
  listItemProjects(): Promise<ItemProject[]>;
  setItemProjects(itemId: string, projectIds: string[]): Promise<void>;
  addItemsToProject(itemIds: string[], projectId: string): Promise<void>;
  /** Take items out of a project (they stay in the library and in their other projects). */
  removeItemsFromProject(itemIds: string[], projectId: string): Promise<void>;

  // ── Links between items ───────────────────────────────────────────────────
  listLinks(): Promise<ItemLink[]>;
  addLink(fromItemId: string, toItemId: string): Promise<void>;
  removeLink(fromItemId: string, toItemId: string): Promise<void>;

  // ── Citations between items (migration 019) ───────────────────────────────
  listReferences(): Promise<ItemReference[]>;
  listReferenceChecks(): Promise<ReferenceCheck[]>;
  /**
   * Saves what was found in one item's text: replaces the item's automatic citations with `found`
   * and marks the item as read. Citations the person confirmed or rejected stay as they are, and a
   * pair the person already decided on is not added again.
   */
  saveReferences(citingItemId: string, found: ReferenceDraft[], state: ReferenceCheck['state']): Promise<void>;
  setReferenceStatus(id: string, status: ItemReference['status']): Promise<void>;
  /** The person's decision on one pair of items: updates the citation found, or adds it. */
  decideReference(citingItemId: string, draft: ReferenceDraft, status: ItemReference['status']): Promise<void>;
  /** Forgets that these items were read, so the next pass reads them again (their title or authors changed). */
  clearReferenceChecks(itemIds: string[]): Promise<void>;
  /** The stored text of an item, one entry per page (page 1 first; pages with no text are ''). */
  loadPageTexts(itemId: string): Promise<string[]>;

  // ── Author names (migration 021) ──────────────────────────────────────────
  /** The person's answers about which author names are the same person. */
  listAuthorMatches(): Promise<AuthorMatch[]>;
  /** Saves answers (replacing earlier ones about the same pairs) and forgets the `removed` ones. */
  saveAuthorMatches(saved: AuthorMatch[], removed: Pick<AuthorMatch, 'a' | 'b'>[]): Promise<void>;

  // ── Annotations ───────────────────────────────────────────────────────────
  /** One item's annotations, or all of them (for the Annotations view). Not including deleted ones. */
  listAnnotations(itemId?: string): Promise<Annotation[]>;
  createAnnotation(draft: AnnotationDraft): Promise<Annotation>;
  /**
   * Bring in annotations found in one item's PDF (each draft has its `pdfRef`). Ones already brought
   * in before, even if deleted since, are left out. Returns the new ones.
   */
  importAnnotations(itemId: string, drafts: AnnotationDraft[]): Promise<Annotation[]>;
  updateAnnotation(id: string, patch: AnnotationPatch): Promise<Annotation>;
  /** Soft delete, so Undo can bring it back. */
  deleteAnnotation(id: string): Promise<void>;
  restoreAnnotation(id: string): Promise<void>;
  /** The tags given to every annotation (no inheritance from the item; spec §7). */
  listAnnotationTags(): Promise<AnnotationTag[]>;
  setAnnotationTags(annotationId: string, paths: string[]): Promise<void>;
  /** Attach a note to highlights; returns the note's attached highlight ids. */
  attachNoteToAnnotations(noteId: string, annotationIds: string[]): Promise<string[]>;
  listNoteAnnotations(noteId: string): Promise<string[]>;

  // ── Text of PDFs and search ───────────────────────────────────────────────
  /** Store the text of each PDF page (index 0 = page 1), extracted in the browser at upload. */
  savePageTexts(itemId: string, pages: string[]): Promise<void>;
  /**
   * The search in PDF pages, in two steps so each request stays small (migration 013). Titles,
   * notes, pasted texts and annotations are already in the browser and are searched there with
   * the same rules (src/lib/searchWords.ts).
   *
   * First, which pages match: each item's first three matching pages, with how many pages of it
   * match; optionally only in some items.
   */
  findPages(search: ParsedSearch, itemIds?: string[]): Promise<PageHit[]>;
  /** Then the passages of some of those pages (at most PASSAGE_BATCH per call). */
  pagePassages(search: ParsedSearch, pages: Pick<PageHit, 'itemId' | 'page'>[]): Promise<Pick<PagePassage, 'itemId' | 'page' | 'snippet'>[]>;
  /** Both steps at once (all batches): the passages of the matching pages, in item and page order. */
  searchPages(search: ParsedSearch, itemIds?: string[]): Promise<PagePassage[]>;

  // ── The whole library at once (backups) ───────────────────────────────────
  /** Everything a backup holds, the trash included (see LibrarySnapshot). */
  librarySnapshot(): Promise<LibrarySnapshot>;
  /**
   * Put back records from a backup with their own ids (lib/libraryBackup.ts `restorePlan` decides
   * which). Anything already there is left as it is. Source types are added; the palette is not
   * touched.
   */
  restoreRecords(records: LibrarySnapshot, onProgress?: (done: number, total: number) => void): Promise<void>;

  // ── Recently opened ───────────────────────────────────────────────────────
  markOpened(itemId: string): Promise<void>;
  listRecent(limit?: number): Promise<RecentItem[]>;

  // ── Comments and suggestions (migration 016) ──────────────────────────────
  /** Send a message to the developer. Only what is given is kept (not who sent it). */
  sendFeedback(draft: FeedbackDraft): Promise<void>;
  /** Every message, newest first, for the /admin page. Throws WrongPasswordError. */
  listFeedback(password: string): Promise<Feedback[]>;
  /** Delete one message (the /admin page). Throws WrongPasswordError. */
  deleteFeedback(password: string, id: string): Promise<void>;
}
