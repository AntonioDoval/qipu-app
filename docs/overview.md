# Qipu — Overview

> **What this document is.** The general explanation of Qipu: what it is, how it is organized, what each part of the app does, how it is built, and what is planned. It is written so that someone who has not seen the code (a tester, a collaborator, a new Claude session) can understand the whole app and discuss it.
>
> **Kept up to date:** every change that adds, changes or removes a feature updates this document in the same commit (rule in `CLAUDE.md`). Last full review: **2026-12-17**; roadmap reordered **2026-12-19**.
>
> **Status marks:** **Built** = in the app on `develop` (staging). **Planned** = decided and designed, not built yet. **Idea** = noted for later, not designed yet.
>
> **Other documents:**
> - `docs/ui-spec.md`: the detailed rules for every screen, with the date of each decision. Where this overview and the spec differ, the spec wins.
> - `src/content/guide/` (`en.md`, `es.md`, `pt.md`): the user guide, shown at `/guide`, for the people who use Qipu.
> - `CLAUDE.md`: the working rules.
> - `docs/setup-migrations.md`: how database changes are applied.
> - Code: repository `AntonioDoval/qipu-app`, branch `develop`.

---

## 1. What Qipu is

**Qipu is one place for the whole academic reading and writing process:** discover literature → save it → read it → read and work with your own sources (fieldnotes, interviews, documents) → take notes → write papers.

- **For whom:** researchers in the social sciences and humanities. The first user is an anthropology PhD student with a library of about 550 references from Paperpile, PDFs in Google Drive, and fieldwork material.
- **What it brings together:** a reference manager (like Paperpile or Zotero), a PDF reader with highlights, and a space of linked notes (like Obsidian). A highlight from an interview and one from a book can end up in the same note or matrix, each with its citation, filtered by the same theme.
- **Name:** the Andean *khipu* (quipu), knotted cords used to record information.
- **Languages:** Spanish, English and Brazilian Portuguese throughout (every interface text lives in one message file per language; a test keeps them identical in keys and placeholders). The language also sets date formats, the words in citations (CSL locales) and the names of Qipu's folders in Drive (any language's name is recognised).
- **Who owns the work:** the person does. Their files live in their own Google Drive, in a folder they choose, as open files other apps can read. Qipu never deletes a file of theirs unless they explicitly ask.

---

## 2. Principles

These run through everything, and any future version (such as the desktop one) keeps them:

1. **File over app** (adopted 2026-12-08). Everything made in Qipu also exists as an open file the person owns: PDFs stay in their Drive and are never altered; notes are plain Markdown files; annotations can be written into the PDF as standard annotations; the library is backed up as CSL-JSON and BibTeX. The database is where Qipu works; the files are what you keep.
2. **One data layer.** Screens never talk to the database or to Google Drive directly. Everything goes through one TypeScript contract (`QipuData`, in `src/data/repository.ts`). Today it has two versions: **Supabase + Drive** (the real one) and **in memory** (a sample library for development and tests). A desktop version would be a third.
3. **The app runs in the browser.** Reading PDFs, extracting text, highlighting, exporting annotated PDFs, importing libraries, looking up details, formatting citations: all in the browser. The server only does small jobs that need secrets (renewing Google access).
4. **Qipu makes the IDs (UUIDs).** Links between things are stored by ID, never by name, so renaming never breaks them.
5. **Standard formats:** references in **CSL-JSON** (what citation styles read), **BibTeX** in and out, **RIS** out, **standard PDF annotations**, **Markdown** notes, citation styles as **CSL** files.
6. **Privacy:** **sources** (fieldwork material) are **never** sent to any outside service. Only for Bibliography are bibliographic clues (DOI, ISBN, title) sent to public services to fill in details. Interviews use **aliases**, never real names. No ads, analytics or tracking.
7. **Colors, icons and texts in one place:** every color comes from `src/lib/tokens.ts`; every icon from `src/components/ui/icons.tsx`; every interface text from `src/messages/es.json`, `en.json` and `pt.json`.
8. **Small, reversible steps:** a trash, **Undo** on almost everything, and every delete button asks twice (what will go, then *Are you sure?*): items to the trash, Empty trash, matrix comments, tags, projects. Highlights ask once, since they are deleted often and can be undone.

---

## 3. The building blocks

### 3.1 Items — **Built**
Everything in Qipu is an **item**, of one of three **kinds**:

| Kind | What it is | Types |
|---|---|---|
| **Bibliography** | Published literature: articles, books, chapters, theses, reports… | Fixed CSL types (`article-journal`, `book`, `chapter`, `thesis`, `report`, `paper-conference`…) |
| **Source** | Your own research material: fieldnotes, interviews, archival documents, web pages, images | Built-in types (`interview`, `document`, `archival`, `webpage`, `post` (social media post, 2026-12-18), `image`) plus types you create ("Price list") |
| **Creation** (stored as `note`) | What you make yourself | **Text** note (Markdown), **Matrix**, **Canvas** |

- Bibliography and sources can have a **PDF** (in Drive), a **pasted text** (read-only; only texts pasted before 2026-12-17, since then pasting makes a PDF), or nothing (a reference without a file).
- Every item has its details in **CSL-JSON**: authors as `{family, given}` or `{literal}` (organizations, aliases), a date with its precision (year, month or day), container title, publisher, volume, pages, DOI, ISBN, URL, abstract, keywords… Sources use the same format, plus their own fields (interviewee alias, interviewer, place, language, length, date accessed).
- **Citekey:** a stable short key for each Bibliography item and Source, `surnameyear` in lowercase without accents (`malinowski1922`, an interview with "Doña R." `donar2026`), with a letter when taken (`malinowski1922b`). Recalculated when the author or year changes; notes that cite the old key are rewritten.
- **Comment:** each source and bibliography item has one general comment (plain text), stored as CSL's `annote` field, so it travels in CSL-JSON and BibTeX and is written into annotated PDFs.
- **Planned (decided 2026-12-18):** a **Dataset** type of Source (a CSV or spreadsheet, shown as a table) and a **Figure** type of Note (a chart, table or word cloud made from sources or datasets, kept as an SVG image plus a JSON file). See §5, *Datasets, text analysis and figures*.
- **One library, the same items everywhere** (decided 2026-12-18; the rule, the one link check, the *Web page* and *Post* types and *Image* sources (viewer, annotations, in notes, exports, canvases, post screenshots) **built** 2026-12-18). Every item lives in the library, and canvases, notes, matrices, search and the browser extension only show or point to library items, never a copy of their own. **Every text source is a PDF.** A source has a **type** (what it is) and a **file** (PDF, image, or none): *Image* sources keep their image file; *Web page* and *Social media post* sources get a PDF print (a post, a PDF or a screenshot). See §5, *New kinds of sources*.
- **Built 2026-12-19: the Note kind is called "Creations"** (Spanish *Creaciones*, Portuguese *Criações*; first decided as *Productions* on 2026-12-18, changed to *Creations* on 2026-12-19): everything you make yourself (text notes, matrices, canvases and, later, figures), next to Bibliography (what you read) and Sources (where your material comes from). Only the name people see changes: the type **Note** keeps its name, and the stored kind stays `note`, so no data changes. Shown in the library's filters and badges, **+ Add → Creations**, counts and the guide; the Drive folder keeps its name (`Notas/` / `Notes/`).

### 3.2 Tags (your layer) — **Built**
- Hierarchical paths: `andes/ayni`. Parents exist implicitly.
- Stored without spaces (`#tag` in a note ends at the first space): a space is stored as `_` and shown as a space.
- A **color** per tag (12-color palette), with black or white text for contrast; child tags take their parent's color unless they have their own.
- In **notes**, tags come from the text (`#tag`); other items are tagged by hand.
- Rename, move, recolor, delete (double confirmation). Renaming rewrites the notes that use it.
- **Annotations have only their own tags** (since 2026-12-10). They no longer inherit their item's tags; which sources to look in is filtered separately, by the sources' own tags.

### 3.3 Keywords (the document's layer) — **Built**
- They belong to the **document**, not to you: from the import (`keywords`), from CrossRef, or from the PDF's properties. Stored in `csl.keyword`.
- Not shown as tags: small in the details panel, searchable, filterable, and **turned into a tag** with one click.
- **Idea:** automatic keywords (distinctive terms of each PDF compared with the library, computed locally).

### 3.4 Projects — **Built**
- A tree of folders (project → subprojects). An item can be in several projects.
- Create, rename, move, delete (only the project: its items stay, its subprojects move up).

### 3.5 Annotations — **Built**
Everything marked on a text:
- **Kinds:** highlight, square, circle, star, pen (ink), and **comment** (your words on the page, shown as text or as an icon).
- **Color slots 1–5**, not fixed colors: changing a slot's color recolors everything in it. Each slot can have a **name** ("1 = Key argument"), which works as light thematic coding. Defaults: yellow, red, blue, green, purple.
- **Two anchors:** the position in **PDF points** (not screen pixels), and the quoted text W3C-style (`exact`, `prefix`, `suffix`).
- **Continued highlights:** one highlight can have several pieces, even on different pages; the text is joined with "(…)" and the locator becomes "pp. 30–31".
- **Locator** ("p. 17"): the **printed** page, not the PDF page. In order: the numbering you set for that PDF → the PDF's own page labels → the page range in the details ("17-32" → PDF page 1 = p. 17) → the PDF page number. For pasted texts, the paragraph ("¶4").
- Annotations already inside a PDF (made in Acrobat, Preview, Zotero…) can be **brought in** as Qipu annotations, with a color choice, **only while the PDF is being added** (upload, library import, Attach PDF; decided 2026-12-19). *Process* does not bring them in, and there is no other way for PDFs already in the library.
- A note can be **made from** one or several annotations; the link is kept.

### 3.6 Notes — **Built**
- **Text notes:** Markdown with `#tags`, `[[links]]` to other notes and citations `[@mauss1925, p. 81]` of references and sources (§3.7). Links and citations are stored by ID; renaming something rewrites `[[...]]` in every note that links to it, and a new citekey rewrites `@key`.
- **Two notes never share a title** (case and accents ignored): a taken title gets "(1)", "(2)"…
- Autosave, a warning when another tab changed the same note, and a version history kept in the database (no screen for it: dropped 2026-12-19).
- **Matrices** and **canvases** are also creations (types of the same kind, *Creations*): see §4.6 and §4.7.

### 3.7 Citations — **Built**
- **One citation style**, chosen in Settings: APA 7 (default), APA 6, Chicago (author-date), Chicago (notes), MLA 9, Harvard, AAA, or **any CSL style file** you upload. Formatted by citeproc-js with the CSL style files, in the app's language.
- Used for **Copy with citation** (reader), the quotes in **Make note**, and **Copy references** (a reference list from the library).
- Inside Qipu's own lists (note titles, matrix rows) the simple label "Mauss 1925, p. 81" is used.
- **Citing while writing (decided and built 2026-12-15):** a note cites references and sources with `@`, in Pandoc's standard form `[@mauss1925, p. 81]`, so the `.md` file works in Pandoc, Quarto, Zettlr and Obsidian. `[[ ]]` stays for links between notes. Full design in the spec (§8, Citations in notes); mockup `docs/design/mockup-citations.html`.
  - **Built:** sources have citekeys; a citation counts as a link (Mentions, the item's notes); a changed citekey is rewritten in the notes that cite it. **Type `@`** in a note (or the @ button) to search references, sources *and your highlights* (by author, title, citekey or the highlight's words): Enter inserts the citation, or for a highlight the quote with its citation (a block quote on an empty line); Shift+Enter the citation only; a citation next to another joins it (`[@a; @b]`).
  - **Built:** in the editor citations read in the chosen style, "(Mauss, 1925, p. 81)" or "Mauss (1925, p. 81)" (1925a / 1925b when needed); clicking one opens a card with the full reference, the page, the form, Open the text here (at the quoted highlight or the page), Details and Remove. The right panel lists the works **cited** in the note.
  - **Built:** `[[ ]]` offers notes only; Make note and New note from item write citations.
  - **Built (2026-12-16):** a citation can show the **full reference**, as in a reference list or a syllabus: `[@mauss1925]{.full}` (Shift+Enter in the `@` picker, or *Full reference* in the citation card). Other apps read it as an ordinary citation. Exports put the full reference in the text, and the work also goes in References.
  - **Built:** in Drive, `library.json` (CSL-JSON, for Pandoc, Zotero and Obsidian) and a `Referencias/@key.md` file per annotated or cited reference or source (its details, the reference in the style, the comment, the highlights with page, colour and tags, the notes citing it).
  - **Built:** **Export** a note to **Word** or **Google Docs**: citations in the style (real footnotes for note styles), the reference list of the works cited, links to notes as their titles in italics, tags as plain words. Google Docs go to `Qipu/Exportaciones/`.

### 3.8 Your files in Google Drive — **Built**
The Qipu folder (name and place chosen the first time) holds:
- the **PDFs**, renamed `Surname_Year.pdf` (`Alberti-Mayer_1974.pdf`, `Mayer_2002b.pdf`; sources `Title_Year.pdf`), never altered;
- `textoplano/` (`plaintext/`): a **plain-text copy** of each PDF, with "— p. N —" marks;
- `Notas/` (`Notes/`): every note as a **Markdown file** (title as file name, a small header with `qipu-id`, dates and projects); matrices as Markdown tables;
- pasted texts as **Markdown files**, next to the PDFs (texts pasted before 2026-12-17; newer ones are PDFs);
- `Referencias/` (`References/`): one `@citekey.md` per reference or source with highlights, a comment or citing notes (details, the reference in the style, comment, highlights, notes);
- `library.json`: the whole library as **CSL-JSON** (citekeys as ids), for Pandoc, Zotero and Obsidian;
- `Exportaciones/` (`Exports/`): notes exported as **Google Docs**;
- `Papelera/` (`Trash/`): files of items in Qipu's trash;
- `Backup/`: daily **library backups** (§4.8).

Every file carries an invisible Drive label with its item's ID, so Qipu finds it wherever it is moved inside Drive, never keeps two `.txt` copies of one item, and notices when the same PDF is added twice.

---

## 4. The app, part by part

### 4.1 The frame — **Built**
- **One view at a time:** the Library is home; opening an item replaces it in the same place (reader for bibliography and sources, editor for notes). The logo (always), **← Library** (on the first item opened; **← Back** after that) or the browser's back button return, and the library keeps its search, filters, sort, scroll and selection. Every item has its own address (`/item/<id>`), so it can open in a new browser tab, which reads *[author, year] - Qipu* for bibliography and *[item's title] - Qipu* for the rest (2026-12-22).
- **Moving between screens** (2026-12-18): a small card says **Opening… / the item's title** (or *Creating note…*, *Restoring…*, *Opening the library…*) when a move or a creation takes more than 0.3 s, so the screen never looks stuck. Visited pages stay in the browser for 30 minutes and the library page is fetched in the background, so going back to the library is instant. Since 2026-12-26 the library and the items' screen are made in advance, and the sign-in check happens in the browser when Qipu opens (§5, *Speed and hosting*); a page with only the name **Qipu** covers that and the loading of the library (2026-12-27).
- **Top bar:** left panel toggle, logo (always the library home), and while something is open **← Back** (to the item opened before, step by step; **← Library** on the first one), the item's type and name (*author, year: “title”*, or the title for creations, shortened only when it doesn't fit); right panel toggle at the far right. Shortcuts ⌃⌘S / ⌃⌘I (Ctrl+Alt+S / I on Windows), by physical key so they work on Latin American keyboards.
- **Left sidebar:** **Library** (with the count), **Projects** (tree with their items), **Tags** (colored badges, tree), **Trash**, and at the bottom your **Google picture and first name**, which open Settings.
- **Drag and drop** (built 2026-12-17): a tag onto library rows tags them (all the checked rows, when the row is one of them); rows (or the checked ones) onto a tag or a project in the sidebar tag them or add them to it, **⌥ Option** moves them out of the project being shown; a project onto another nests it, a tag onto another nests it (`andes/ayni`), their section heading brings them back to the top; items onto **Trash** go to the trash (asked twice), items from the Trash onto **Library** come back. Each drop says what it did, with **Undo**. Buttons and menus still do all of it (touch screens can't drag).
- **Right panel:** the details of what is selected, or the reader's and editor's tabs. **Info is always the first tab and shows when an item opens** (decided 2026-12-17). A note selected in the library shows the start of its text there, in a tinted box (2026-12-22).
- **The look** (2026-12-28; `docs/ui-spec.md` §10): a white page, neutral greys and an ultramarine accent, light and dark. Four fonts, each with a job: **EB Garamond** for titles and the library's titles and authors, **IBM Plex Mono** for menus, buttons and small labels, **Asap Condensed** for the rest of the interface, **Asap** for long reading and writing (notes, pasted texts, the guide). An item's projects show as a folder in a square grey outline, apart from the round tags. No logo yet.
- **Icons** (changed 2026-12-16): one family, Tabler. **Filled** for things and places, each kind of item in its color (lighter blue, leaf green, dark grape: chosen so they stay apart with colour blindness) with a general icon and **an icon per type** (book, chapter, article, thesis, report, conference paper; interview, document, archival, web page, image; text note, matrix, canvas); **outline** for buttons and tools, except highlights, which are filled. The full list is in the spec (§10).
- **Tour and Getting started** (built 2026-12-23): the first time a person signs in, a card asks *Want a quick look around?*; the tour is **five cards on the real screen** (+ Add, search, projects and tags, the details panel, Drive and settings). Then **Getting started**, a list in the sidebar above Trash with four steps that **tick themselves**: add a text, highlight, make a note from it, cite with `@`. A click on a step goes to where it is done; the list goes away when all are done. One small tip the first time a PDF and a note are open. *Settings → Help and suggestions* shows the tour and the list again. What was seen is kept **in the person's account**, so it shows once per person, not per computer (spec §3).
- **Settings** (a window since 2026-12-16; menu on the left, section on the right; always opens on Account): **Account** (picture, name, email, sign out; *Download the desktop version*, available soon) · **Language** · **Theme** (Light · Dark · System, with a small preview of the app) · **Sync** (Google Drive, backups, and *Testing → Clear all data*, only for this testing stage) · **Citations** · **Keyboard shortcuts** · **Help and suggestions** (built 2026-12-17: *Show the tour again* and *Show Getting started*, 2026-12-23; *Open the user guide*, and a form to send a comment or suggestion with an optional name and email, which the developer reads at `/admin`).
- **Dialogs** (2026-12-17): every dialog has a **×** in its top-right corner, besides Escape and a click outside.
- **Dark theme** (built 2026-12-16): Settings → Theme, **Light · Dark · System** (the default; follows the computer and changes live when it switches). Remembered on each device (in the browser), set before the page appears so it never flashes the wrong theme. PDF pages and pasted-text pages stay white, like paper; everything around them goes dark.
- **Search in the open item** (2026-12-22): **⌘F** (Ctrl+F) opens the right panel's Search instead of the browser's, in PDFs, notes and canvases (in an image, the search in its annotations). Matrices and the text reader keep the browser's.
- **Jump to** (built 2026-12-18): **⌘O** (Ctrl+O) on any screen opens a box to open any item by typing part of its title, authors or citekey (the library's quick filter), with the last 8 opened items when nothing is typed, plus matching projects, tags and a few actions (new note, matrix or canvas, add a source or bibliography, import, Settings, Trash). ↑/↓, Enter, ⌘/Ctrl+Enter for a new browser tab, Escape. ⌘O rather than the planned ⌘K, which stays *link* in notes (decided 2026-12-18; spec §2).

### 4.2 Library — **Built**
- **One list of everything** (bibliography, sources, creations). Columns you choose: kind and type, title, authors, year, created, modified, tags, "has" (annotations, notes, PDF read or not). Smart dates ("14:32", "Yesterday", "12 Mar"). Click a header to sort. Row density adjustable. Every badge is clickable (tag or project → filter; item → open).
- **Search:** a choice of what to search in, **Details · Text · Annotations · All** (Details by default; 2026-12-18): details are title, authors, citekey, keywords and comment; Text adds the **text of every PDF page**, notes and pasted texts; Annotations looks only in annotations; All in everything. Typing filters by title and author at once, with suggestions of matching authors, tags and projects; **Enter** searches in what is chosen. Each item then lists its **passages** below it (annotations first, then text, "+ N more"); clicking one opens the reader right there with the word marked. Search words: whole words, accents and capitals ignored; `;` for alternatives, `"exact phrase"`, `deud*`, `-leave out`.
- **Filter panel:** *Items · where to look* (kinds and their types, project, author, with the tags (several: any of them or all at once), without the tags, years, has PDF / annotations: any · with · without). Tags reach what they are on: searching Details or Text they choose items, searching Annotations they choose annotations, searching All both. (The *Passages · what to show* section, with colors and types, was removed 2026-12-18.) Every active filter (and the search) shows as a removable badge on the right of the selection bar, on one line; the rest collapse into **+N**.
- **Authors** (built 2026-12-22; `src/lib/authors.ts`): every author's name, in the list and in Info, shows the library filtered by that person (what they wrote or edited). Names that differ only in accents, capitals or punctuation count as one; for the ones that may be the same (*Mauss, M.* and *Mauss, Marcel*) **Check author names** asks. The references keep the names as written. The answers are kept in `author_matches` (migration 021, applied 2026-12-22). Left: the answers in the library backup.
- **Selection** (checkboxes, Shift for ranges) and a **selection bar** that is always there, greyed out when nothing is ticked: icon buttons for **Make** (the pencil: a **note**, **matrix** or **canvas** from the ticked items, with their passages; asks first above 50, and a note or canvas stops at 300), tag, add to project, **Export** (a panel with **Copy references** in the citation style, with italics and hanging indent for Word and Docs; **Download** files, or PDFs with their annotations written in, several as a .zip; **Export BibTeX** or **RIS**) and **Delete** (to the trash, asks twice); process PDFs; restore in the trash.
- **Row menu ⋯:** edit details, open, process, **Attach PDF…** (a reference without a file), trash.
- **Details panel:** details, comment, content (PDF with N pages / scanned / not read yet), tags, keywords, projects, citations, creations, Open in Drive, dates. Sections have a line above and a title that stands out; listed items are small cards; long lists are cut short with *N more* (2026-12-22).
- **Trash:** restore, **Empty trash** (files go to Drive's own trash, recoverable there for 30 days), Open the Trash folder in Drive.
- **First run:** while the library is empty, four ways to start: Add bibliography, Add a source, Import your library, Make a note (built 2026-12-17; four since 2026-12-23).

### 4.3 Adding to the library — **Built**
- **+ Add** menu (2026-12-19): **Creations** (asks Text · Matrix · Canvas) · **Sources** · **Bibliography**. The three windows share one shape (2026-12-22): 520 wide, square cards with an icon, a name and a short line; Sources and Bibliography have a drop area above them. Creations, *Text note* · *Matrix* · *Canvas*; Sources, *From Google Drive* · *Paste text* · *Add web page*; Bibliography, *From Google Drive* · *Add by hand* · *Import library* (importing is also in Jump to and on the empty library).
- **Source / Bibliography:** from this computer (drop or choose PDFs), from Google Drive (PDFs, and **Google Docs**, which Drive converts into PDFs), or, for sources, **Paste text**, which **becomes a PDF** (built 2026-12-17): made in the browser with an embedded open font (EB Garamond), A4, the source's type, title, authors or interviewee alias and date at the top, numbered pages, Markdown formatting kept; then stored, read and named like any uploaded PDF, so it can be highlighted, annotated, searched, cited and downloaded. Texts pasted before then stay as they were (text reader). PDFs can also be **dropped anywhere** on the screen.
- **On every upload:** the PDF goes to Drive, the item is created, and the PDF is **read** in the browser: the text of each page (for search), whether it is scanned, DOIs / ISBNs / a likely title, its internal details and any annotations already in it. A plain-text copy is saved in Drive.
- **The upload dialog** ends in **Cancel · Save** (2026-12-18): Save closes the dialog after the last file; Cancel, ×, Escape or a click outside ask whether to **keep** the PDFs not saved yet (complete them later) or **remove** them (their files go to Drive's trash).
- **One details screen** (2026-12-18): uploads (computer or Drive), DOI / ISBN / link, by hand, Edit details, pasted text and a reference opened from an import's review all use the same frame and form; empty by hand, filled with what is known otherwise. The form shows the **standard CSL fields** for each type (editors, kind of thesis, series, report number…), the less used under *More fields* (ISSN, language, abstract, date accessed, number of pages).
- **Automatic details, Bibliography only:** DOI → CrossRef; ISBN → OpenLibrary, then Google Books; otherwise a title search in CrossRef; the PDF's own details always offered too. A form per file to check them; saving sets the citekey and renames the file in Drive.
- **Attach PDF** (built 2026-12-18): a reference without a file gets its PDF later, from an **Attach PDF** area on its page (drop, choose from this computer, or from Google Drive), **Attach PDF…** in the row ⋯ menu and the Info panel, or by **dropping a PDF on its row** in the library. The PDF goes the way of an upload (Qipu folder, named `Surname_Year.pdf` from the reference, labelled, read for search, its own annotations offered with the colour choice); the reference keeps its id, details, citekey, tags, projects, notes and citations, and opens in the reader. Before attaching, Qipu warns when the PDF's DOI or ISBN is not the reference's (*seems to be another work*) or the same PDF is already another item (with Open that item); **Attach anyway** or Cancel. **Replace PDF** for a reference that has one: not now (an idea).
- **The same PDF twice** is caught (Drive's fingerprint): Qipu offers to open it, restore it from the trash, or add it anyway.
- **Import a library:** **Paperpile JSON** (recommended: folders, tags, keywords, notes, stars, date added, and each PDF's Drive ID) or **BibTeX** from any manager (Qipu's own reader; no Zotero code). PDFs picked in Drive (copied without downloading) or from a computer folder. Matching reference ↔ PDF from the safest clue: Drive ID → file path → Paperpile-style file name → DOI or title inside the PDF. A **review** before saving (matched, unsure, references without PDF, PDFs without reference, already in the library); clicking a reference opens it in the details screen to check or correct it. Folders become **projects**, labels become **tags**, Paperpile notes become comments, starred references get the tag **⭐**, on dark blue (2026-12-22). References are saved first; reading the PDFs continues in the background.
- **A reference without a PDF** (built 2026-12-18), from **+ Add → Bibliography → Add by hand** (2026-12-22; the box used to be in the first window): the *New reference* form, with a box at the top that recognises a typed or pasted **DOI, ISBN, ISSN or link** as you type (ISBN and ISSN check digits checked; a DOI or ISBN inside a link is used). **Search** or Enter looks it up (DOI → CrossRef, ISBN → OpenLibrary / Google Books; only the identifier is sent) and fills in the form to check and save. An ISSN names a journal, so Qipu asks for a DOI or ISBN instead; a plain web page's link is put in the form (reading pages' citation tags is left for the browser extension); nothing found or offline keeps the identifier in the form with a short message. A DOI / ISBN / link already in the library is said, with Open it (or Restore) and Add anyway (links compared with the one link check: `http`/`https`, `www.`, a final `/` and tracking parameters ignored). Without an identifier, the form is written by hand, with *Search by the title* once it has one. **Idea:** OCR for scanned PDFs.

### 4.4 Reader — **Built**
- **PDF reader** based on pdf.js (only visible pages are drawn; selectable text). Zoom, fit width, printed page vs PDF page (click to set the numbering). Opened PDFs are kept in the browser's cache and cleared at sign-out. **Reopening a text returns to where you were** (built 2026-12-17): the PDF's page, or how far down a pasted text or Google Doc was scrolled, remembered per item in this browser (the last 300 texts); a link that points somewhere (a highlight, a searched word, a citation's page) wins.
- **Text reader** for texts pasted before 2026-12-17 and older Google Docs sources: read-only, shown as a printed page, with word count and text size. New pasted texts are PDFs and open in the PDF reader (§4.3).
- **Highlight:** select text → keys 1–5 or a color dot. **Continue** a highlight with another piece. **Shapes and pen** (square, circle, star, pen, eraser; stylus-ready), **Text** and **Comment** tools. ⌘Z undoes; every delete offers Undo.
- **Clicking an annotation** (or its ⋯ in the Annotations list): color · tags · **Make note** · **Copy with citation** · a bin to delete.
- **Several ticked in the Annotations tab** (2026-12-19): three icons, named on hover: the pencil, **Create** (a **note** or a **canvas** from them), the tag, **Add tag**, and the bin, **Delete**.
- **Make note:** from one annotation, or several ticked in the Annotations tab (Create → Note). The new note starts with the text's citation (`@mauss1925`, read as "Mauss (1925)"), then each quote with its citation `[@mauss1925, p. 17]`; it keeps the annotations it was made from, and opens in the note editor.
- **Right panel tabs:** **Info** (details, comment, tags, projects, *Citations* (cites, cited by), *Creations* (notes, canvases, matrices) with + New note; Edit details and Download / Export as icon buttons) · **Annotations** (list in reading order, filter by color, search, ⋯ on each for the same card as in the text, tick several → Create (note or canvas), Add tag or Delete, or tick all with one box, from a bar under the search and color filters that is always there; the tabs, search, filters and bar stay on top while the list scrolls) · **Search** (every match, grouped by page).
- **Download annotated PDF:** a copy with standard, editable PDF annotations in their exact colors (color names as subjects, comments as notes, the item comment as a sticky note on page 1). The original is never touched.
- A reference without a PDF opens its details, with an **Attach PDF** area (§4.3). A scanned PDF without text is marked: shapes and pen work, highlighting and search don't.

### 4.5 Note editor — **Built**
- **One read-and-write mode** (live preview, like Obsidian): Markdown symbols hide except on the line being edited. Long list items wrap under their own text (a hanging indent, nested levels too).
- **Formatting bar** and shortcuts: headings, bold, italic, lists, quote, #tag, [[link]].
- **Lists:** Enter starts the next item; Enter on an empty item leaves the list (or goes back to the outer list) and leaves a blank line, so the next text is a new paragraph in the Markdown file and in exports, not part of the last item (2026-12-16).
- Typing `#` or `[[` opens a **picker** to choose or create tags, items and notes. Clicking a link to a missing note creates it.
- **Collapsing** sections and list items (remembered per note in that browser). **Properties** under the title (id, dates, projects).
- Right panel: **Info** (Export to Markdown, Word or Google Docs; Open in Drive; dates; tags; projects; what it cites, works and highlights; mentions) and **Search** inside the note (also with ⌘F).
- **Citing with `@`** (§3.7): a picker for references, sources and highlights; citations shown in the style, with a card. **Export** to Word or Google Docs.
- **Check citations** (built 2026-12-22): a button above the text finds citations written by hand and shows the note with them highlighted next to a list (ready, in doubt, not in the library); text can be marked by hand, missing works added, and **Apply** writes the ready ones as `[@key]`. Importing Google Docs and `.md` files as notes comes later.

### 4.6 Matrices — **Built**
A matrix is a note shown as a table, for qualitative analysis: everything about a theme, source by source.
- **Rows:** the sources that pass the matrix's filters (the same as the library's), plus sources added or taken out by hand; changed with **Edit rows** in the first column's heading. Empty rows stay visible ("No matches in this item": absence is data) unless hidden.
- **Columns:** each is a **search** (words and/or annotation tags, any or all of them), with an optional name, and its own way of showing cells if wanted.
- **Cells:** the annotations (and, if chosen in the toolbar or by the column, text passages) that match, each opening the reader at its place; **cell comments**.
- The title and properties stay in place when the table scrolls sideways; the right panel shows only Info.
- **Dynamic:** tag a new annotation and it appears.
- Saved in Drive as a Markdown table with its settings; **Download** as `.md` or CSV.
- Made from a library search, as a column added from the library, or empty from + Add → Creations → Matrix.

### 4.7 Canvases — **Built** (2026-12-17; link cards replaced by links in text cards 2026-12-18; a canvas from the reader's highlights 2026-12-19)
A board of **cards** joined by **arrows**, for thinking with space (concept maps, the plan of a chapter, how sources relate).
- **Built (step 1):** **+ Add → Creations → Canvas** opens an empty board. **Text cards** in Markdown (double-click the board or **+ Card**; double-click or Enter to write again); move and resize them; **arrows** drawn from the dot on a card's edge to another card (or to empty space, which makes a new card there), with an optional **label**; scroll to move around, pinch or the buttons to zoom; Delete with **Undo**. Autosaved. The library search finds the words on its cards (they are the note's text).
- **Files:** the board is kept as **JSON Canvas** ([jsoncanvas.org](https://jsoncanvas.org), the open format Obsidian uses) and copied to `Drive/Qipu/Notes/` as **`<title>.canvas`**, which Obsidian opens; *Download* gives the same file. Cards and arrows of kinds Qipu does not draw yet (from Obsidian, say) are kept as they are and shown as plain frames.
- **Built (step 2):** the right panel's **Add** tab (replaced the same day by the new-card dialog, below) searched the library (titles, authors, highlights' text) and lists references, sources and notes with their highlights; drag them onto the board or use **+**. **Item cards** show the item (since simplified, below); **highlight cards** show the highlight as it is now (color, quote, "Author Year, p. N"). Double-click opens the item, or the text at the highlight. The items on a canvas list it in their Info under **On canvases**.
- **In the file:** an item card is a JSON Canvas *file* card pointing to the item's file in the Qipu folder (`@citekey.md` in References, or the note's own file), so Obsidian shows it; a highlight card is a *text* card with the quote and its Pandoc citation, in the highlight's color. Both carry the Qipu id (`qipu-id`, `qipu-annotation`) and are brought up to date each time the file is written.
- **Built (step 3):** **groups** (a labelled frame around the chosen cards; dragging it moves the cards inside), **colors** for cards and arrows (six, the JSON Canvas presets), arrowheads at one end, both or none, **web links** (link cards; replaced 2026-12-18, below). Shift-click adds a card to the chosen ones.
- **Built (simpler cards):** **item cards** show only their icon, type, title, author and year, tinted in their kind's color, at a fixed size (no resizing, no color); **highlight cards** show the whole quote, a long one shortened with **Show all**. **Double-click** the board opens **New card**: **free text** (words without a card), a **text card**, or something **from your library** (searched, and put where you double-clicked). The right panel has **Info · Search** like a note: Search finds words on the cards and shows the card.
- **Built (2026-12-19): a canvas from the reader's highlights.** Tick annotations in the reader's *Annotations* tab, click the pencil (*Create*) and choose **Canvas**: a new canvas opens with the text's card at the top left and a highlight card for each, in reading order, four per row, named like a note made from them.
- **Built (2026-12-18): no link cards.** The **Link** button is gone. Pasting a web address on the board makes a **text card** holding it as a clickable link (like a link in a Google Doc; it opens in a new tab). If that page is already in the library, a message offers **Use its card**, which puts the item's card in its place. A **file dropped on the board** goes to the library first (the details form) and then appears as its item card where it was dropped. A link card in a `.canvas` file from Obsidian is shown as a text card with its link.
- **Built (2026-12-18):** a saved web page or post is its item card, and an image item's card shows its picture (see §5, *New kinds of sources*).

### 4.8 Sync, backups and restore — **Built**
- **Sync** (Settings → Sync): the Qipu folder, Open in Drive, Change folder, last sync, number of files, **Sync now**. If Google was not allowed into Drive at sign-in (the Drive box left unticked), Qipu says so and shows **Connect Drive** (built 2026-12-21). Notes', pasted texts' and references' Markdown files and `library.json` are written a few seconds after a change, and missing or outdated copies are caught up when Qipu opens.
- **Library backups:** once a day (the first time Qipu opens) and with **Back up now**, a folder `Drive/Qipu/Backup/<date time>/` with `qipu.json` (the whole library: items, annotations, tags, projects, links…), `library.json` (CSL-JSON) and `library.bib` (BibTeX). The newest 14 are kept; older ones go to Drive's trash.
- **Restore:** from a backup in Drive or a `qipu.json` on the computer. Qipu first shows what would come back; restoring **only adds what is missing** and never changes what is in the library.
- **The same library on every device** (browser version only; built 2026-12-26, to be tried with a real Drive): each device leaves what it does in the `Sync/` folder (two files each: its whole library and its recent changes, open JSON) and brings what the others did, on opening, on coming back, once a minute and a few seconds after a change; never in the middle of typing. Different changes combine; a note, canvas or matrix changed on two devices is kept twice (*Title (iPhone)*), with a message, and **Compare** shows both side by side to keep one, the other, both, or the passages ticked, with *Undo*. Settings → Sync lists **the devices**, with their names and when each last synced, and takes out one no longer used. A new or erased browser fills itself on signing in. A backup is made before two libraries join. **The text of PDFs** comes from the plain-text copies in Drive: all of it by itself on a computer; on a phone or a tablet, when a PDF is opened there, and a search inside PDFs says how many it covers and offers to bring the rest. Not shared: earlier versions of notes, citations found, language and theme.
- **Idea:** a **Check files** pass (leftover files, items missing their file, duplicates). Two-way sync (editing the Markdown files elsewhere and bringing changes back).

### 4.9 Public pages — **Built**
- **Home** (`/`, redesigned 2026-12-16): the name and the slogan *Atando ideas / Tying ideas*, Continue with Google and a *Desktop version (soon)* placeholder, a looping animation of the app beside it, an endless sliding strip of mixed, scattered sample items tied by citations, links, highlights and tags, the process told while scrolling along a sideways khipu at the page's left edge (a wiggly rope with many curving, knotted cords in Qipu's three main colours that draw as you go) (save · read and annotate · analyse · write · keep) with a still mockup of each part held in place beside it, *Try it now* (in the browser today, on the desktop soon), the origin of the name, Privacy and Contact. "Hecho en Argentina" with the flag sits in a header that stays at the top, with a sun / moon button for light or dark and a globe menu for the language; the name joins it once the big one has scrolled away.
- **User guide** (`/guide`, built 2026-12-17): how each part works and good practices, for the online and the desktop version, in three Markdown files (`src/content/guide/en.md`, `es.md`, `pt.md`). **Kept up to date:** every change to something a person uses updates the guide in every language, in the same commit.
- **Search engines** (built 2026-12-21): `/robots.txt` keeps them out of the private pages (only on `qipu.com.ar`; staging is kept out entirely) and `/sitemap.xml` lists the homepage, the guide and the privacy page.
- **Messages** (`/admin`, built 2026-12-17): the comments and suggestions sent from Settings, behind an admin password that is set in Supabase and never written in the code.
- **Privacy** (`/privacy`): plain-language policy (what is kept and where, the Drive permission, no ads or tracking, how to delete everything) and credits for citeproc-js and the CSL styles.

---

### 4.10 On a phone — **Built** (2026-12-23, first version, on `develop`; not yet tried on a real phone)
Screens up to 767 px wide get their own frame (`components/phone`); everything else is the same app, the same data layer and the same address. For reading, searching and capturing away from the desk.
- **Frame:** a header (in the library, whether the work is in Drive and Settings; in an open item, ←, its short name, the page or whether it is saved, and Settings in the same place), in the library a bar with **Library · + Add · Browse** (projects, tags, trash), and in an open item its own bar, always with ⓘ (details) at its right end (2026-12-28). The bars' buttons are icons only (2026-12-25). Panels come up as **sheets** from the bottom; a window opened from one goes on top of it (`components/ui/Window.tsx`).
- **An empty library** fills itself from Drive when another of the person's devices left it there (4.8); otherwise it offers the last backup.
- **Library:** search with its scopes, kinds as tabs, one *Filter* sheet with the order, *Continue reading*, and ⋯ for an item's details.
- **+ Add:** text note, take a photo (an image source), PDF or image, paste text, DOI / ISBN / link. Importing a library, and new matrices and canvases, stay on the computer.
- **Reader:** bar with **Page | Text**, Search, Comment and Annotations; selecting text turns it into the five colors, *Copy with citation* and *Comment*. Two-finger zoom. **Text** is the PDF as running text (`lib/pdf/reflow.ts`); it can be highlighted like the page, and shows its highlights (2026-12-24; `lib/pdf/textPlaces.ts` finds the place on the page of each letter). No drawing tools.
- **Notes:** formatting bar above the keyboard, with a camera button; the header hides while one writes (2026-12-25). **Matrices** (one column at a time) and **canvases** (tap a card to open it) are view-only and never saved from here.

## 5. Roadmap

**Recently done:** **add a reference by DOI, ISBN, ISSN, link or by hand** (§4.3, 2026-12-18); **one details screen with the standard fields** everywhere, also from an import's review (§4.3, 2026-12-18); **Jump to** with ⌘O (§4.1, 2026-12-18); **paste text becomes a PDF** (§4.3, 2026-12-17; always a PDF, older pasted texts left as they are, no `.md` copy for the new ones, EB Garamond); citing while writing and exporting a note (§3.7, 2026-12-15); **canvases** (§4.7), steps 1–3 built 2026-12-17, then simpler cards and a new-card dialog, and a **canvas from the reader's highlights** (2026-12-19); the Notes kind renamed **Creations** (§3.1, 2026-12-19); the **+ Add** menu is *Creations · Sources · Bibliography*, with **Import a library** inside the Bibliography window (§4.3, 2026-12-19); the reader's ticked-annotations bar became three icons, *Create* (note or canvas), *Add tag* and *Delete* (§4.4, 2026-12-19); PDF annotations brought in only while a PDF is added (§3.5, 2026-12-19).

**Future updates, in order** (reordered 2026-12-21; the browser extension moved up on 2026-12-28; dropped on 2026-12-19: the version history screen, dragging an item into a note, freezing a matrix; dropped on 2026-12-21: dragging a tag onto an annotation):
1. **Graph view** (designed 2026-12-21, `docs/ui-spec.md` §11; **steps 2 and 3 built 2026-12-21**: the basic graph, then the options (tags and projects as dots, each kind of line, orphans)): a **List | Graph** switch in the Library, with the same search and filters. Items as dots colored by kind, joined by `[[links]]` and `@` citations; tags and projects as optional dots; layout with `d3-force` drawn on a canvas by Qipu. In steps: (2) the basic graph, (3) filters and options; later the local graph in the Info panel, "made from" and same-canvas lines.
2. **Citations between items: cites / cited by** (designed 2026-12-21, `docs/ui-spec.md` §11; **built; migrations 019 and 020 applied, 2026-12-21 and 2026-12-22**: matching logic, data layer, a background pass with progress, the graph arrows, *Cites* / *Cited by* in the Info panel, *Copy as BibTeX*; plus (2026-12-22) author-and-year matches as *possible*, and a citation review window on an item's text; left: outside works, backup, more exports, speed on the real library): Qipu finds, anywhere in the text of each PDF (footnotes included, no "references section" step), the DOI, ISBN or title of another item of the library, stores each citation in the table `item_references`, saves the sure ones and asks the person about the probable ones, and draws them in the Graph as arrows with their own on/off option; lists them in the Info panel under **Citations** (*Cites*, *Cited by*). All matching runs in the browser on the page text already stored for search; no outside service at first.
3. **Browser extension** — **Next** (planned 2026-12-28, `docs/ui-spec.md` §11; mockup in `docs/design/mockup-extension.html`; **steps 1 to 4 built 2026-12-28**, on `develop`; the user tried the first two on the real Google Scholar): saves references from academic pages, with their PDF when it can. A **+ Qipu** button beside each result (by itself on Google Scholar, SciELO, Redalyc, Dialnet and JSTOR; on any other list, when the toolbar button is pressed), which also shows what is already in the library, and a toolbar button for any page, with a small green arrow when the page has a PDF (the browser decides it; the extension reads nothing). It holds no keys and hands what it finds to Qipu, which saves it. In steps: (1) toolbar button on an article's page (built: a small window with title, authors and year, and the details behind *See details*; *Add*, *Add with PDF*, *Add without PDF*, or *Add the PDF to an item you have*, with a search; *already in your library*, project and tags, undo), (2, built) + Qipu on Google Scholar, (3, built) PDFs, from article pages, Google Scholar and a PDF open in the browser, with the person's own access and a permission asked for the first time; also from the pages where journals show their PDFs; an open PDF's details come from its article's page, found from its address, (4, built) + Qipu on more lists: journal issues, repositories and searches, recognised by the addresses of their articles (Redalyc, Dialnet and JSTOR still to be tried on the real sites), (5) web pages and posts as sources, (6) sharing it. Uses the standard citation tags, never Zotero's AGPL translators; it will also fill in the details of a plain web page's link typed in **+ Add → Bibliography** (decided 2026-12-18).
4. **Datasets, text analysis and figures** (below), in this order: datasets phase 1 (a source shown as a table), text analysis, figures, datasets phase 2 (charts), datasets phase 3 (cleaning).
5. **Desktop version** (below).
6. **Mobile and tablet:** a first phone version is built (§4.10, 2026-12-23). Left: trying it on real phones (iPhone Safari above all), tablets, and reading without a connection.
7. **One library on every device** — **Built** (2026-12-26, `docs/browser-data-plan.md`; see 4.8), to be tried with a real Drive, a phone and Safari. Later, perhaps, projects shared with other people.

**Before real research data goes in (must-do; pending, not urgent, decided 2026-12-21):** then real use can start (bringing in the Paperpile library and fieldwork material). Search Console already verifies qipu.com.ar (checked 2026-12-21).
- A **separate staging database** (Supabase Pro or a local Supabase), with `develop` pointed at it. Today `develop` and `main` share one database, which holds no real data.
- **Publish the Google app.** It **stays in Testing for now** (decided 2026-11-27, confirmed 2026-12-21): only the test users added in Google Cloud can sign in, and the Drive key expires every 7 days (Settings → Sync → Connect). Publishing would let **any Google account** sign in, so first comes an **invite list** in Qipu (planned 2026-12-21): Supabase refuses a sign-in whose email is not on the list, and the list is kept from the `/admin` page. Publishing also needs the privacy page on production, a home page and branding details, and *Clear all data* hidden.

**Desktop version — Planned (decided December 2026):**
- **Desktop *or* online**, not both at once: no two-way sync between them for now. A library moves from one to the other with a backup (`qipu.json`).
- Works with **local files** and a local database, offline, with no Google Drive needed. **Windows is needed**; Mac too. Only for the developer and tester friends at first (no Apple developer account yet).
- Not a separate project: the same browser code inside a desktop wrapper (Electron is the current lean; the spec once mentioned Tauri), with a third version of the data layer (local database + local folder). In the same repository, in a folder of its own. Comes after the browser extension (2026-12-28), and after the library in the browser has been tried on real devices: its database can be reused. The first estimate (4–7 weeks of sessions) is older than that library and is to be redone.

**Datasets, text analysis and figures — Planned (decided 2026-12-18):**
Simple quantitative and qualitative analysis inside Qipu, whose results become notes. Fourth in the order above.
- **Datasets: a new type of Source.** Added like any source, by dropping in or choosing a **CSV** or a **spreadsheet**. The file stays in the person's Drive (in the desktop version, their local folder) and is never altered; a small metadata file beside it keeps its description, where it came from and the type of each column. Nothing new appears in the interface until someone adds a dataset. No web scraping.
  - *Phase 1:* load, store, search and view: a searchable, sortable table.
  - *Phase 2:* charts and tables made from the data, saved as **figures** (below).
  - *Phase 3:* cleaning, kept as a saved list of steps (a recipe) that leaves the original file untouched.
  - **Out of the plan:** running R or Python inside Qipu (decided 2026-12-18: too complex). Qipu stays with simple analysis; for anything heavier the data is exported to R or other tools.
- **Text analysis of sources** (qualitative analysis of interviews, fieldnotes, documents). Two ways in: an **Analyze** button in a source's **Info** tab, and a selection of several sources in the library.
  - **First version:** **word frequency** (a ranked table and a bar chart), **word cloud**, **keyword in context** (pick a word and see every sentence with it, each linked to its place in the source), **comparison** between two groups of sources (which words are more typical of each), and **co-occurrence** (which words tend to appear near each other). Common words (stopwords) left out per language (Spanish, English, Portuguese), accents handled.
  - **Left out:** tone (sentiment) analysis and topic modeling.
  - **Coding** stays with **tags**, which already do that job.
- **Creating notes from a library selection:** the selection bar's pencil (built 2026-12-18: **note**, **matrix**, **canvas**) also offers a **figure** (word cloud, frequency chart…).
- **Figure: a new type of Note**, for every analysis result, from sources or datasets: a word cloud, a bar or pie chart, a table, a keyword-in-context list. **One type**; which form it takes is a property inside it, so the list of note types stays short. Figures sit in the library like any note, with tags, projects and links, and can be put into notes and exported to a paper.
  - **Files (file over app):** two files that travel together, in the Qipu folder next to the notes: the **image** as **SVG** (sharp at any size, opens in any browser or drawing app) and a **JSON** file with the recipe: the ids of the sources or dataset, the settings (stopwords, chart type…), the numbers behind the chart (the word counts, say), a caption and the date it was made. The database keeps only its entry in the library, as for PDFs.
  - **Static first, frozen by default:** a figure does not change when its sources change; a **Refresh** button remakes it from its recipe, so a figure in a paper never changes by accident. A dynamic version (redrawn from the recipe) can come later, with the same files.
  - What you write about a figure (interpretation) goes in an ordinary text note linked to it.

**New kinds of sources: images, web pages and social media posts — Steps 1, 2 and 3 built 2026-12-18 (decided 2026-12-18):**
Full rules in the spec (§11, *New kinds of sources*).
- **General rule: one library, the same items everywhere.** Every item lives in the library; canvases, notes, matrices, search, Jump to and the browser extension only show or point to library items, never a copy of their own. The same kinds and types are used everywhere. An image dropped into a note or onto a canvas is saved to the library first (details form), then shown there.
- **One "already in your library?" check for links**, the same everywhere (+ Add, canvases, the extension): a link is compared after tidying it (`http`/`https`, `www.`, a final `/` and tracking parameters such as `?utm_…` ignored), so the same page never becomes two items. **Built 2026-12-18** (`src/lib/links.ts`), used by + Add → Bibliography and canvases.
- **Built 2026-12-18 (step 1):** files dropped onto a canvas or into a text note go through the library first (the details form), then appear there: the item's card on the canvas, its citation `[@key]` in the note. Before, a note's editor took the drop itself (a PDF was lost, a text file's words were pasted in). Matrices take no drops.
- **Every text source is a PDF** (pasted text already is). **Type vs. file:** a source has a type (what it is) and a file (a PDF, an image, or none yet). *Image*: an image file (photos, screen captures; document scans are documents, as PDFs). *Web page*: a PDF print. *Social media post*: a PDF print or a screenshot.
- **Canvases:** link cards go away; a web address is text in a text card, optionally a clickable link (like a link in a Google Doc). Library items (web pages, posts, images) are item cards; an image card shows the picture.
- **Images, built 2026-12-18 (parts a and b):** JPG, PNG and WebP (HEIC left out for now) added in + Add → Sources or dropped anywhere become *Image* sources (`drive_image`, migration 018), the file kept as it is and named from the details (`Title_Year.jpg`); details: photographer, date, place, medium, archive. They open in the **reader**, through a one-page PDF made in memory the size of the image, so every drawing tool, comment, color, tag, Make note and Download annotated works; annotations are in the image's own pixels, with no page or "p. N"; no text search. **Part (c), built 2026-12-18:** an image dropped into a note becomes a standard Markdown image (`![Title](../File.jpg)`) shown as the picture in the editor, linked to its item and rewritten when the image is renamed; Word and Google Docs exports carry the picture; the library's *Download with annotations* gives images as annotated PDFs; canvas cards show the picture; a post (or an Image source) without a file can be given a screenshot with Attach. A file dropped on a canvas or into a note that is already in the library is shown as that item.
- **Images (design):** the file stays an image (JPG, PNG…) in the Qipu folder, never altered. A viewer like the PDF reader with squares, circles, stars, pen and comments: the **same annotations** (colors 1–5, names, tags, Make note, matrices, canvases), **in the same database table**, anchored to a place on the image instead of a PDF page; no text highlights. Put into notes as a standard Markdown image (`![caption](…)`), exported to Word and Google Docs as a picture. **Download annotated** gives a PDF with the image and the marks as standard PDF annotations; comments also go in its `@citekey.md`. CSL type `graphic`.
- **Web pages** (sources to study: an about page, a blog…): the live link, the details for a full reference (CSL `webpage`), and a **PDF print** of the page as it was that day, searchable and highlightable like any PDF. **Social media posts:** the same, with platform, author and handle, post date, link and what it is (post, comment, story, reel); CSL `post`.
  - **Built 2026-12-18 (step 2):** the *Web page* and *Social media post* types in the source form (site or platform, what a post is with APA's labels such as Photo or Status update, handle, the post's time, the **text of the post** (searchable, in Info and in its `@citekey.md`), its title filled in from the first 20 words as citation styles ask, link, date accessed filled in with today, a line on how to make the PDF print, and the one link check); **+ Add → Sources → Add web page** (from its link) saves one without a file, its PDF attached later with Attach PDF. Citations in the person's style (CSL `webpage` and `post`; a post's handle after its author in the reference list only, APA style: *Gates, B. [@BillGates]*); BibTeX and RIS exports carry the site and the date accessed. The Info panel shows the link (clickable) and the date accessed for every item that has them. A post takes a PDF print, or a screenshot since step 3 (Attach).
  - **For now:** the person makes the PDF (browser → Print → Save as PDF) and drops it into the *Web page* or *Post* form with the link; the date captured is filled in. **The goal:** the **browser extension** does it in one click (details, link and PDF print together). No fetching pages through Qipu's server, and no scraping: material is collected by hand.
- **Order (decided 2026-12-18):** **step 1** (built 2026-12-18), the general rule, the one link check and canvas links as text; **step 2** (built 2026-12-18), the *Web page* and *Post* types (forms, fields, citations, attaching the PDF; screenshots with step 3); **step 3**, images (viewer, annotations, notes, annotated download, image cards). **Later:** one-click capture with the extension, OCR of images, other page formats (a web archive), video and audio.
- **Future concerns (privacy, not decided; 2026-12-18):** location data inside photos (offer to save the Drive copy without it?); aliases for private individuals on social media (the link itself identifies them); people visible in photos (a consent / conditions-of-use field?). Already true: sources are never sent to outside services.

**Library in the browser — Trial (decided 2026-12-23):** `develop` tries keeping the library (text for search, notes, annotations, details, tags, projects) in a database inside the browser, with Google Drive as the permanent copy, so Supabase holds only accounts and the Drive key. The reason is privacy: today the full text of every PDF, sources included, is stored in Supabase. `main` (production) does not change during the trial. It began on a branch of its own, `browser-data`, and moved to `develop` the same day. Plan: `docs/browser-data-plan.md`. **Built:** a speed test with made-up text (`npm run speed-test`), and, behind a switch that is on only for `develop` (`NEXT_PUBLIC_QIPU_LIBRARY=browser`), the whole app working on a database in the browser (`src/data/browser/`), with its own backups in `Backup (browser)/`. Online since 2026-12-23 for the user to try. Also built (2026-12-23): a line in the left panel says whether everything is in Drive, with a red warning when it can't be saved there; signing out asks whether to keep or erase the library on that computer; and the privacy page describes this version.

**Speed and hosting (discussed 2026-12-23; step 1 decided and built 2026-12-26, the rest not decided):**
How Qipu would hold 1,000–5,000 users, 50–100 at once. The totals are estimates, not a load test, and assume the library in the browser (the trial above).
1. **Screens made in advance** — **Built on `develop`** (2026-12-26; on staging since 2026-12-27). Netlify's server built every screen on request, although it holds no data of the person. Now the library and the items' screen are made once, when Qipu is published, and are the same for everybody. The desktop version needs screens that work without a server too. How:
   - **Sign-in check** in the browser (`components/shell/SignInGate.tsx`, `lib/signInCheck.ts`), once, when Qipu opens. Signed out: to the front page. No connection: it says so and keeps trying; it never ends a session by itself, since the browser may hold work that is not in Drive yet. Someone signed out can load an empty frame, never data.
   - **Language:** found out in the browser too (all three already travel with the app), so each screen is made once, not once per language.
   - **Items** at `/item?id=…`: one page for all of them. Netlify keeps a copy per address, so with `/item/<id>` every item would have asked the server the first time. The old addresses are redirected.
   - **The front page too** (2026-12-27). Opening Qipu at its plain address waited on the server, with a blank screen, just to be sent on to the library: 0.3–0.6 s, and 2 s after a pause. Now it is made in advance, in Spanish, and a few lines at the top of the page (`lib/opening.ts`) decide before anything is painted: with a session kept in the browser, on to the library, showing **Qipu** meanwhile; in another language, **Qipu** covers it until it has changed.
   - **Still made for each visit:** the guide, the privacy page and `/admin`. **Still on the server:** signing in and the Drive key, asked for each time Qipu opens.
   - **A check after every build** (`scripts/check-ready-made.mjs`) stops it if one of these screens goes back to being made on request.
   - **Measured on staging** (2026-12-27, from a server, signed out): the library and items arrive in about 0.15–0.25 s from Netlify's shared copy, also an item nobody had opened, and so do the requests made while moving around that were tried. Pages still made for each visit take about 0.2–0.4 s, and 1–1.7 s on a first visit after a while. Left to see: a signed-in session on a real device, and the month's server calls in Netlify.
   - If staging still shows too many server calls: publish the app's screens as plain files.
2. **Netlify: stay on the current (legacy) free plan for now.** Its limits a month: 300 build minutes, 100 GB of traffic, 125,000 server calls. As the app is now, server calls would run out first, at roughly 400 regular users; build minutes are the likeliest to run out while testing. The newer plans have no build-minute limit and don't charge for test deploys (about $9 a month for 1,000 users, $20–33 for 5,000; prices from third-party sites, to check on Netlify's own page), but there is **no way back** to the legacy plan. Upgrade before a public launch, because going over the limits suspends the site.
3. **Cloudflare: only if build minutes or cost become a real problem.** For: traffic is free, about $5 a month with 10 million server calls, 3,000 build minutes on its free plan. Against: Next.js runs there through an adapter whose support for `proxy.ts` is still experimental, and the domain's DNS, the secret keys and the staging site would have to move. After step 1 Qipu would be mostly plain files plus two small server jobs, so it might not need the adapter.
- **Before many users, in any case:** publish the Google app, with the invite list first (above); in Testing it allows at most 100 test users. If the library stays in Supabase instead of the browser, its free 500 MB database would be filled by about two large libraries.

**Other ideas, not scheduled:**
- **Quote library:** every quote, searchable, to insert into notes and build analysis tables or charts (partly done through search and matrices).
- OCR, automatic keywords, audio / video items, a **Check files** pass, two-way sync with the Markdown files.
- Smaller planned items are marked **Planned** in §4.

---

## 6. How it is built

### 6.1 Stack
- **Next.js 16** (App Router), **React 19**, **TypeScript**, **Tailwind 3** (colors from `tokens.ts` as CSS variables, light and dark), **next-intl** (ES/EN/PT, switched in the browser).
- **Supabase:** Postgres + sign-in + REST API (PostgREST) + database functions; **row-level security** on every table.
- **Google:** sign-in with Google (through Supabase), **Drive API** with the `drive.file` permission (Qipu only sees files it created or that you picked), **Google Picker**.
- **pdf.js** (show PDFs, read text and annotations), **pdf-lib** with **@pdf-lib/fontkit** (write annotated PDFs; turn pasted texts into PDFs with the embedded EB Garamond font, OFL, in `public/fonts/`), **CodeMirror 6** (note editor), **citeproc-js** + CSL styles (citations), **React Flow** (`@xyflow/react`, MIT: the canvas board, loaded only when a canvas opens).
- **Netlify** hosts the app: `develop` = staging (develop--qipu-app.netlify.app; with the library in the browser since 2026-12-23), `browser-data` = the same version for the friends who test (browser-data--qipu-app.netlify.app, decided 2026-12-23), brought up to `develop` when a version is ready, `main` = production at **qipu.com.ar** (since 2026-12-16; DNS at Netlify, delegated from NIC Argentina). Free plan: 300 build minutes a month, so pushes are kept to 1 or 2 a day, and a push that changes only documentation is not built (`netlify.toml`, since 2026-12-18).
- **Node 22.** Every dependency pinned to an exact version: `@codemirror/*`, `@lezer/*`, `@supabase/ssr`, `@supabase/supabase-js`, `@tabler/icons-react`, `@xyflow/react`, `citeproc`, `next`, `next-intl`, `pdf-lib`, `@pdf-lib/fontkit`, `pdfjs-dist`, `react`, `react-dom`.

### 6.2 Folders (the important ones)
```
src/
  app/                    pages: / (home), /privacy, /guide, /admin, /library, /item (?id=…), /auth/callback, /api/google/token
                          (app)/ and (home)/ made in advance, the same for everybody; (public)/ made for each visit
  proxy.ts                only for /admin (signed out → /)
  data/                   THE DATA LAYER
    repository.ts         the QipuData contract (every operation)
    types.ts              domain types (Item, Annotation, Tag, Project, CslData…)
    supabase.ts           Supabase + Drive version
    memory.ts, sample.ts  in-memory version + sample library
    drive.ts              Drive API calls
    derive.ts             year / authors / citekey (same rules as the database)
    pageSearch.ts         PDF text search in two steps
  lib/
    pdf/                  read text, process, find DOI/ISBN, read and write PDF annotations, file cache
    import/               BibTeX reader, Paperpile JSON, matching, the import run
    export/               BibTeX and RIS writers, CSL-JSON; a note as a document (noteDocument.ts) and as Word (noteDocx.ts, with the docx library)
    lookup/               CrossRef / OpenLibrary / Google Books
    citations.ts          citation engine (citeproc); citationStyles.ts lists the styles
    libraryBackup.ts      backup files and the restore plan
    matrix.ts, canvas.ts, searchWords.ts, searchResults.ts, notes.ts, pandocCite.ts, noteFrom.ts, tags.ts, keywords.ts, tokens.ts…
    google/, server/      Drive access token, picker; token encryption and Google OAuth (server only)
  components/
    shell/                top bar, sidebar, settings
    phone/                the phone's header, bar, library and + Add sheet
    onboarding/           the tour, the Getting started list and the first-time tips
    library/              list, search, filters, details, selection bar
    upload/, import/, details/, googleDocs/   adding items
    reader/, textReader/  PDF reader and text reader
    note/, matrix/, canvas/   note editor, matrices, canvases
    backup/, citation/    sync, backups and restore; citation style
    tags/, ui/, public/, i18n/
  messages/es.json, en.json, pt.json   every interface text
public/csl/               bundled citation styles and locales (CC BY-SA)
public/fonts/             EB Garamond (OFL), embedded in PDFs made from pasted texts
src/app/fonts/            the interface's EB Garamond and IBM Plex Mono (OFL); Asap and Asap Condensed come with the build
supabase/migrations/      database changes, 001–019
src/content/guide/        the user guide, one Markdown file per language
extension/                the browser extension (its own README); Qipu's side is in src/lib/extension and components/extension
supabase/tests/           SQL tests for the migrations
docs/                     this overview, the spec, setup notes, mockups
```

### 6.3 The data contract (`QipuData`)
The boundary every screen respects (screens get it with `getData()`; in sample mode, `npm run preview:sample`, it is the in-memory version). Its operations, grouped:
- **Profile:** profile, palette, source types, citation style (and the uploaded style); what the person has seen of the tour.
- **Files:** create the Qipu folder, store / read / rename / label files, plain-text copies, Markdown copies of notes and pasted texts, the trash folder, backups, Google Docs.
- **Items:** list, get, create, update (with a revision check; a new citekey rewrites `@key` in citing notes), rename (rewrites `[[links]]`), trash, restore, empty trash, clear the library, free citekey.
- **Notes:** save (syncs tags and links from the text), versions.
- **Tags, projects, links:** list, set, add, rename, recolor, delete.
- **Annotations:** list, create, import from a PDF, update, delete, restore, tags, notes made from them.
- **Text and search:** save page texts, load an item's page texts, find pages, page passages, search.
- **Citations between items** (built 2026-12-21, migration 019): list citations and which items were read, save what was found in one item, confirm or reject one, forget what was read, load an item's page texts.
- **Backups:** library snapshot, restore records.
- **Recently opened.**
- **Comments and suggestions:** send one; list and delete them with the admin password.

### 6.4 Database (Postgres in Supabase)
- **Tables:** `profiles` (language, palette, source types, Drive folder, citation style), `items`, `item_pages` (text per page, with a search index), `tags`, `item_tags`, `projects` (tree; a trigger prevents cycles), `item_projects`, `item_links`, `annotations`, `annotation_tags`, `note_annotations`, `note_versions`, `item_activity` (recently opened), `feedback` (comments and suggestions; anyone signed in adds, nobody reads directly), `private.admin_password` (a salted hash), `private.google_credentials` (the encrypted Google key; only the server reads it).
- **Logic in the database:** derived fields from the CSL (year, date precision, authors text, sort key) and the citekey on creation; `updated_at` and `revision` on every change; note versions; a language-neutral, accent-free text search configuration; `search_pages` and `page_passages` for PDF text search in two steps.
- **Security:** row-level security on every table; join tables check ownership of **both** sides; permissions granted explicitly (`authenticated` for the app, `service_role` for the server, nothing for `anon`).
- **The Google key and the browser:** the lasting Drive key is kept only encrypted, in `private.google_credentials`. `/auth/callback` rewrites the sign-in cookie without Google's keys (`src/lib/server/sessionCookie.ts`, 2026-12-23), because Supabase's library puts them there; if that fails, there is no session and the person signs in again. Whoever runs Qipu holds both the encrypted key and what opens it, so they could technically reach a person's Qipu files in Drive (never the rest of the Drive); the privacy page says so in the browser version.
- **Migrations:** 001 initial (superseded) · 002 core model · 003 permissions · 004 Google credentials · 005 Drive folder · 006 keywords in search · 007 comment annotations · 008 faster deletes · 009 PDF highlights and new default colors · 010 matrices and canvases as notes · 011–013 PDF text search (each passage, then faster, then in two steps) · 014 citation style · 015 citekeys for sources · 016 comments and suggestions · 017 and 018 (see `supabase/migrations/`) · 019 citations between items (`item_references`, `item_reference_checks`) · 020 two more ways a citation is found · 021 which author names are the same person (`author_matches`).

### 6.5 Outside services
| Part | Depends on today | For |
|---|---|---|
| Sign-in | Google OAuth through Supabase Auth | who you are |
| Database | Supabase (Postgres + RLS + PostgREST) | all data |
| Files | Google Drive API (`drive.file`) + Google Picker | PDFs, copies, backups |
| Lasting Drive access | server route `/api/google/token` + key `QIPU_TOKEN_KEY` (AES-256-GCM) | renewing the Google key |
| Hosting | Netlify | serving the app |
| Bibliographic details (optional) | CrossRef, OpenLibrary, Google Books | filling in Bibliography details |
| Everything else | nothing (runs in the browser) | reading, highlighting, exports, import, citations |

### 6.6 How changes are made
- Work happens on the `develop` branch (staging); `main` (production) is only updated when the developer explicitly says so. Releases are marked with tags (first: v0.1-mvp).
- Before every commit: `npm run check` (lint + typecheck + tests + build).
- Every push runs a **GitHub check**: lint, typecheck, tests, build; every migration on a fresh database plus its SQL tests; the data layer against a real Postgres + PostgREST.
- **Database changes** are new migration files, shown to the developer, then applied from GitHub with a button (Actions → Apply database migrations: Preview, then Apply). See `docs/setup-migrations.md`.

---

## 7. Key flows, step by step

**Open a PDF and highlight:** click the title → read the file (browser cache or Drive) → pdf.js shows it → select text → Qipu computes the rectangles of each line in PDF points, the text, the words before and after, and the printed page → key 1–5 → the annotation is saved. Drawing converts PDF points to page percentages, so it never depends on the zoom.

**Process a PDF:** read the text of every page, check whether it has text at all, look for DOIs / ISBNs, guess the title (largest text on page 1), read the PDF's own details (and, only while it is being added, its annotations) → save the page texts → save the plain-text copy in Drive → update the item (pages, scanned or not, what was found, the PDF's keywords).

**Save an item's details:** rename it if the title changed (rewrites links in notes) → a new citekey if author or year changed → rename the PDF and its `.txt` copy in Drive → save.

**Import from Paperpile:** read the JSON → choose the PDFs → match → review → save every reference (with its original date added) → tags and projects → copy or upload each PDF named `Author_Year` → read the PDFs in the background.

**Search everything:** Enter → the browser matches annotations, notes and pasted texts; the database lists every PDF with the words and its first matching pages → the list shows at once → passages for those pages arrive in small batches.

**Make a note from annotations:** tick annotations → the note gets `[[the text's title]]`, then each quote with its citation in the chosen style, linked to the passage → it opens in the editor → its Markdown copy is written to Drive a few seconds later.

**Daily backup:** about 15 seconds after the library loads, if there is no backup from today → take a snapshot of the library → write the three files to a new folder in `Backup/` → move backups beyond the newest 14 to Drive's trash.

---

## 8. Quick glossary
- **Item:** anything in the library (bibliography, source or note).
- **CSL-JSON:** the standard format for bibliographic details, which citation styles read.
- **CSL style:** a file that describes a citation style (APA, Chicago…); thousands exist.
- **Citekey:** a reference's short, stable key (`mayer2002b`).
- **Process:** read a PDF's text, to search it and find its identifiers.
- **Printed page / locator:** the page number you cite ("p. 17"), not the PDF's page number.
- **Color slot:** one of the five highlight colors (1–5), with an optional name.
- **Keyword:** a term from the document itself (a quiet layer, not a tag).
- **Passage:** an annotation or a piece of text that matches a search.
- **Matrix:** a note shown as a table: sources in rows, searches in columns.
- **Creations** (since 2026-12-19; stored as `note`): the kind of everything you make: text notes, matrices, canvases, later figures.
- **Dataset** (planned): a source that is a table of data (a CSV or spreadsheet).
- **Figure** (planned): a note that is an analysis result (chart, table, word cloud), kept as an SVG image plus a JSON recipe.
- **Data layer:** the `QipuData` contract, the only door between the screens and storage.
- **Staging / production:** the test site (`develop`) and the real site (`main`).
