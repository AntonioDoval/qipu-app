# Qipu — product & UI spec

The detailed rules for every screen, with the date of each decision. First agreed in the design reviews of 2026-11-24 to 2026-11-26 and extended since; most of it is built.
For the general picture (what Qipu is, how it is built, and what is **built**, **planned** or just an **idea**), read **`docs/overview.md`** first. Where the two differ, this spec wins.

- `docs/design/mockup-v3.html`: the clickable mockup. **Partly outdated:** it still shows three tabs (Library · Reader · Notes). The agreed design (§2) has a single Library view instead. Colors, sidebar, library list, reader and note editor still apply.
- `docs/design/mockup-v1.html` and `mockup-v2.html`: earlier mockups, kept for history.
- Where a mockup disagrees with this document, this document wins.

Scope for now: text items only (PDFs and pasted text). Images, video and audio come later.

---

## 1. Core model

### Three kinds of item
| Kind | ES | Types inside |
|---|---|---|
| **Bibliography** | Bibliografía | CSL types: book, chapter, article, thesis, report / working paper, conference paper |
| **Sources** | Fuentes | interview, document, archival record, webpage, social media post (2026-12-18), image… **plus user-defined types** |
| **Creations** (shown name since 2026-12-19; stored kind `note`) | Creaciones (PT Criações) | note, matrix, canvas |

- **The Notes kind is called Creations** (decided 2026-12-18 as *Productions*, renamed *Creations* and applied 2026-12-19; ES *Creaciones*, PT *Criações*). It holds everything the person makes: text note, matrix, canvas and, later, figure. Only the shown name changes: the kind's name in the library's filters and badges, **+ Add → Creations** (then Text note · Matrix · Canvas), counts (*3 creations*, also in Restore) and the guide. The **Note** type keeps its name, the stored kind stays `note`, and the Drive folder stays `Notas/` / `Notes/`, so no data or file changes.
- **One library, the same items everywhere** (decided 2026-12-18; the rule and the link check built 2026-12-18, the new source types planned): every item lives in the library, and canvases, notes, matrices, search and the browser extension only show or point to library items. **Every text source is a PDF.** A source has a **type** and a **file** (PDF, image, or none). See §11, *New kinds of sources*.
- There is **no "fieldnote" type**. Existing field notes are uploaded or pasted as a Source. Notes written inside Qipu are Notes.
- Each kind has a **general icon**, and **each type its own icon** (decided 2026-12-16), with the type in small grey text next to it. The list is in §10 *Icons and colors*.

### One view at a time, one browser window (decided 2026-11-26)
- **Library** is the home: one list of **everything** (Bibliography, Sources and Notes).
- **Opening** an item or note replaces the library in the same place: the **reader** for Bibliography and Sources (PDF or pasted text), the **note editor** for notes.
- **Back to the library** with one click: the Qipu logo (always), **← Library** in the top bar on the first item opened (it becomes **← Back** after that, see §2), or the browser's back button.
- **The library keeps its state** when you come back: search, filters, sort, scroll position and selection.
- **Moving never looks stuck** (decided and built 2026-12-18). Going to the library or an item waits on the server for a moment, and creating something waits on saving first. Meanwhile a small card (the dialogs' look, without ×) says what is happening and to what: **Opening… / the item's title**, **Opening the library…**, **Creating note… / canvas… / matrix…** with the new title, **Restoring…**. While something is being made or the next page is asked for, it sits over the dimmed screen, which can't be clicked (no double notes). Once the new page has started, it sits in that page's place until the page is ready. It shows only after **0.3 s**, so quick moves don't flicker; once shown it stays at least 0.4 s; it gives up after 15 s.
- **Fast back and forth** (2026-12-18): pages already visited stay in the browser for **30 minutes**, so going back to the library or to an item opened recently doesn't ask the server again (pages hold no data of their own: the library lives in the browser). The library page is fetched in the background as soon as the top bar shows, so even the first trip back is instant. Signing out clears them. The sign-in check on each page uses the project's public key (`getClaims`, ECC signing keys) instead of a call to Supabase.
- **Selection bar** (decided 2026-12-17): always shown above the list, greyed out and saying "Nothing selected" while no box is ticked (the select-all box is in the list's header). Short, on one line, no wrapping: the count ("4 selected") with ✕ to clear the selection, then icon-only buttons named on hover — **Make** (the pencil, below), **Tag**, **Add to project**, **Export** and **Delete** (red bin; moves to the trash after asking twice, with Undo) — then **Process N PDFs** (labelled, only when some PDFs are unread). **On its right, the active filters and the search as removable badges** (decided 2026-12-18), so no extra row appears under the search bar: they keep to one line, filling the room left; the ones that don't fit collapse into a **+N** pill that lists them, and **Clear filters** stays visible (it goes into +N too only when nothing else fits). Not in the trash.
- **Make** (the pencil; decided 2026-12-18, replacing *Create matrix from this search* and *Add as a matrix column*): makes a **Note**, a **Matrix** or a **Canvas** from the ticked items or, with none ticked, from every item the list shows (in list order), with the passages shown under each. The menu says which ("From the 3 ticked items…" / "Nothing is ticked: from the 12 items the list shows…").
  - **Note:** for each item its citation (`@citekey`, or `[[Title]]` without one) and then its passages: an annotation as *Make note* brings it (a quote with its Pandoc citation), a passage of the text as a quote at its printed page (`> … [@mauss1925, p. 81]`; "#" and brackets escaped, so a note's own tags and links don't tag or link the new one). The note keeps the annotations it was made from. Named after the words searched, else the tags, else *Untitled note*.
  - **Matrix** opens a second step: **New matrix** — with items ticked, they are its rows, added by hand (notes can't be rows); with none, its rows are the filters, kept live; the search is the first column (as before: several tags, a column each; nothing, the four tags most used in these rows) — and, when there is a search, **add it as a column** of one of the existing matrices.
  - **Canvas:** an item card for each item, four per row, with its passages stacked under it (annotations as highlight cards, passages of the text as text cards). Named like the note.
  - **Limits:** above **50** items (note), cards (canvas) or rows (matrix) it asks first ("This makes a canvas with 120 cards. Go ahead?"); a note or canvas above **300** is not made (the option says to narrow the search or tick fewer). A matrix only keeps its filters or rows, so it is never refused. **Export** opens a small panel: **Copy references** (in the citation style), **Download files** (as they are; plus **with annotations** when a PDF among them has any), **Export BibTeX** and **Export RIS**. In the trash the bar offers **Restore**.
- **Reopening a text returns to the page you were on.** (Built 2026-12-17.) The PDF reader remembers the page; the text reader (pasted texts, Google Docs) how far down it was scrolled, as a share of the page so it holds at another zoom. Kept per item in this browser's storage (the last 300 texts; a convenience of the device, not research data, so not synced). A link that points somewhere — a highlight (`?a=`), a searched word (`?q=`), a citation's page (`?p=`) — wins over the remembered place.
- **The right panel's tabs** (decided 2026-12-17): wherever an item has tabs, **Info is the first, on the left**, and opening an item **always shows Info** (reader: Info · Annotations · Search; text note: Info · Search; matrix: Info only, no tabs since 2026-12-18; canvas: Info · Search). Only a link into the item shows another tab: a highlight (`?a=`) opens Annotations, a searched word (`?q=`) opens Search. A new matrix no longer opens the panel on its own.
- Every item has its own URL (`/item/[uuid]`), so Cmd/Ctrl+click opens anything in a new browser tab. Together with the sidebar and **Jump to** (⌘O), this replaces tabs for switching between texts.

---

## 2. Top bar (always visible)

```
In the library:   [◧]  Qipu                                                        [◨]
Item open:        [◧]  Qipu   [← Back]     (▤ Article)  Mauss, 1925                [◨]
First item open:  [◧]  Qipu   [← Library]  (▤ Article)  Mauss, 1925                [◨]
```

From left to right:
1. **Left sidebar toggle** (⌃⌘S; Ctrl+Alt+S on Windows). Fixed position whether the sidebar is open or closed.
2. **Qipu logo/name.** Always goes to the Library home: no filters, no search.
3. Only while something is open: **← Back** as a clearly visible button (white, bordered), then a badge with the item's icon and type ("Article", "Book", "Interview", "Note"…; decided 2026-12-08), then the item's short name.
   - Bibliography / Sources: `author, year`. The author is cut at 15 characters, with "…" **only if it was cut** (e.g. "Malinowski, 1922", "Municipalidad P…, 2019"). If there is no author, the title is used.
   - Notes: the note's title, cut at 15 characters with "…" only if cut.
   - **← Back** (decided 2026-12-15) returns to the item opened before this one. Qipu keeps the items opened one after another since you last left the library (a note → the paper it cites → another note → a source), and each ← Back goes one step further back; its tooltip names where it goes ("Back to “Mauss, 1925”"). On the first item it reads **← Library** and goes to the library as you left it. Opening an item adds a step (also one opened before); the browser's back and forward keep the record in step; going to the library clears it. Items moved to the trash since are skipped. The record lasts for the browser tab, through reloads.
4. Far right: **right panel toggle** (⌃⌘I; Ctrl+Alt+I on Windows). Fixed position whether the panel is open or closed.

- Panel shortcuts use letters (matched by physical key) so they work on any keyboard layout; ⌘\ and ⌘. were dropped because they are hard to type on a Latin American layout (decided 2026-11-27).
- There are no tabs, and no Finder or Shortcuts buttons. **Jump to** (⌘O; Ctrl+O on Windows and Linux) is a keyboard shortcut only. The shortcut list lives in Settings.

### Jump to (⌘O / Ctrl+O) — built 2026-12-18
- **The shortcut** (decided 2026-12-18): ⌘O, like Obsidian's quick switcher, instead of the ⌘K planned before, because ⌘K is *link* in the note editor and must keep working there. Matched by physical key, so it works on any keyboard layout; it replaces the browser's *Open file*. Pressing it again closes the box. It works on every signed-in screen: library, reader, note editor, matrices and canvases.
- **A centred dialog** (the shared one, with ×) titled *Jump to*, with a search box and a list.
- **Empty box:** *Recently opened*, the last 8 items opened (newest first; this browser remembers the last 30, like the reading place: a convenience of the device, not synced), then *Actions*.
- **Typing** finds **items** with the library's quick filter (title, authors, citekey, keywords; accents and capitals ignored, every word must appear). Titles that start with the words come first, then titles that contain them, then the rest; within each, recently opened first, then most recently changed. Then matching **projects** and **tags** (up to 5 each; choosing one shows the library filtered by it), then matching **actions**.
- **Each item row:** the type's icon in its kind's colour, the title, and in grey the type and *author, year* (notes: the type only).
- **Actions:** New text note · New matrix · New canvas · Add a source · Add bibliography · Import a library · Settings · Trash. Projects, tags and actions can each be switched off in one place in the code (`JUMP_SHOWS` in `src/lib/jump.ts`), to keep the box to items only.
- **Keys:** ↑/↓ move, **Enter** opens, **⌘/Ctrl+Enter** (or ⌘/Ctrl+click) opens an item in a new browser tab, **Escape** closes and puts the cursor back where it was (e.g. in the note being written). A line at the bottom recalls them.

---

## 3. Left sidebar (the same everywhere)

```
Library  12               (opens the whole library, no filters)
▾ Projects            +
   ▸ Thesis
       ▾ Ch. 2 — The Huancayo feria
           📕 The Articulated Peasant
           🗃 Entrevista a Doña R.
           ✎ Notes on the interview…
▸ Tags
Trash
(●) Ana                   (your Google picture and first name: opens Settings)
```

- **Settings window** (decided 2026-12-16, replaces the small Settings menu): the bottom of the sidebar shows the person's **Google profile picture** (their initials in a circle when there is none) and **first name**; clicking it opens Settings as a window over the page, with a **menu on the left** and the chosen **section on the right**. It **always opens on Account**. Escape, × or a click outside closes it; a dialog opened over it (Restore, Clear all data) closes first.
  - **Account:** picture, full name, Google email, "Signed in with Google", **Sign out**. Below, **Qipu for your computer**: "Download the desktop version", greyed out, marked **Available soon**.
  - **Language:** Español · English · Português (Brazilian Portuguese, added 2026-12-17). Dates follow the language (British English, Brazilian Portuguese), and so do citations (see *Citation style* in §6). With no choice made yet, Qipu takes the browser's language (any `pt-…` → Portuguese), else Spanish.
  - **Theme:** Light · Dark · System, each with an outline icon (sun · moon · laptop), and below them a **small drawing of Qipu** (top bar, sidebar, library rows with their kind colors, details panel) in the chosen theme, made with the real color tokens; for System, light on the left and dark on the right (decided 2026-12-16). See *Dark theme* in §10.
  - **Sync:** Google Drive and backups, shown right there (see *Settings → Sync* in §11), with **Testing → Clear all data** at the bottom. A red dot next to *Sync* in the menu when Drive needs attention (not connected, no folder, last sync failed).
  - **Citations:** the citation style, with its example.
  - **Keyboard shortcuts:** the list.
  - **Help and suggestions** (built 2026-12-17): **User guide**, a short line and *Open the user guide*, which opens `/guide` in a new tab; below, **Send a comment or suggestion**: a text box (required, up to 5,000 characters), **Name (optional)** and **Email (optional)**, and **Send**. On success a "Thanks!" message and the form empties; on failure a red line under it. Nothing else is kept with the message, not even who sent it (migration 016). The developer reads them at `/admin`.
  - The menu has room for more sections later.

- **No search box in the sidebar** (removed 2026-12-08: it duplicated the Library search, which also suggests tags and projects).
- **Library** (decided 2026-12-08, replacing the old "All items" list): opens the Library with every filter, search and the Trash view cleared. The number of items and notes sits next to it. No dropdown.
- **Projects:**
  - **+** creates a project. Hover a project and press its **+** to create a subproject (max depth 20).
  - **▸ / ▾** opens a project in place, showing its subprojects and its items and notes.
  - **Clicking a project's name** shows the Library filtered to that project (shown as a removable badge on the right of the Library's selection bar).
- **Tags:** tree by path (`andes` → `ayni`). Clicking a tag shows the Library filtered to that tag. Tags have no +; they are created by typing them.
- **Drag and drop** (built 2026-12-17; native browser drag and drop, no library). Every drop shows a short message with **Undo**, which undoes only what changed (items that already had the tag or were already in the project are left alone). While something is held over a place that takes it, that place lights up; resting on a closed project or a closed section for a moment opens it. A small label under the pointer says what is held ("3 items", "#andes", the project's name).
  - **A tag onto the library list:** the row gets the tag; if the row is one of the checked rows, all checked rows get it (they all light up).
  - **Items onto a tag** (a row, the checked rows when the row is one of them, or an item listed under a project in the sidebar): they all get the tag.
  - **Items onto a project:** they are added to it (an item can be in several projects). Holding **⌥ Option (Alt)** while dropping **moves** them: they also leave the project the library was showing, and its subprojects (never the target).
  - **A project onto a project:** it goes inside (with its subprojects and items); onto the **Projects** heading, back to the top. Not into itself or its own subprojects, and not deeper than 20 levels.
  - **A tag onto a tag:** it goes inside, with its child tags (`ayni` onto `andes` → `andes/ayni`), also rewriting `#tags` in notes; onto the **Tags** heading, back to the top. A tag that already exists at the new place is refused (merging tags is not available yet).
  - **Items onto Trash:** asks twice, like every delete, then moves them; **items from the Trash view onto Library:** restores them.
  - Dragging is a shortcut: every drop has a button or menu that does the same (the selection bar, the row and project menus). Touch screens and keyboards use those, since browsers don't drag with fingers.
  - **Planned (second round):** files from the computer onto a project or tag (uploaded already filed). (Dropped: an item onto a note to insert a `[[link]]`, 2026-12-19; a tag onto an annotation, 2026-12-21.)
- The sidebar has **no filter button**. There is **no global "Working in" project mode**: projects filter the Library only.
- Each section collapses. The open/closed state is remembered.

---

## 4. Library

### Search bar (independent from the sidebar)
- **What to search in** (decided 2026-12-18): a choice of four next to the search bar, **Details · Text · Annotations · All**. **Details** is the default. It is one search, not separate modes: the results always look the same (items, with their passages listed under each, §7 A); the choice only says where the words are looked for.
  - **Details:** title, authors, citekey, keywords and the item's comment (a note's title). Items only, no passages.
  - **Text:** the details **and** the text inside: PDF pages, notes and pasted texts. Text passages under each item.
  - **Annotations:** only your annotations (highlights, comments, shapes), never an item's details. An item shows only when one of its annotations matches, with those annotations under it. With no words, every annotation shows under its item (with the tags, if any are chosen).
  - **All:** details, text and annotations (annotations first under each item).
  - The choice is kept like the rest of the library's state; **Clear filters** keeps it; the Qipu logo goes back to Details. The search bar's placeholder says what Enter will do.
- Typing filters by title, authors, citekey and keywords instantly (with Details, Text and All; with Annotations typing waits for **Enter**). **Enter** searches with the search rules (§7 A) in what is chosen; with Text or All it also asks the database for the PDF pages.
- **Suggestions while typing** (decided 2026-12-08): tags and projects whose name matches show under the search bar (projects with their place, "Thesis / Ch. 2"). Choosing one (click, or ↑↓ and Enter) filters the library by it; Enter with nothing chosen searches the full text.
- **Filter** button (an icon only, with the word *Filter* on hover, 2026-12-21; decided 2026-12-08; redesigned 2026-12-09 and 2026-12-13). The panel opens toward the left (under the button's right edge), so it is never cut off. Two sections:
  - **Items · where to look** (the items; a matrix's rows; was "Sources · where to look", renamed 2026-12-18 because sources are their own kind):
    - **Creations · Sources · Bibliography** (*Notes* until 2026-12-19) as three equal buttons, each on or off on its own (all on by default). Under each, a small **types** dropdown ("All" / "3 of 7"). It opens a list of that kind's types in the library, with counts and **All · None**; all are ticked by default, and you tick one or several. Notes have a single type for now; the list is ready for note types.
    - **Project** (with its subprojects), **With the tags** (several since 2026-12-18; with more than one, **any of them** or **all at once**, where codes overlap), **Without the tags**, **Years** from–to (items without a year are left out once a year is set).
    - **Tags reach what they are on** (decided 2026-12-18): with Details or Text, the tags choose **items** (by the items' own tags); with Annotations, they choose **annotations** (by the annotations' own tags; an item's tags don't count); with All, both: items with the tags (their details and text), and annotations with the tags under their item, even when the item itself doesn't have them. **Without the tags** leaves out every item that has one (with its annotations), and every annotation that has one. A short line under the tags in the panel says which applies.
    - **Has**: **PDF** and **Annotations**, each **Any · With · Without**. "Without" finds what is still to complete, e.g. references without a PDF, or PDFs without annotations.
  - The old second section, **Passages · what to show** (only in annotations, annotation tags, colors, types), was **removed** on 2026-12-18: the search's choice (Annotations) and the tags, which now choose annotations when searching them, cover it; filtering by color or type was not needed (the reader's Annotations panel still filters by color).
  - Tags and projects can also be chosen from the sidebar (just that tag) or the search suggestions (added to the tags chosen). Every active filter shows as a removable badge on the right of the selection bar (§1) ("#deuda", "Bibliography: 1 of 2 types", "Without PDF", "Years 1990–2010"); with several tags, a small badge says **any of them** / **all at once** and switches it.
- **+ Add** button (items) and **+ New note**; a **view icon** (list ↔ graph) at the end of the search row.

### List
| Column | Details |
|---|---|
| Kind | Icon plus type in small grey text |
| Title | |
| Authors | "Malinowski" · "Alberti & Mayer" · "Mayer et al."; sorts by first author's surname. Empty for notes. |
| Year | Empty for notes |
| Created | Smart dates; **default sort: newest first** |
| Modified | Smart dates |
| Tags | |
| Has | Number of annotations, number of notes, PDF |

- **Smart dates:** "14:32" (today) → "Yesterday" → "Mon" → "12 Mar" (this year) → "12 Mar 2024". Full timestamp on hover. Dates follow the language setting (es · en · pt).
- Click a header to sort; click again to flip the order. The **Filter** panel ends with the columns (a two-column grid of checkboxes, list view only, remembered) and the row-height slider (changed 2026-12-21; they used to have their own button).
- **Every badge is clickable:** tag → Library filtered by that tag; project → Library filtered by that project; item or note → opens it. In list rows, clicking a badge filters instead of selecting the row.
- **Multi-select actions** (the selection bar, §1): tag, add to project, **Export**, **Delete**. **Add tag** and **Add to project** open a small search box over the existing ones, with **Create tag / project «…»** when nothing matches (decided 2026-12-08). For references (bibliography and sources; notes are left out):
  - **Copy references** (built 2026-12-14): their entries in the chosen citation style, sorted the way the style sorts, ready to paste into a paper's reference list. Copied as plain text (one entry per line) and as HTML with italics and the style's hanging indent (Word, Google Docs). The message says how many were copied and how many the style leaves out of its reference list (e.g. interviews in APA, which are personal communications).
  - **Export BibTeX** and **Export RIS** (in **Export**, built 2026-12-17; RIS the same day). RIS (`qipu.ris`, for EndNote, Mendeley, RefWorks…) is our own writer from the CSL-JSON (no Zotero code): CSL types to RIS types (JOUR, MGZN, NEWS, BOOK, CHAP, THES, RPRT, CONF, ELEC, UNPB…, else GEN; sources such as interviews are GEN), authors `AU  - Family, Given` (editors A2), TI, T2 (journal or book), PY / DA, VL, IS, SP / EP, ET, PB, CY, DO, SN (ISBN), UR, LA, AB, one KW per keyword, the comment as N1; CRLF line endings and `ER  - ` closing each record.
- Right panel: details of the selected item.
- **Empty library (first run)** (built 2026-12-17): a clear empty state, shown only when the library has no items at all (a search or filter that finds nothing keeps its own "No matches" line; the trash its own). The inbox icon, "Your library is empty", "Start with what you already have.", then three calm cards side by side (stacked on phones), each with its icon in its kind's colour, a name and a short hint: **Add PDFs** (the + Add → Bibliography dialog), **Import a library** (+ Add → Library: Paperpile, Zotero, BibTeX) and **Write a note** (a new text note, opened). Under them, a quiet line: PDFs can also be dropped anywhere on the page (which still works). Works in the dark theme.

### Adding items (+ Add)
**Menu (decided 2026-12-19, replaces 2026-12-08):** **Creations** ("Text note · Matrix · Canvas") · **Sources** ("Fieldnotes, interviews, documents…") · **Bibliography** ("Articles, books, chapters, theses…"). **Importing a library** moved into the Bibliography window (below); it is also in **Jump to** and on the empty library's first steps.
- **Creations** (*Note* until 2026-12-19) asks which type (decided 2026-12-10) in a centered dialog of its own, *New note*, like the other kinds (decided 2026-12-18; before, the three choices replaced it inside the menu): three cards side by side, **Text** (opens a new note in the note editor) · **Matrix** (opens a new matrix) · **Canvas** (opens an empty canvas), each with a line saying what it is. ✕, Escape or a click outside closes it. See §7.
- **Sources** opens a window with four ways in: from this computer (drop PDFs or click to choose; a large area at the top), and below it, **side by side** (2026-12-19, to save space; each only an icon above its name, no explanation line), **From Google Drive**, **Paste text** (the usual details form, kind fixed to Source, plus the text, which may be Markdown) and **Add web page** (a web page or post from its link, its PDF print attached later; built 2026-12-18, named *A web page or post, from its link* until 2026-12-19; see §11, *New kinds of sources*). The drop area keeps its explanation line, and so do the Bibliography window's buttons. **The pasted text becomes a PDF** (decided 2026-12-17; always, no option to keep it as text): see *Pasted text becomes a PDF* below.
- **Bibliography** opens the same window without Paste text: the drop area, then **From Google Drive** and **Add by hand** side by side (2026-12-19, to save space), then **a reference without a PDF** (built 2026-12-18) under a line, *Or add a reference without a PDF*, then **Import a library** under a last line:
  - **A box**, *Type or paste a DOI, ISBN, ISSN or link*. As you type, a small label at its end says what Qipu recognises: **DOI** (bare, `doi:…` or a `doi.org` link), **ISBN** (10 or 13 digits, hyphens or spaces allowed), **ISSN** (`NNNN-NNNX`), **Link**, **Link · DOI** / **Link · ISBN** (a link that contains one: publisher pages such as `…/doi/full/10.…`, a `?doi=` parameter, an `…/isbn/…` page like OpenLibrary's), or **Not recognised**. ISBN and ISSN check digits are checked. Recognising happens in the browser (`src/lib/lookup/identify.ts`, tested).
  - **Enter** (or the arrow button) looks the details up (DOI → CrossRef; ISBN → OpenLibrary, then Google Books; only the identifier is sent) and opens the usual **details form** (*New reference*, kind fixed to Bibliography) filled in with what was found, to check, edit and save. The DOI, ISBN or link typed stays in its field. *Found online from …* / *Nothing was found for … or Qipu could not go online* (the form keeps the identifier, the rest by hand) is said above the form. **Search again** in the form works from its DOI, ISBN or title.
  - **ISSN** (decided 2026-12-18): it names a journal, not an article or a book, so it is not looked up: Qipu says so and asks for the article's DOI or the book's ISBN, or Add by hand. An ISBN with a wrong check digit, or text that is none of these, gets a short message instead of a lookup.
  - **A plain web page** (a link without a DOI or ISBN; decided 2026-12-18): opens the form with the link in the URL field and a note that Qipu can't read a web page's details yet; reading a page's citation tags is left for the **browser extension** (§ roadmap), since the browser's cross-site rules block it and a server route would send the page address to Qipu's server.
  - **Already in the library:** a DOI, an ISBN (10 and 13 count as the same book) or, for a plain link, the same page already on a reference (by the one link check, §11 *New kinds of sources*: `http`/`https`, `www.`, a final `/` and tracking parameters ignored) says *Already in your library: "…"* with **Open it** and **Add anyway**; in the Trash, **Restore** and **Add anyway**.
  - **Add by hand** (next to *From Google Drive*, above the box since 2026-12-19): the same form, empty — a blank reference card.
  - Saving creates a **reference without a PDF** (citekey as usual) and opens it. Its PDF can be attached later (**Attach PDF**, §6 Other).
  - **Import a library** (moved here from the + Add menu 2026-12-19): under a last line, *Or bring in a whole library*, a button **Import a library** ("Import BibTeX or JSON files from Zotero, Mendeley, Paperpile or others") closes this window and opens the library import (§5).
- **Pasted text becomes a PDF** (built 2026-12-17). Saving makes a PDF **in the browser** (nothing is sent to any service) and it then goes exactly the way of a PDF from this computer: stored in the Qipu folder, labelled, **read** (page texts for search, the plain-text `.txt` copy), and named from its details (citekey, `Surname_Year.pdf` or the title). It opens in the PDF reader, where everything a PDF has works: highlights (keys 1–5), shapes, comments, Make note, annotated download, matrices, canvases, citations with page numbers. The Save button says what it is doing (making the PDF, saving it in Drive, reading it, naming the file). The first time, if no Qipu folder is chosen yet, the folder window comes first.
  - **The page:** A4, margins about 2.6 cm, **EB Garamond** (chosen 2026-12-17; SIL Open Font License, files and licence in `public/fonts/eb-garamond/`), embedded with only the letters used, so every Spanish and Portuguese character (á é í ó ú ñ ü ã õ ç “ ” — … ¿ ¡) is right. Body 11.5 pt. At the top of page 1: the type (small capitals, grey), the title (bold), the authors, or else the interviewee's alias, and the date, then a thin rule. Page numbers centred at the foot, from 1, so the printed page is the PDF page.
  - **The text:** real, selectable text (each line drawn with its spaces; no ligatures, so "fi" stays two letters for search). Read as Markdown like the text reader: headings, **bold**, *italics*, ~~strikethrough~~, lists (bullets and numbers, nested), quotes (indented with a line), code, rules, tables (cells joined with " · "); line breaks inside a paragraph are kept. Long texts flow over as many pages as needed; a heading is not left alone at the foot of a page. A character the font cannot draw (e.g. Chinese) becomes "?".
  - The PDF's own details: title and author (the same as the header), creator "Qipu".
  - Texts pasted before 2026-12-17 stay as they were (text reader, `.md` copy); Google Docs already arrive as PDFs and are unchanged.
- The kind is already chosen, so the upload doesn't ask "Bibliography or Source?" again.
- **Drop PDFs anywhere** on the screen: they are added, and Qipu asks "Bibliography or Source?" first. Dropped on a **canvas**, the saved item's card then appears where it was dropped; dropped into a **text note**, its citation `[@key]` goes where it was dropped (built 2026-12-18; see §11, *New kinds of sources*).
- **Google Docs become PDFs** (decided 2026-12-08): the Drive picker shows Docs next to PDFs. A picked Doc is converted by Drive into a PDF, stored in the Qipu folder and goes through the usual upload (details, processing). The original Doc is never touched. The item quietly keeps which Doc it came from (`metadata.googleDoc`), so picking the same Doc again says "Already in your library" (a converted PDF is never byte-identical, so the usual fingerprint check can't catch it). Keeping the link costs nothing and leaves room for an "Update from Docs" later. Images in a Doc stay in its PDF.
- Built but hidden for now: the per-Doc choice **Source (linked, read-only Markdown) / Note / PDF** with Open in Docs / Update from Docs. The few Docs already added that way keep working.

**Held (decided 2026-12-08):** Note → Google Docs (send a note to Docs as a new Doc, with the reference list at the end). Not built yet.

| Option | Kind |
|---|---|
| Upload files (or drag & drop anywhere) | Bibliography or Source |
| Add by DOI / ISBN / link (built 2026-12-18) | Bibliography |
| Import a library (BibTeX/RIS + PDFs, e.g. from Paperpile; in the Bibliography window), §5 | Bibliography |
| Add reference by hand (no PDF, built 2026-12-18) | **Bibliography only** |
| Paste text (Source window) | Source |
| Google Docs (from the Drive picker, as PDFs) | Bibliography or Source |

New notes come from **+ New note**, ⌘⌥N or **Jump to** (⌘O → *New text note*).

### One details screen (decided 2026-12-18)
The details of a new or existing item are always checked and edited on **the same screen**: adding PDFs from this computer or Google Drive, a reference by DOI / ISBN / link, **Add by hand**, **Edit details**, **Paste text**, and a reference opened from an **import's review**. Same frame (`DetailsScreen`), same form (`DetailsForm`): a short notice on top when there is something to say (found online, nothing found, from the imported file), a list on the left **only when there are several items** (several PDFs at once), the form, and Cancel / Save at the foot. Added by hand, the form is empty; otherwise it shows what is already known (from the PDF, a lookup or the export) and everything else can be filled in or changed.

**Standard fields** (decided 2026-12-18). The form follows the CSL fields that citation styles (APA, Chicago…) use for each type; everything is stored as CSL-JSON, so it travels to BibTeX, RIS and other managers. Besides type, title, authors and date:

| Type | Fields | Under **More fields** |
|---|---|---|
| Article | Journal, volume, issue, pages, DOI, link | ISSN, language, abstract, date accessed |
| Book | Editors, edition, publisher, place, ISBN, DOI | Series, number in the series, number of pages, link, language, abstract, date accessed |
| Chapter | Book title, editors of the book, edition, publisher, place, pages, ISBN, DOI | Series, number in the series, link, language, abstract, date accessed |
| Thesis | Kind of thesis (PhD, MA…), university, place, link, DOI | Number of pages, language, abstract, date accessed |
| Report | Institution, place, series, report number, link, DOI | Editors, pages, language, abstract, date accessed |
| Conference paper | Proceedings, editors, publisher, place, pages, DOI, link | Series, language, abstract, date accessed |

*More fields* opens by itself when one of them already has something (e.g. an imported abstract). Sources keep their own fields (below). Fields the form doesn't show are kept as they are.

### Upload dialog
- **Multiple files:** file list on the left, form for the selected file on the right. **Every file is set up individually.** Each shows complete / missing info and can be saved on its own. Optional "Copy settings from previous file" (it pre-fills only; nothing applies to all files at once).
- **Footer: Cancel · Save** (decided 2026-12-18 by the user). **Save** saves the file shown (*Save and next* while others are still to check) and, after the last one, **closes the dialog**. **Cancel, ×, Escape or a click outside** all ask the same question when PDFs of this batch are still unsaved (decided 2026-12-18 by the user): *Keep the N PDFs you just added?* with **Keep, complete later** (the dialog closes; they stay in the library under their file name, to finish with ⋯ → Edit details or the uploads panel's *Review*) or **Remove them**, which undoes the upload: the PDFs of this batch not saved yet are removed for good (item, page text, annotations) and their files in the Qipu folder go to Drive's own trash (recoverable there 30 days); ones still uploading or being read are removed as soon as they arrive; already saved ones stay. A message says how many were removed. Escape or a click outside the question goes back to the form. With nothing left unsaved, the dialog just closes. Data layer: `discardItems(ids)` (both backends; shares the empty-trash code).
- **Per file:** Bibliography or Source · project(s) · tags.
- **Bibliography:** details **detected automatically** (§5), shown for checking.
- **Source:**
  - type (default list, plus custom types the user adds)
  - **source date** (when the interview took place, when the document was issued); partial dates allowed ("1987", "2019-03"); separate from the automatic creation date
  - author / creator
  - type-specific fields:
    - Interview: **interviewee alias (alias only, never real names)**, interviewer, place, language, length
    - Document / archival: issuing body, archive, catalogue reference
    - Web page (built 2026-12-18): author or organization (one box), **date published**, **site name**, **link**, **date accessed** (today when the type is chosen). A line above says how to keep the page: *Print → Save as PDF* in the browser.
    - Social media post (built 2026-12-18): author (person or account; surname and given name), **post date**, **time posted** (MLA and Chicago give it; decided by the user 2026-12-18), **handle** (@…), **text of the post** (a large box: the post copied exactly, spelling, hashtags, links and emojis as they are; searchable in the library), **platform** (suggestions: Facebook, Instagram, TikTok, X, YouTube, WhatsApp…; any can be typed), **what it is** (suggestions follow APA's bracketed labels: Photo, Video, Status update, Post, Comment, Story, Reel, Thread, Message), **link**, **date accessed**.
    - **A post's title** (decided by the user 2026-12-18, following APA, MLA and Chicago, which all use the post's own words as its title): filled in from the **first 20 words** of its text (APA; "…" when cut), and kept in step while the title is empty or still the one made from the text; a title written by hand is kept. A line under the title says so.
    - A link that is already on another reference or source says *This page is already in your library* with **Open it** (saving anyway is allowed), with the one link check (§11).

---

## 5. Import and automatic details (decided 2026-11-26)

### Automatic details on every upload (runs in the browser)
1. Look for a **DOI** in the first pages → fetch the full details from **CrossRef**.
2. Look for an **ISBN** → fetch from OpenLibrary / Google Books.
3. No identifier: **guess the title** (largest text on page 1) → search CrossRef → candidates with a confidence level.
4. Fall back on the PDF's internal metadata and the file name.

The result is always shown for checking before saving. Only bibliographic clues (DOI, ISBN, title) are sent to these services, and only for Bibliography; **Sources are never sent anywhere**. Scanned PDFs need OCR (later).

### Library import (Paperpile first)
1. Give Qipu a **BibTeX/RIS export** (clean metadata).
2. Give Qipu the **PDFs**: pick them in Google Drive, or drag a folder from the computer.
3. Qipu **matches references to files**, most reliable clue first: file path in the BibTeX entry (if present), DOI inside the PDF, file name ("Author Year - Title"), title on page 1.
4. **Review screen before saving:** ✓ matched · ? unsure (choose among suggestions) · files without a reference (become items with automatic details) · references without a file (become references without PDF) · **duplicates** flagged (same DOI or identical file). **Clicking a reference's title** (matched, unsure or without PDF; decided 2026-12-18) opens it in the one details screen, filled in from the export, to check or correct it; **Use these details** keeps the changes for the import (the row says *edited*). References not opened are imported as they come.
5. Paperpile labels/folders become **tags or projects**, if the export carries them. A folder path "A/B/C" becomes subfolders when "A" or "A/B" is itself a folder in the export (Paperpile can leave out an in-between folder that holds no references); otherwise the "/" is part of the folder's name.
- **Re-importing after Clear all data** (decided 2026-12-09): references found in the trash are restored (ticked by default) and get the export's tags and folders again, added to what they have.
- **Find the export's PDFs in Drive** (decided 2026-12-09): when the export names each PDF's Drive file (Paperpile JSON), the PDFs step offers **Find the N PDFs from your export in Drive** first. Qipu cannot search the Drive itself (it only sees files you pick), so it opens Google's picker showing **only those PDFs**, as a list, 100 per window (a longer list may not fit in one); you click the first, Shift-click the last and press Select, and the next window opens. Every file is paired with its reference by its Drive id. It shows "N of M chosen"; files not selected or no longer in Drive are counted as missing, and the button then finds the rest. The files are copied into the Qipu folder; the originals are not touched.
- **A reference with several PDFs** (Paperpile allows it): the first is its PDF; the others are listed under **Other PDFs of a reference**, left out unless ticked (then each comes in as a new item).
- **Paperpile notes and stars** (decided 2026-12-09): a reference's Paperpile note becomes its **comment** (see *Comment* in §6, as plain text with lists kept); a starred reference gets the tag **starred**, colored mustard yellow unless the tag already has a color. Importing the same export again **fills in** the comment and tags of references already in Qipu (it never overwrites a comment with nothing).
- **Two phases, faster** (decided 2026-12-09): first all references are saved and their PDFs copied into the Qipu folder, 4 at a time (copy and label in one request to Drive); the dialog then says it is done. Reading the PDFs' text (for search and automatic details) continues in the background, 3 at a time, with one progress row in the uploads panel; closing the dialog doesn't stop it, closing the tab does (unread PDFs can be read later with **Process N PDFs** in the batch bar).

- **To decide when building:** copy the PDFs into `Drive/Qipu/` (recommended: Qipu's folder is self-contained) or link them where they are.
- **To check when building:** what Paperpile's BibTeX export contains (file paths, labels). Use a small real export.
- Highlights made inside Paperpile are not in the Drive PDFs. Annotations that **are** in the PDFs (made in Acrobat, Preview, Zotero…) come in with them: see *Annotations already in the PDF* in §6. The review step has **Bring in the annotations the PDFs already have** (on by default) with the color choice.

---

## 6. Reader

### Right panel
Tabs: **Info · Annotations · Search**.
- **Info:** metadata (since 2026-12-18 also the **link**, clickable, and the **date accessed**; a web page's *Site*, a post's *Handle*, *Platform* and *What it is*), tags, projects, links/backlinks, and **Notes on this text**: every note that mentions the item with `[[…]]` (newest first), with **+ New note** (decided 2026-12-06).
- **Info buttons** (decided 2026-12-15, every kind of item): Open, Edit details, Download (Export for notes), Open in Drive (Edit details and Download / Export are icon-only, named on hover, since 2026-12-17), and a bin button that moves the item to the trash after asking twice (it replaced the *Move to trash* link at the bottom).
- **Comment** (decided 2026-12-09): every source and bibliography item has one general comment, a section of Info (also in the Library's details panel and on the page of a reference without a PDF). Plain text, saved when you click away, searchable from the library search. It is stored as the reference's CSL `annote` field, so it travels in CSL-JSON and BibTeX (`annote`), appears in pasted texts' `.md` copy, and **Download annotated PDF** writes it as a sticky note (Text annotation) at the top left of page 1, which any PDF reader shows. The PDF in Drive is never changed.
- **Annotations:** every highlight / shape / drawing / comment, filterable by color (and color name). Clicking one scrolls the page to it, and the reverse. Tick several, then three **icon buttons**, named on hover (decided 2026-12-19; before, words: *Note*, *Canvas*, *Tag*, *Delete (N)*): the **pencil, *Create***, opens a small menu, **Note** (one note from all of them) or **Canvas** (§7 B), each with a line saying what it makes; the **tag, *Add tag*** (decided 2026-12-15: the same search-or-create box as the library's selection bar; the tag is added to each ticked one that lacks it, and they stay ticked so another tag can follow); the **bin, *Delete*** (asks once, §10). They sit in a bar **below the search box and the color filters**, always there and greyed out until something is ticked. A checkbox at the start of the bar, with no text, ticks every annotation shown (after the search and color filter) or, when some are ticked, unticks them all; it shows a dash when only some are ticked. The panel's tabs (Info · Annotations · Search) always stay at the top while the panel scrolls, and in Annotations the search, color filters and bar stay with them (decided 2026-12-16). **⋯ on hover** (decided 2026-12-15, replacing the ×) opens the same card as clicking the annotation in the text, next to it in the list: color, tags, Make note, copy with citation, continue, delete; ⋯ again closes it.
- **Search:** search within this text; clicking a hit jumps to it and selects it, so 1–5 highlights it.

### Annotation (Paperpile-style, one highlighting mode)
- **5 colors**, mapped to keys **1–5**. Each color is customizable and has an **optional name** (e.g. 1 = "Key argument", 3 = "Disagree"), which works as light thematic coding. Default colors (decided 2026-12-09): **yellow, red, blue, green, purple**, in that order. Migration 009 gives them to everyone who never changed theirs, and moves their annotations so they keep their look (green → 4, pink → purple 5, blue → 3, orange → red 2).
- **Highlight:** select text, then press 1–5, or click a color dot next to the selection. **The dots are the main path on touch screens** (tablet later).
- With nothing selected, 1–5 sets the active color for shapes and pen.
- **Toolbar:** Select · Text · Comment · Square · Circle · Star · Pen · Eraser · 5 colors · edit colors.
- **Comments are annotations** (decided 2026-12-06): click the page with **Text** (words shown on the page) or **Comment** (an icon; the words are read in the Annotations panel). Same thing underneath, switchable in the popover. Movable by dragging, recolor, tags, delete. An empty comment disappears when closed. Esc returns to Select. Pen must work with a stylus later (pointer events).
- **Shapes and pen work on PDFs only**, not on pasted text.
- **Clicking an annotation:** change color · tags · **Make note** · copy (with citation) · delete. The delete is a bin in the card's top right corner, next to × (decided 2026-12-15), so the card stays small.
- Cmd+Z undoes. Deleting a highlight asks once (see *Deleting asks twice*) and then shows an Undo message.
- **Every highlight is a quote:** text, automatic locator (page, or paragraph for pasted text; editable) and tags.
- **Annotations have only their own tags** (decided 2026-12-10; they no longer inherit their item's tags, see §7).
- **Make note from annotation** (decided 2026-12-06): from the popover or by ticking several in Annotations (the pencil, *Create* → **Note**). The note opens in the note editor; nothing is edited inside the reader. (No matrix from the reader, decided 2026-12-14; a canvas from ticked annotations since 2026-12-19, §7 B.)
  - Title `Mauss 1925 p 17` (no punctuation); if taken, `Mauss 1925 p 17 (1)` (same rule as every note, decided 2026-12-08).
  - Body starts with the item's citation `@mauss1925` (reads "Mauss (1925)"), then, in reading order: highlight → its text as a quote; shape → the PDF text inside the shape as a quote (or just the citation if none); pen → the citation only; comment → its words as a paragraph.
  - Each part ends with its citation in Pandoc's form, `> quote [@mauss1925, p. 17]` (2026-12-15; before, a Qipu-only link `[Mauss 1925, p. 17](qipu:annotation/<id>)`, still read in older notes). The note keeps the annotations it was made from, so the citation's card opens that passage (§8, Citations in notes).
- **New note from item** (Info tab): a note starting with the item's citation `@mauss1925`, opened in the note editor. (An item without a citekey gets `[[Item title]]`.)
- Changing a palette color recolors all annotations that use it (they store the color slot, not the hex value).

### Citation style (decided 2026-12-02; built 2026-12-14)
- One **citation style** chosen in **Settings → Citations**, with an example citation in that style under the menu. Built in: **APA 7** (default), APA 6, Chicago (author-date), Chicago (notes), MLA 9, Harvard (Cite Them Right), AAA. **Other style (.csl file)…** uploads any independent CSL style (e.g. from the Zotero style repository); it then appears as "My style: <title>" and stays available after choosing another. A dependent style (one that only points to its "parent") is refused with a message asking for the parent.
- Formatted with citeproc-js and the CSL style files, in the **app language** (Spanish, English or Brazilian Portuguese terms: "p.", "y"/"and"/"e", "párr."/"par."; CSL locales `es-ES`, `en-US`, `pt-BR`). Styles and locales ship with the app (`public/csl/`); the uploaded style is stored in the profile.
- Used in **Copy with citation** (the reader; plain text, plus HTML with italics for Word and Docs) and in how **Make note**'s citations read (`> quote [@mauss1925, p. 81]`). Also **Copy references** in the library's selection bar (§ Library), and citations in notes (§8).
- A citation is the style's in-text citation without its outer parentheses; note styles (Chicago notes) give their short note ("Mauss, «Essai sur le don», 81"). Locators "p. 81", "pp. 8–9", "¶4" are passed to the style as page / paragraph; any other locator is added as written.
- Note titles, matrix rows and lists inside Qipu keep the simple author–year label ("Mauss 1925, p. 81"), which is also used while the style loads.
- Credits for citeproc-js (CPAL 1.0) and the CSL styles (CC BY-SA 3.0) under the menu and on the privacy page.
- Page to cite: the first page set by the user for that PDF, else the PDF's own page labels, else the pages in the details ("17-32" → PDF page 1 = p. 17; one extra page = cover sheet), else the PDF page.

### Download
- **"Download annotated PDF"** writes standard, **editable** PDF annotations (Highlight, Square, Circle, Polygon for star, Ink for pen, FreeText for text comments, Text (sticky note) for icon comments) with the exact colors. Each color name goes in the annotation subject. Notes become comments attached to their highlight. Annotations brought in from the PDF **replace their originals** in the download (with their pop-ups and replies), so nothing appears twice; one deleted in Qipu stays in the file as it was.

### Annotations already in the PDF (decided 2026-12-09)
Highlights, notes and drawings made in other apps become Qipu annotations. The PDF is never changed.
- **When: only while a PDF is being added** (decided 2026-12-19): an upload, a library import with PDFs, or **Attach PDF**. After an upload or an attach, its row in the uploads panel says "N annotations in the PDF · **Choose colors and import**". The import dialog asks before importing (review step). **Process** reads a PDF's text again but no longer offers its annotations, and PDFs already in the library have no other way to bring them in (the *Import annotations* buttons were removed 2026-12-17; no new way is planned).
- **What becomes what:** Highlight, Underline, StrikeOut, Squiggly → highlight (its exact areas; the words under it, found in the page text; page and printed page label). A note on a highlight (and replies to it) → a **comment icon** just right of the highlight. FreeText → comment shown as text. Text (sticky note) → comment icon. Square, Circle, Ink → rectangle, circle, pen. Stamps, lines, polygons… are left out and counted ("N others are not brought in"); links, form fields and pop-ups are not counted.
- **Colors, chosen on each upload or import:** *Adjust to Qipu's colors* (each takes the Qipu color chosen) or *Keep their original colors* (each is drawn in its exact color but counts as the Qipu color chosen, for filters, names and matrices; picking another color in Qipu drops the original one). Every color family of the PDFs (yellow, orange, red, pink, green, blue, purple, other) goes to one of the five Qipu colors: a row of the five swatches per family, starting on the nearest; "other" (grey, brown…) can be *The closest*. After an upload only the families found are listed, with counts and their real colors.
- **No duplicates:** each annotation remembers which PDF annotation it came from (`pdf_ref`); importing again only adds new ones (also when one was deleted in Qipu). Annotations Qipu wrote itself (an annotated download, named `qipu-<id>`) are skipped while that Qipu annotation exists.
- The original file in Drive is **never modified**.
- **Download button** (decided 2026-12-09) in the library's selection bar (inside **Export**, since 2026-12-17) and in the Info panel (library and reader): each item's own file. A PDF as it is in Drive, or, choosing **With annotations**, a copy with its annotations and comment written in (as above); a note or a pasted text as its Markdown file, the same as its copy in Drive. The choice is offered only when a PDF among them has annotations or a comment. One item downloads as its file; several as one `.zip` (`Qipu_YYYY-MM-DD.zip`, files stored as they are, names kept with accents). References without a file are left out, and the message says how many.

### Other
- **Text reader** (decided 2026-12-08): pasted-text sources and Google Docs open **read-only, as a printed page** on the sand-colored desk, like a PDF, so they are never mistaken for notes; the page stays white in the dark theme too (decided 2026-12-16). The page header shows the type, title, authors and date; the text is the Markdown shown formatted (headings, quotes, lists, tables, links; line breaks kept). Toolbar: word count, text size (remembered on this device), and for Docs: which version it shows, **Open in Docs**, **Update from Docs**. The right panel is Info. Since 2026-12-17 new pasted texts become PDFs and open in the PDF reader; the text reader stays for texts pasted before then (left as they are, not converted; decided 2026-12-17) and for older Google Docs sources. (Their `.md` copy in Drive is described under *Files and your data*.)
- A Bibliography reference without a PDF opens its details, with an **Attach PDF** area (built 2026-12-18) to give it its PDF later:
  - **Where:** on the reference's own page (a drop area: *Drop the PDF here, or click to choose it*, and **Choose from Google Drive**, the same picker as + Add, one file); **Attach PDF…** in the library row ⋯ menu and in the Info panel (a box, *This reference has no PDF yet*) of a reference without a file, which open the same area in a dialog; and **dropping a PDF on the reference's row** in the library list (decided 2026-12-18 by the user: the row lights up and a message says *Drop to attach the PDF to "…"*; dropped anywhere else it is added as a new item, as before). Shown for references and sources with no file and no pasted text, not in the Trash.
  - **The same path as an upload**, for this item instead of a new one: the PDF is stored in the Qipu folder (from Drive: copied inside Drive, nothing downloaded; a Google Doc: converted by Drive), **named from the reference's details** (`Surname_Year.pdf`, like Save details), labelled as its PDF, **read** (page texts for search, scanned or not, the `.txt` copy), and its **own annotations** are offered with the colour choice (*N annotations in the PDF · Choose colors and import* in the uploads panel). The first time, the Qipu folder window comes first.
  - **The reference stays itself:** id, details (never overwritten; only empty keywords are filled from the PDF's, as on upload), citekey, tags, projects, comment, notes and citations. Once attached the page becomes the normal reader.
  - **Checked before attaching** (the PDF is read first, in the browser): if the PDF's DOI or ISBN (first pages) is not the reference's (an ISBN-10 and its ISBN-13 count as the same), *This PDF seems to be another work* with both identifiers; if the same PDF is already another item (Drive's MD5 fingerprint, as uploads; a Google Doc by the Doc it came from), *This PDF is already in your library: "…"* (or in the Trash) with **Open that item**. Either way: **Attach anyway** or **Cancel**. Nothing is stored until then.
  - **Replace PDF** for a reference that already has one: **not now** (decided 2026-12-18 by the user; highlights placed on the old pages would not fit a different file). **Idea.**
  - Code: `src/data/attach.ts` (`canAttachPdf`, `attachedPdfName`, `pdfMismatch`, `attachStoredPdf`, built from data-layer methods, so it works with every backend; tested), `src/components/upload/AttachPdf.tsx`, `attachPdf` / `chooseAttach` in `UploadProvider`.
- Scanned PDFs without a text layer are marked "no text layer": shapes and pen work, highlighting and search don't.

### Build order
All built: 1. highlights + keys + notes · 2. shapes + pen · 3. annotated PDF export · 4. import annotations from already-annotated PDFs (2026-12-09).

---

## 7. Analysis: annotations, matrices and canvases (decided 2026-12-10, replaces 2026-11-26)

For academic writing: everything about a theme in one place. Matrices and canvases are **notes** (types of the Note kind, next to text notes), so they live, filter and sync like notes.

**No tag inheritance** (decided 2026-12-10, replaces 2026-11-26): an annotation has only the tags given to it. Which sources to look in is asked separately, by the sources' own tags (below). The database view `annotation_tags_effective` stays but is no longer used.

### A. Search: one search for items, annotations and text (decided 2026-12-13, replaces Annotations mode; the choice of what to search in added 2026-12-18)
- There is one library search. Its choice **Details · Text · Annotations · All** (§4) says where the words are looked for; the results look the same whatever is chosen. **Enter** searches, in what is chosen, annotations, notes, pasted texts and PDF text. Each matching item lists its **passages** underneath: **annotations first** (color bar, page, their own tags), then **plain text** (grey bar, `p. 12 …las ⟦deudas⟧ del…`, or "text" for notes and pasted texts). The first three show; **+ N more** shows the rest (and **Show less**). An item also appears when only its title, authors, citekey, keywords or comment match.
- Clicking a passage opens it: an annotation in the reader at that annotation; a PDF passage in the reader at that page with the word found and selected (`?q=word&p=12`); a pasted text with the word marked (`?q=word`).
- A text passage already inside a shown annotation on the same page is not repeated.
- **Search words** (same rules everywhere, including a matrix's search columns): **whole words**, accents and capitals ignored.
  - `deuda fiar`: both words · `deuda fiar; deber`: a **semicolon** separates alternatives · `"todos deben"`: the exact phrase · `deud*`: words that start with *deud* · `-banco` (or `-"una frase"`): leave out passages with it.
  - The browser matches annotations, notes and pasted texts; the database matches PDF pages (`search_pages`, migration 011) with the same query, built by the app (`toTsQuery`) so typed text can't break it.
- **PDF text in large libraries** (decided 2026-12-13, migrations 012–013): the search runs in two steps. First the database lists every PDF with the words and its first three matching pages (fast: ownership is checked once per PDF, not per page); the list shows at once, with **Loading passages from N pages…** under each PDF. Then the passages come in small batches (60 pages per request, three requests at a time), so no request comes near the database's time limit; a batch that fails leaves its pages as other pages. The remaining matches show as **Also on N other pages of the PDF**, which opens the reader's own search. With source filters on, only the items that pass them are searched, and changing those filters searches again. If a search fails, the reason shows under the message.
- **Annotations without words** (what Annotations mode did): choose Annotations and, if wanted, tags (several, any or all at once), and the list shows every annotation that passes, under its item.
- **A matrix from the search:** the selection bar's pencil → **Matrix** (§1, *Make*; until 2026-12-18 these were the buttons *Create matrix from this search* and *Add as a matrix column* in the badges row). With none ticked, the filters become the rows (their tags too when searching Details or Text). The words become the first column, with the tags when searching Annotations or All (those tags are the annotations'); without words, several tags (any of them) become a column each; with nothing at all, the four tags most used in these sources. The cells show text too when the search looked in the text (Text or All); otherwise annotations only.
- Ticking annotations to make a note from them (old Annotations mode) is gone from the library for now; notes from annotations are made in the reader.

### B. Create from annotations
From the reader's popover or the reader's Annotations panel:
- **Make note** (§6, *Make note from annotation*).
- **Canvas** (built 2026-12-19): in the reader's Annotations tab, tick annotations, click the pencil (*Create*) and choose **Canvas** (ES *Pizarra*, PT *Quadro*). A new canvas is made and opened: the text's **item card** at the top left, and below it one **highlight card** per ticked annotation (highlights, comments, shapes and pen alike), in reading order, four per row (`canvasFromHighlights` in `src/lib/fromList.ts`). Named like a note made from them ("Mauss 1925 p 17-30", then "(1)"…). The annotations are not attached to it as a note's are ("made from"); the text lists the canvas in its Info, under *On canvases*.
- **No matrix from the reader** (dropped 2026-12-14): everything in the reader comes from one PDF, so it would be a one-row matrix. Matrices start from a library search, as a column added to a matrix, or empty from **+ Add → Creations → Matrix** (C below).

### C. Matrices (a type of note; dynamic)
Reworked 2026-12-13 (step B): every column is a search. Reworked 2026-12-18: no Filters tab (the rows are edited from the first column's heading), each column can show its cells its own way, columns have no colors or types, and the title stays in place when the table scrolls sideways.
- **A title**, like every note (same uniqueness rule).
- **Rows:** one per source or bibliography item that passes the matrix's **filters**, the same as the library's (kinds and their types, project, with the tags (any or all), without the tags, years, has PDF / annotations), plus sources **added** or **taken out** by hand. The rows stay live: a new source that passes the filters appears by itself. **Edit rows**, in the first column's heading (next to "Source"), opens these filters, the sources added by hand (**+ source**) and the ones taken out (**Put back**); it shows also when there are no rows yet. Rows with nothing in them still show (absence is data), saying **No matches in this item**; **Hide empty rows** removes them. Rows can be sorted.
- **Columns:** each is a **search**: words (rules in A), the tags of the annotations it takes (several: any or all of them), without the tags, and **Cells show**: **As the matrix** (the default), **Annotations only** or **Annotations + text**, with an optional name shown as its heading (else its words, else its tags). A "tag column" is just a search with that tag. Clicking a heading opens its search to change it, move it (← →) or remove it; **+ column** at the right of the headings adds one (showing how many annotations it finds), or one of the tags used in these sources' annotations, with counts. Also from the library (the pencil → **Matrix** → add the search as a column of a matrix).
- **Cells show** (one switch for the whole matrix, at the start of the toolbar; a column can choose its own way, above): **Annotations only** or **Annotations + text**. With text, a column with words also finds them in the text of the sources (PDF pages from the database, pasted texts and Google Docs here), after their annotations, leaving out text already inside a shown annotation; a column with tags keeps to annotations. The first three passages show, then **+ N more**. Each opens the reader at that place (an annotation by its id, text at its page with the word selected). An annotation can be in several cells.
- **Cell comments:** hidden by default; **+ comment** shows on hover; a **Show comments** switch for the whole matrix. A comment whose row or column disappears goes to **Comments without a cell** (never lost).
- **Right panel:** **Info** only (the Filters tab was removed 2026-12-18: its parts moved to Edit rows and the toolbar).
- **Pinned header** (2026-12-18): the title, properties and the count stay in place when the table scrolls sideways; the first column (the sources) and the headings stay too.
- **Dynamic:** tag a new annotation and it appears. (**Freeze**, a static editable snapshot, was dropped 2026-12-19.)
- **Files:** shown in Qipu as a table; saved as one **`.md`** in `Drive/Qipu/Notes/` (file over app): YAML properties with `qipu-id`, `qipu-type: matrix`, the row settings, `cells` (annotations / annotations and text), `columns` (their keys, `#search-…`) and `searches:` (each with its name, words, tags, tags needed when several, without-tags, and `cells` when the column shows its cells its own way); the rows' `tags` (with `tags-needed` when several; was one `tag`), and `updated`; then a Markdown table (source as "Mayer 2002" above its `[[link]]`; annotations as "text" (p. N); text passages as …words with the **found words** in bold… (p. N); several separated by `<br>`; comments in italics; a `#word` or `[[…]]` inside a passage is escaped, so it never becomes a tag or link of the matrix). Rows added or taken out by hand are written as their Qipu ids. Written by Qipu, made fresh from the library each time (edits made to the file in Drive don't come back, as for notes); text passages of PDFs come from what the matrix fetched while open, so until a matrix with text is opened in a session, its copy keeps the table last saved. **Download** offers the same **.md** or a **CSV** (UTF-8, one cell per source and column, several passages on separate lines inside the cell, comments in [brackets]).
- **Matrices made before 2026-12-13** are converted when opened: tag columns become searches with that tag; commas in words become `;`; the old cell filters go into every column (their colors when the column had none, types added, words combined with the column's); only the first source tag is kept.
- **Built:** a matrix is a note of type `matrix` (migration 010 allows `matrix` and `canvas` as note types); its settings live in the note's metadata (`version: 2`) and its text is the table, kept current while it is open. Taking a row out with its × adds it to *Taken out* (or just unadds it when it was only added by hand). A hidden comment shows as a small speech bubble in its cell.

```yaml
rows:
  kinds: ["source"]
  hidden-types: ["source:document"]
  project: "Tesis"
  tag: "feria"
  without-tags: []
  added: []
  excluded: []
cells: annotations and text
columns: ["#search-1a2b3c4d"]
searches:
  "#search-1a2b3c4d":
    name: "Deuda"
    text: "deuda; fiar"
    tags: []
    without-tags: []
    colors: []
    hidden-types: []
```

### D. Canvases (a type of note)
- A board of **cards** joined by **arrows** (optional label and color): text card (Markdown) · item card (bibliography, source or note) · annotation card (text + citation, link back) · matrix card · **group** (a labelled frame). A web address is a link inside a text card (no link cards, 2026-12-18).
- Double-click empty space to choose a new card (free text, a text card, or something from the library); drag items and annotations in from a side search (the Library search). Items placed on a canvas show it in their Info ("On canvas …").
- **Files:** saved as **`.canvas`** ([JSON Canvas](https://jsoncanvas.org), the open format Obsidian uses) in `Drive/Qipu/Notes/`; item and matrix cards point to their files in the Qipu folder, so Obsidian opens them too. Qipu keeps the working copy in its database, as for notes.
- Not in the first version: freehand drawing, images.
- **No link cards (decided 2026-12-18; built 2026-12-18, step 1 of *New kinds of sources*, §11).** A web address on a canvas is text in a text card, a clickable link (like a link in a Google Doc). The **Link** button is gone.
  - **Pasting an address** on the board (when nothing is being written) makes a one-line 280×56 text card holding it as a Markdown link, `<https://…>`, which Obsidian and Pandoc also show as a link. Clicking the link opens it in a new tab with no way back to Qipu (`noopener`); double-click writes in the card, as for any text card.
  - **Already in the library:** if the pasted address is the same page as a reference's or source's link (the one link check, §11), a message says *This page is already in your library: "…"* with **Use its card**, which puts the item's card in the text card's place (its arrows follow). Otherwise the text card stays.
  - **A file dropped on the board** goes through the library first (the usual upload: Bibliography or Source, then the details form); once its details are saved, its **item card** appears where it was dropped (several files a little apart). Cancelled, nothing appears.
  - **A link card read from a `.canvas` file** (Obsidian) is shown as a text card with its link and kept as it is in the file; writing in it makes it a text card (its place, size, color and arrows stay). None were saved in Qipu, so nothing needed converting.
  - **Built 2026-12-18:** a web page or post saved in the library is its item card; an image item's card shows the picture (steps 2 and 3).
- **Step 1, built 2026-12-17 (decided 2026-12-17: small steps; React Flow for the board; card text searchable):**
  - **+ Add → Creations → Canvas** (*Note* until 2026-12-19) makes a note of type `canvas` named "Pizarra" / "Canvas" / "Quadro" (names decided 2026-12-17) (then "(1)"…) and opens it: toolbar (**+ Card**, zoom out, zoom in, show everything, save status), the title and Properties, then the board; the right panel is the item's Info (with *Download*).
  - **Text cards:** double-click empty board (or **+ Card**, which puts one in the middle of the view) makes a 260×140 card and starts writing in it (Markdown, shown formatted when not writing). Double-click a card, its pencil, or **Enter** on a chosen card writes again; **Escape** or clicking away finishes. A card left empty with no arrows is removed. Chosen cards show resize handles and a small toolbar (pencil, ×).
  - **Arrows:** each card has a dot on each side (shown on hover). Drag from one to another card's dot, or let go on a card (it joins at its nearest side). Let go on empty board: a new card is made there, joined by its facing side, ready to write. Arrowhead at the end (JSON Canvas `toEnd` default). Double-click an arrow, or its pencil when chosen, for its **label**.
  - **Delete / Backspace** (or ×) removes what is chosen, with the arrows of removed cards; the toast offers **Undo**.
  - **Navigation:** scroll or drag the empty board to move; pinch or ⌘/Ctrl + scroll zooms (10–200 %); Shift + drag chooses several. Opens fitted to its cards (never above 100 %).
  - **Stored:** the board in the note's metadata as JSON Canvas (`metadata.canvas`: `nodes`, `edges`); the note's text is the cards' text in reading order (top to bottom, left to right), so search, `[[links]]` and citations on cards work as in text notes. Saved 700 ms after a change, with the same conflict warning as notes.
  - **File:** `<title>.canvas` (JSON, tab-indented as Obsidian writes it) in `Notes/`, through the usual sync; Download gives the same. Cards and arrows of other kinds (file, link, group, from Obsidian or a later step) and fields Qipu does not use (colors) are kept unchanged and shown as dashed frames (since step 3 only file cards that are not in the library, such as an image from Obsidian).
- **Step 2, built 2026-12-17 (decided 2026-12-17: the search is a right-panel tab; highlight cards follow the highlight; double-click opens):**
  - **Right panel:** tabs **Add** and **Info** (the Add tab was removed later the same day: its list moved into the new-card dialog, below); a new canvas opened with the panel showing Add. Add listed the library (references, sources and notes, newest change first, 40 at most) with a search box: words match the items' details (title, authors, citekey, keywords, comment) and the highlights' text, with the library search's rules (§7A), as you type. An item whose highlights match shows them under it; otherwise **›** shows all its highlights (in reading order). Each row can be **dragged onto the board** (dropped where it is let go) or put in the middle of the view with its **+**; a check next to + marks what is on the board already (+ adds it again).
  - **Item card** (reference, source, note, matrix, another canvas): its type icon, title and "Author Year" (simplified later the same day, see below). Saved as a JSON Canvas **file** card with `file` = the item's file from the Qipu folder (`Referencias/@citekey.md` for a reference or source, which is written because the canvas cites it; a note's own `.md` or `.canvas` in the notes folder; without a citekey, its PDF or text file by name; folder names as made in the person's language) and `qipu-id` = the item's id. An item no longer in the library shows "No longer in your library (file)" in a dashed frame.
  - **Highlight card:** a bar in the highlight's color, the quote (in italics, in quotes) or the comment's words, and "Author Year, p. N" with the item's icon. It **follows the highlight**: Qipu shows it as it is now, and on each save writes it into the card: a JSON Canvas **text** card with `> quote` and the Pandoc citation (`[@key, p. 12]`, as a note made from it has), the highlight's color as the card's `color`, and `qipu-annotation` = its id. A deleted highlight's card keeps its last text and says "Highlight deleted".
  - **Double-click** an item card to open the item (reader, note editor…), a highlight card to open its text at the highlight; the browser's Back button returns. Item and highlight cards are not written in; they move, resize, take arrows and are deleted (with Undo) like text cards.
  - **The canvas's text** (what search, links and citations read) has, in reading order, each text card's text, each highlight card's text (with its citation) and each item card's reference: `@citekey`, or `[[Title]]` for a note or an item without a citekey. So the items count as cited or linked, and their Info lists the canvas under **On canvases** (apart from *Notes on this text* / *Notes that mention it*); the reference file `@citekey.md` lists it with the notes that cite it.
  - **Files:** the `.canvas` copy (and Download) brings item cards' file paths and highlight cards' text and color up to date each time it is written.
- **Step 3, built 2026-12-17 (groups, colors, web links, notes and matrices shown on their cards; link cards removed 2026-12-18, see above):**
  - **Toolbar:** **+ Card**, **Group**, **Link** (removed 2026-12-18), then zoom out, zoom in, show everything. **Shift**-click (as in Obsidian), ⌘-click or Ctrl-click adds a card to the chosen ones; Shift + drag still chooses with a box.
  - **Groups:** **Group** puts the chosen cards in a group (a frame around them, with 32 px around and room for the label above); with none chosen, an empty 480×320 group in the middle of the view. Its **label** is written at once (Enter or Escape finishes; rename with its pencil, double-clicking the label, or Enter when it is chosen). A group lies behind every card; **dragging it moves the cards wholly inside it** (where it was when the drag began), as in Obsidian. Double-click a group's empty space for the new-card dialog (below), with the card going there. Deleting a group leaves its cards. A chosen group's toolbar (rename, color, ×) sits **inside its frame, top right**, next to its label: above it, it would often be off the board. Saved as a JSON Canvas **group** card (`label`, `color`).
  - **Colors:** the toolbar of a chosen text, item, group or link card, and of a chosen arrow, has a **palette**: six colors (red, orange, yellow, green, teal, purple: JSON Canvas presets `"1"`–`"6"`, shown in Qipu's own shades, `CANVAS_COLORS` in tokens) and **No color**. A colored card has its color as border and a light tint; a colored arrow is drawn in it, arrowhead too. A hex color written by another app is shown as it is. Highlight cards keep the highlight's color, so they have no palette.
  - **Arrowheads:** a chosen arrow's toolbar also has a button that goes **one way → both ways → none** (JSON Canvas `fromEnd` / `toEnd`).
  - **Web links (replaced 2026-12-18 by links in text cards, above):** **Link** added a 280×72 card and asks for the address (`https://` is added when missing; only http and https are kept). Pasting on the board (when nothing is being written) makes a **link card** from a web address, or a **text card** from any other text, in the middle of the view. A link card shows the site and the address; double-click (or its open button) opens it in a new tab, with no way back to Qipu (`noopener`). A link card left without an address goes away. Saved as a JSON Canvas **link** card (`url`).
  - **The canvas's text** also has each group's label and each link's address.
  - Opening an empty canvas no longer jumps to its first card.
- **Simpler cards, built 2026-12-17 (decided 2026-12-17; replaces step 3's note and matrix previews):**
  - **Item cards** (reference, source, note, matrix, another canvas) show only the type icon and **type** ("Libro"), the **title**, and the **author and year** ("Mayer 2002"; a note, its year if it has one), never the item's content (author added 2026-12-17). They are tinted in their **kind's color** (a 7 % tint and a soft border) and have a **fixed width** (260) and a height that follows the title; they are **not resized and take no color** (their toolbar has only ×). Cards saved larger (from step 3) are drawn at the fixed size.
  - **Highlight cards** show the **whole quote** (or comment), with a fixed width (300) and a height that follows it. A quote longer than 8 lines shows its start, then **Show all**; open, **Show less**. Whether it is open is kept in the file (`qipu-expanded: true`). Not resized; no color (the highlight's).
  - The saved `width` and `height` of item and highlight cards are their size as drawn, so other apps show them the same.
  - **Double-click empty board** (or a group's empty space) opens **New card**, with three choices: **Free text** (words on the board without a card around them: no border or background, 15 px, its color colors the words; resized like a text card; saved as a JSON Canvas text card with `qipu-free: true`, which other apps show as a text card), **Text card** (as before), and **From your library**, which shows the Add tab's list and search; clicking a reference, source, note or highlight puts its card where the double-click was. Escape, ✕ or clicking outside closes it; **Back** returns to the choices. **+ Card** in the toolbar still adds a text card at once.
- **Right panel, built 2026-12-17 (decided 2026-12-17: the new-card dialog replaces the Add tab):** tabs **Info · Search**, as in a text note; Info is shown on opening. **Search** finds words on the board's cards (text and free text, group labels, link addresses, item cards' title, author and year, highlight cards' quote as it is now), every match with the words around it, in reading order; at least two letters; accents and capitals ignored. Clicking a result, or Enter / Shift+Enter (next / previous), **chooses its card and brings it into view** (zoomed in up to 100 %). Dragging from the library onto the board is gone with the Add tab.

### E. Build order
1. Tag inheritance off + Annotations mode in the Library search. **Replaced 2026-12-13** by the single search (A).
2. Matrices (from a search, from annotations, empty), cell comments, `.md` copy, CSV download; **+ Add → Note** (now **Creations**) asks Text · Matrix · Canvas. **Done 2026-12-10** (creating a matrix from the reader was dropped 2026-12-14, see B).
3. **Search and matrices rework (decided 2026-12-13).**
   - **Step A, search: built 2026-12-13** (A above; migration 011).
   - **Step B, matrices: built 2026-12-13** (C above): columns become searches (a tag column is a search with that tag); the right panel becomes **Filters** like the library's (Sources only, plus one matrix-wide switch **Annotations only · Annotations + text**); the Setup tab and cell filters go; cells get text passages too, annotations first, with **+ N more**; an empty row says **No matches in this item**; old matrices are converted on opening.
4. Canvases. **Step 1 built 2026-12-17** (D: text cards, arrows with labels, `.canvas` file). **Step 2 built 2026-12-17** (D: item and highlight cards from the Add tab, On canvases in Info). **Step 3 built 2026-12-17** (D: groups, colors, web links; link cards replaced by links in text cards 2026-12-18). **Simpler cards built 2026-12-17** (D: short item cards in their kind's color, whole quotes on highlight cards, the new-card dialog, free text). **A canvas from the reader's highlights built 2026-12-19** (B).
Later: highlighting older Docs sources (pasted texts became PDFs on 2026-12-17, and Docs already arrive as PDFs), the graph view (§11), charts.

---

## 8. Notes editor

- Notes are listed in the Library (the **Creations** kind, or **All**); **+ New note** creates one.
- **One read & write mode** (live preview, like current Obsidian; decided 2026-12-06): Markdown symbols hide except on the line being edited; headings, quotes, lists, links and tags look finished. A bulleted or numbered item that wraps onto more lines hangs under its own text, not the marker (2026-12-17): the line gets a hanging indent as wide as what comes before the text (nested indentation, marker, space, a task's `[ ]`), measured in the editor's font; display only, the Markdown doesn't change. Not yet for lists inside a quote.
- **Formatting bar** in the same place and shape as the reader's annotation bar: H1 · H2 · H3 · bold · italic · bullet list · numbered list · quote · #tag · [[link]] · @ cite.
- **Shortcuts** (⌘ on Mac, Ctrl elsewhere): headings ⌘⌥1/2/3 · bold ⌘B · italic ⌘I · bullet list ⌘⇧8 · numbered list ⌘⇧7 · quote ⌘⇧. · link ⌘K · tag ⌘⇧E (⌘⇧T is taken by the browser) · new note anywhere ⌘⌥N. (⌘K stays *link*; Jump to is ⌘O, see §2.)
- **Lists and quotes continue on Enter.** Enter on an **empty list item** leaves the list (on a sub-item, goes back to the outer list), also on the second item, and leaves a **blank line** after the list, so what is typed next is a new paragraph (decided 2026-12-16). Without it, Markdown reads the next line as part of the last item (`- dos\nUn párrafo.` is one item), and so do Pandoc, Obsidian and the Word / Google Docs export.
- **Tags exist only in the text** as `#tag` (nested: `#andes/ayni`), shown as colored badges; clicking one filters the Library.
- Typing `#` or `[[` (or the shortcuts) opens a **picker** to search and choose tags or **notes** (`[[ ]]` links notes only, since 2026-12-15; references and sources are cited with `@`), or create a new one. Typing `@` (or the bar's @ button) opens the citation picker (below). Clicking a link to a missing note creates it.
- **Collapsing** (like Obsidian; decided 2026-12-08): an arrow left of each heading hides its section (up to the next heading of the same or a higher level); an arrow by a list item hides its sub-items. Arrows show while the pointer is over the note; a collapsed part shows as `…` (click to open). Keys: ⌘⌥[ / ⌘⌥] (Ctrl+Shift+[ / ] elsewhere). What is collapsed is remembered per note, in that browser only.
- **Properties** under the title (like Obsidian; decided 2026-12-08): the same fields as the header of the note's Markdown file (`qipu-id`, `created`, `updated`, `projects` when any), read-only; projects are clickable. Collapsed by default; open it with its arrow (the choice is remembered in this browser).
- **Autosave**, with the save status at the right end of the formatting bar.
- **Titles** wrap onto as many lines as they need. **Two notes never share a title** (case and accents ignored, as for `[[links]]`; decided 2026-12-08): a new note whose title is taken gets `(1)`, `(2)`…; renaming to a taken title shows a warning and, on leaving the title, adds `(1)`.
- Right panel with two tabs, styled like the reader's: **Info** (decided 2026-12-15): the title; **Export**, **Open in Drive** and a bin button (move to trash) in one row; *Created* and *Modified* right below; then *Tags*, *Projects*, *Cited* (the works the note cites with their keys, then the highlights it quotes or was made from, each with its colour, words and place; clicking one opens it in the text), *Mentions* (its other links) and *Notes that mention it*. And **Search** (inside this note, ignoring case and accents; results grouped by heading, matches marked in the text, Enter / Shift+Enter to move).

### Citations in notes (decided 2026-12-15)
Mockup: `docs/design/mockup-citations.html`.
- **Two kinds of link, never mixed.** `[[Title]]` links a note to another **note** (Obsidian style). **`@`** points to a **reference or source**, in Pandoc's citation form, so the same `.md` file works in Pandoc, Quarto, Zettlr and Obsidian's citation plugins:
  - `[@mauss1925, p. 81]` → (Mauss, 1925, p. 81)
  - `[see @mauss1925; @malinowski1922, ch. 3]` → several works in one citation
  - `[-@mauss1925, p. 81]` → (1925, p. 81), without the author
  - `@mauss1925 [p. 81]` → Mauss (1925, p. 81), the author in the sentence
  - `[@mauss1925]{.full}` → the **full reference**, as in a reference list, a course programme or a syllabus: "Mauss, M. (1925). Essai sur le don. *L'Année sociologique*, 1, 30–186." (decided 2026-12-16). The `{.full}` mark is Qipu's; Pandoc and the other apps read it as an ordinary citation (short), so nothing breaks there. Text written around the key goes around the reference (`[Leer: @mauss1925, pp. 30–60]{.full}`). Numeric styles leave out the number ("[1]").
- **Built (2026-12-15):** sources have citekeys (§10, Data model); a citation counts as a link from the note to what it cites (it shows in *Mentions* and the item's notes); when an item's citekey changes (new author or year), every `@old` in the notes that cite it becomes `@new`; a restored backup's notes follow any key that changed. Citations inside code, `[[…]]`, web addresses and e-mail addresses are ignored.
- **`@` picker (built 2026-12-15):** typing `@` (after a space, `(`, `[`, `;` or `-`; not inside an e-mail address) searches, in two groups:
  - **References and sources** with a citekey, by citekey, author, year or title (every typed word must match). **Enter** inserts `[@key]`; **Shift+Enter** inserts the full reference, `[@key]{.full}`, on its own (decided 2026-12-16). The picker's footer says so.
  - **Your highlights**, by their words, or the author plus words (`@mauss hau`), once three letters are typed; the matching part is shown, with its colour and "Mauss 1925, p. 158". **Enter** inserts the quote with its citation: on an empty line a block quote `> text [@key, p. 158]` and a new paragraph; inside a sentence an inline quote `“text” [@key, p. 158]`. **Shift+Enter** inserts the citation only, `[@key, p. 158]`. Either way the note keeps the link to the highlight (as Make note does).
  - Right after another citation (`[@a] @`), the new one joins it: `[@a; @b]`. Inside brackets being typed (`[see @`), only `@key` goes in.
  - The search may have spaces; the picker closes when the words match nothing, or after a finished key (`@mauss1925 dice que…`). Escape closes it. Hovering chooses only when the mouse moves.
- **Finished look (built 2026-12-15):** in the editor a citation reads in the chosen style, "(Mauss, 1925, p. 81)", "Mauss (1925, p. 81)", "(Malinowski, 1922; Mauss, 1925)", and shows its Markdown only while the cursor is on it or next to it. All the works a note cites are given to the style together, so two by the same author and year read 1925a and 1925b. A key that matches no reference or source shows as written, in red. Note styles (Chicago notes) show their short note.
- **Citation card (built 2026-12-15):** clicking a citation opens a card. For each work: its full reference in the style, its **page** (or other place: "¶4", "cap. 2"), **Open the text here** (the highlight this note quotes at that place, else any highlight there, else the PDF at that printed page), **Details** (the item in the Library) and **Remove** (that work only; the citation goes when it has none left). For a citation of one work, **How it reads**: the three forms as they look in the style ((Mauss, 1925) · Mauss (1925) · (1925)) and **Full reference**. At the bottom, the Markdown it writes. Changes from the card keep the cursor where it was.
- **Right panel:** **Cited** lists the works the note cites (with their keys) and the highlights it quotes, above **Mentions** (its other links).
- **`[[` offers notes only, and Make note writes citations** (built 2026-12-15). Converting old notes with `[[Reference]]` or `qipu:annotation` links: dropped (2026-12-15; there were none to convert). Old `[[Reference]]` links still work.
- **Files in Drive (built 2026-12-15):** `library.json` and one `@key.md` per annotated or cited work, kept up to date with the rest of the sync (see §10, *Files and your data*). Pandoc, Zotero and Obsidian's citation plugins read `library.json`; in Obsidian, `[[@mauss1925]]` opens the work's file.
- **Export (built 2026-12-15):** **Export** in the note's Info panel (in place of Download) offers **Download as Markdown (.md)** (the same file as its copy in Drive), **Download as Word (.docx)** and **Export to Google Docs** (a new Doc in `Drive/Qipu/Exportaciones/`, `Exports/` in English, `Exportações/` in Portuguese; a message says where it is, with **Open**). Each export makes a new file; Qipu never changes a Doc it exported. The document has:
  - the note's title (Word's *Title* style), then its text with headings, bold, italics, lists, quotes, tables, links to the web and code kept, all in Word's own styles (Times New Roman 12, black), so a template or a journal's style can restyle it;
  - citations in the chosen style. In-text styles: "(Mauss, 1925, p. 81)", "Mauss (1925, p. 81)". Note styles (Chicago notes): a real **footnote** per citation, in full the first time a work is cited and short after (the style decides about *ibid.*); for `@key [p. 81]` the author stays in the sentence, in full the first time and by surname after;
  - a citation in full as the style's full reference, in the text (never a footnote, also in note styles);
  - **References** (*Referencias*) at the end: the works cited, sorted and formatted by the style, with its hanging indent. Works cited in full are in it too (decided 2026-12-16);
  - `[[links to notes]]` as the note's title (or the shown text of `[[Title|text]]`) in *italics*; `#tags` as plain words (`#Tesis_grado` → "Tesis grado");
  - a citation whose key matches nothing, written as it is (`[@nadie2000]`), so nothing is lost silently.

---

## 9. Build plan

The first plan (agreed 2026-11-26) is done: database and data layer, library, upload with automatic details, Paperpile import, reader with highlights, shapes, pen and export, notes, then search and matrices (§7). The current roadmap lives in **`docs/overview.md` §5**. Each step is still tried on staging before the next.

---

## 10. Foundations (agreed in the review of 2026-11-25)

### Icons and colors (decided 2026-12-08; icons changed 2026-12-16)
- **One icon family (Tabler), in two styles** (decided 2026-12-16, replaces Lucide): **filled** for things and places (kinds and types of item, Library, projects, trash, tags, settings, the empty-library inbox) and **outline**, at one line weight, for actions and controls (buttons, arrows, menus, the reader's and the editor's tools). Two exceptions: **highlights** are filled (the library's annotations mark, the reader's Annotations list, the import buttons), and **Google Drive** and **PDF** are outline (Drive's logo; a page with lines). All in `src/components/ui/icons.tsx`: screens import icons only from there, so changing an icon or the family is a one-file change.
- **A general icon per kind, and an icon per type** (decided 2026-12-16, replaces "one icon per kind" of 2026-12-09), everywhere an item is shown (library, top bar, details, links, menus). The general icon is used for the kind buttons (filters, Add, upload) and for types without their own icon: bibliography types that only come in through imports (newspaper article, web page, film…) and the source types the person adds.

  | Kind (color) | General | Types |
  |---|---|---|
  | **Bibliography** (blue) | page with lines | book = open book · chapter = bookmark · journal article = page with lines (same as general) · thesis = graduation cap · report = clipboard with chart · conference paper = presentation board |
  | **Sources** (green) | quote marks | interview = speech bubble · document = page with text · archival = archive box · web page = globe · social media post = thumbs up (2026-12-18) · image = photo |
  | **Notes** (grape) | pencil | text note = pencil (same as general) · matrix = table · canvas = dashboard tiles |

- **Library** = a stack of pages; **projects** = folders (open when expanded); **trash** = bin; **tags** = tag.
- **Kind colors, readable with colour blindness** (decided 2026-12-16, replaces blue, green and violet of 2026-12-08): Bibliography **lighter blue** `#3d7fd6`, Source **leaf green** `#467d26`, Note **dark grape** `#682a7d` (tokens `kindBibliography`, `kindSource`, `kindNote`). The three differ in **lightness** as well as hue (light, medium, dark), so they stay apart for red–green colour blindness (the common kinds) and blue–yellow; the old blue and violet looked the same to red–green colour-blind readers. Each is readable as an icon on paper, white and a selected row (at least 3:1), and the green, also used for small text, reaches 4.5:1. Color is never the only signal: every type also has its own icon and its name.
- The dark theme's kind colors follow the same idea the other way round (notes the lightest, a pale lilac): bibliography `#5a8be0`, source `#8abb55`, note `#e3cbf5`.
- **Dark theme** (built 2026-12-16): **Settings → Theme** with three choices: **Light · Dark · System**. **System is the default**: it follows the computer's light or dark mode and changes live when the computer switches.
  - The choice is **remembered on each device** (in the browser, like the reader's text size), not in the account; "System" depends on each computer anyway.
  - It is set **before the page is painted** (a small script in the page's head), so Qipu never flashes light before going dark, or the other way round.
  - **PDF pages and pasted-text pages stay white** (decided 2026-12-16), so a page looks like the file, highlight colours stay true, and every source reads the same; what Qipu draws on a PDF page (comments, marks) keeps its light colours. The desk around the pages, the panels and everything else go dark.
  - The browser's own controls (scrollbars, checkboxes, menus) follow Qipu's theme, not the computer's.
  - How it works: every color token has a light value (`C`) and a dark value (`C_DARK`) in `tokens.ts`, written as CSS variables for `<html data-theme="light">` and `<html data-theme="dark">`; anything marked `data-theme="light"` (the pasted-text page) and PDF pages keep the light values. Colors are used through the Tailwind classes (`bg-paper`, `text-ink`…), which also work see-through (`bg-scrim/30`, the veil behind dialogs).

### Deleting asks twice (decided 2026-12-15)
- **Every dialog has a × in its top-right corner** (decided 2026-12-17), next to its title; it closes the dialog like Escape or a click outside, and is greyed out while the dialog is busy (for example while restoring). Small menus and popovers (tag menu, language menu, the reader's floating panel) close by clicking outside and have no ×.
- **Every delete button asks twice**, in one dialog: the first step says what will go (the highlight's words, how many items…) and offers the red button; pressing it shows **Are you sure?** and a second red button (**Yes, move to the trash**, **Yes, delete**…), which is the only one that deletes. The second button stays inactive for half a second, so a double-click on the first one does not delete. Cancel or Esc closes it at either step.
- It covers: the bin in the Info panel, **Move to trash** in the row ⋯ menu and **Delete** in the selection bar, **Empty trash**, a matrix comment that lost its cell, and (already before) tags, projects and **Clear all data**.
- **Highlights ask once** (decided 2026-12-15): the bin in the annotation's card (from the text or ⋯ in the Annotations list), or several ticked, open the same dialog, showing the highlight's words, and its red **Delete** deletes. They are deleted often while reading, and each delete can be undone (Undo message, ⌘Z).
- Not a delete button, so not asked: removing a tag from an item, a column or row from a matrix, a work from a citation (that edits the note's text, ⌘Z undoes it); the eraser tool; an empty comment disappearing when closed.

### Tooling and process
- Next.js 16 (not 14 as the old handoff said). Upgrade to the versions Next 16 expects (React 19, ESLint 9 flat config). Remove `legacy-peer-deps`. Rename `middleware.ts` → `proxy.ts`.
- Every push runs a GitHub check: type-check, lint, build, and all migrations on a throwaway Postgres.
- **Staging database: postponed (decided 2026-11-25).** The free plan's two projects are in use, so for now `develop` and `main` share the one Qipu project, which holds no real data. Every migration is tested on a fresh database by the GitHub check and reviewed before it is applied. **Must-do before real use:** a separate staging database (Supabase Pro, or local Supabase), with `develop` pointed at it.
- Migrations through the Supabase CLI; never edit a migration that has been applied anywhere.
- TypeScript database types are **generated** from the database, not written by hand.
- One source for design tokens (`tokens.ts` → CSS variables). No hardcoded colors. Every UI string goes through the ES/EN/PT message files.
- A `CLAUDE.md` in the repo with the working rules, so every session follows them.

### Security and access
- Login callback only redirects to same-site paths (fix the open redirect).
- Row-level security checks **both sides** of every join table (item_tags, quote/annotation tags, item_links).
- **Google app stays in testing mode for now (decided 2026-11-27, confirmed 2026-12-21):** only the test users added in Google Cloud can sign in; the Drive key expires every 7 days and Settings offers **Connect**. Publishing the app (privacy policy page on production, branding) is a must-do before real use, pending but not urgent. Publishing lets any Google account sign in, so it comes **after an invite list** (planned 2026-12-21): Supabase refuses a sign-in whose email is not on Qipu's list, kept from the `/admin` page.
- **Google login only.** Remove email/password. Request Drive access with offline access so Qipu keeps a refresh token (stored securely) and Drive keeps working after the first hour.

### Data model
- **References in CSL-JSON** (the format citation styles use), stored in JSONB, with types aligned to CSL. Authors with family/given names. Citations rendered with citeproc and CSL styles. BibTeX/RIS import/export through the same format.
- **Citekeys:** every Bibliography item and every Source gets a stable key `surnameyear` (lowercase, no accents), with a letter when duplicated: `malinowski1922`, `malinowski1922b`. A source uses its first author, alias or organisation (`donar2026` for "Doña R."), else its title's first word, plus the year (`nd` without one). Sources got keys on 2026-12-15 (migration 015; existing ones were given keys, oldest first, without changing their "modified" date). Notes cite with them (§8, Citations in notes).
- `items.kind` is a real column (`bib` / `source` / `note`). Source types are free text (user-defined); Bibliography types stay a fixed CSL list.
- Source date with precision (year / month / day), next to `year`.
- **Links stored by ID.** Notes show `[[Title]]`; when anything is renamed, Qipu rewrites the `[[...]]` text in every note that links to it. Suggestions disambiguate duplicate titles (author, year).
- **Tags stored as full paths** (`andes/ayni`), plus a small table for colors. Renaming or merging a tag rewrites it in note text too.
- **Annotations** replace quotes: type (highlight / square / circle / star / ink), color slot (1–5), tags, locator, and two anchors:
  - position: page + rectangles or path in **PDF coordinates** (not screen pixels)
  - text quote: exact text + a few words before and after (W3C Web Annotation style)
- **Tag inheritance** in the database: view `annotation_tags_effective` = a highlight's own tags plus its item's tags (marked `inherited`). Not used from 2026-12-10 (§7).
- Note ↔ annotation link table (a note can attach to several highlights); `anchor_item_id` for whole-text notes.
- **PDF text stored per page** in its own table (avoids the Postgres search-index size limit for long books; search can report the page). Text is extracted in the browser at upload.
- Per-user palette (5 slots: hex + name) and custom source types.
- Migration plan: migration 002 was never applied, so it is **rewritten as one clean 002** containing everything above.

### Public pages (decided 2026-12-08)
- **Homepage** (`/`, before signing in; redesigned 2026-12-16): serious but attractive, for the social sciences and humanities. From top to bottom:
  - **Header** (stays at the top while scrolling since 2026-12-17, with a thin line under it once the page has moved): "Hecho en Argentina" with a small drawn flag (always in Spanish), and on the right a sun / moon button that switches between light and dark (the moon on a light page, the sun on a dark one; remembered in this browser, like Settings → Theme; added 2026-12-17) and a globe button that opens the language menu (Español · English · Português, each in its own words, the current one ticked). The name "Qipu" slides in to the left of "Hecho en Argentina" once the hero's big name has scrolled away. The privacy page uses the same header with the name always shown.
  - **Hero:** "Qipu" very large, the slogan "Atando ideas." / "Tying ideas." / "Atando ideias." below it, one line on what Qipu is, "Continue with Google" (Google's official button style and colours) and a disabled "Desktop version · Soon" button, plus the testing-stage note. Beside it, a tilted, shiny animation that loops on its own through the library, reading, notes, matrices and files (no buttons; it pauses off screen).
  - **The canvas** (replaced the item-type cards and "Who it's for", 2026-12-16; "show, don't tell"; no heading and no legend since 2026-12-17): a full-width strip of sample items that slides sideways without end, so more and more items keep arriving, already tied in. Books, articles, interviews, fieldnotes, a photo, an archival record, a web page, notes and a matrix are mixed and scattered, slightly tilted, not in rows; they are joined by citations (solid), links (dashed), highlights (yellow) and shared tags (dotted). Cards show only the title, with the type's icon big, in its kind's colour, sticking out of the corner; a few labels on the lines (`[@mauss1925, p. 81]`, `#olla`). It pauses off screen and stands still with reduced motion.
  - **The whole process, on one thread** (2026-12-17; replaced the khipu drawing and the separate showcases): a segment told while scrolling. The last step's title is "Your files are your own" / "Tus archivos son tuyos". At the far left of the page hangs a khipu turned on its side (moved to the page's edge 2026-12-17): a wiggly, twisted main rope with many cords hanging from it to the right, curving gently as they hang, each in one of Qipu's three main colours (those of bibliography, sources and notes, since 2026-12-17), of different lengths, some with knots. They stop well short of the text; only each step's cord (Save · Read and annotate · Analyse · Write · Keep) reaches the step's name, with as many knots as its number. The khipu is drawn pale; as the page scrolls, the rope is dyed down to the middle of the screen and every cord it passes draws in its colour, its knots popping on. The steps other than the current one dim, and the steps' text is larger on wide screens. From md up, a still mockup of that part of Qipu (library, reader, matrix, notes, Drive files; drawn in code, always light) stays in place on the right and changes with the step; on phones each mockup sits under its step. Nothing moves on its own.
  - **Try it now, 100% free** / *Probalo ahora, 100% gratis* (2026-12-17, replaced the desktop section): two cards. *In your browser*: "Use your Google Drive as storage.", with the Google button and the testing-stage note. *Qipu on your computer* (Desktop · Soon): "All files are stored locally and offline. Maximum privacy.", with disabled Windows and Mac downloads; on hover or keyboard focus the card fades under a "Not available yet. Coming soon!" note.
  - **Why "Qipu"?** (the khipu) and the footer with Privacy and Contact.
  - Only the hero animation and the stream move on their own; the process segment follows the scroll; the rest is still. Language follows the browser until the person chooses one. Works at phone width; with reduced motion everything shows its finished state.
- **User guide** (`/guide`, public, built 2026-12-17): how every part of Qipu works and good practices, in plain words, written so it holds for the online **and** the desktop version (where they differ, both are said). The text is three Markdown files, `src/content/guide/en.md`, `es.md` and `pt.md`, shown in the language of the page with the public header; on wide screens a list of the sections stays beside the text. A test checks that all languages have the same sections. **Kept up to date:** every change that adds or changes something a person uses updates the guide in every language, in the same commit.
- **Messages** (`/admin`, built 2026-12-17; needs signing in, hidden from search engines): the comments and suggestions from Settings → Help and suggestions, newest first (name or "Anonymous", email as a mail link, date, message), with Refresh and a bin on each (asks twice). It asks for the **admin password** first; the password is set once in Supabase's SQL editor (`select public.set_admin_password('…');`), stored only as a salted hash, and never written in the code, which is public. A wrong password waits a second before saying so.
- **Privacy** (`/privacy`, public): plain-language policy naming the person responsible (Antonio Doval Borthagaray, antoniodovalb@gmail.com), what is kept and where, the Drive permission (`drive.file`), Google's Limited Use statement, no ads/analytics/tracking/AI training, lookups only for Bibliography (sources are never sent anywhere), cookies, and how to remove access or delete everything. Needed to publish the Google app.

### Files and your data
**Principle: file over app** (adopted 2026-12-08). Everything you make in Qipu should also exist as an open file you own, readable without Qipu: PDFs in your Drive (never altered), notes as Markdown files, annotations writable into the PDF, the library as CSL-JSON / BibTeX. The database is where Qipu works; the files are what you keep.

- PDFs live in your Google Drive, in `Qipu/`.
- **Notes are copied as Markdown files** to `Drive/Qipu/Notas/` (`Notes/` in English; `Notas/` in Portuguese too; any of the names is recognised) (decided 2026-12-08), a few seconds after you stop typing, and Qipu catches up on any missing or outdated copy each time it opens. File name = note title (`Mauss 1925 p 17.md`; titles are unique). Renaming a note renames its file.
  - The file is the note's text exactly, after a minimal header (Obsidian reads it as properties): `qipu-id`, `created` and `updated` (date and time to the minute, in your time zone), and `projects` only when the note is in a project. Tags are not repeated (they are `#tags` in the text); the passages a note was made from are already in the text as citations with links.
- **Pasted texts are copied as Markdown files too** (decided 2026-12-08; since 2026-12-17 only texts pasted before then: new pasted texts are PDFs, stored like any PDF with its `.txt` copy, and no `.md` copy is made, decided 2026-12-17), in the Qipu folder itself, next to the PDFs, named like a PDF would be (`Diario de campo, feria dominical (marzo 2026)_2026.md`, `Mayer_2002.md`). They stay **read-only library items** in Qipu (not notes): the file is a copy for you to keep and open elsewhere. Changing the details renames the file.
  - The file is the text exactly, after a header with what is not in the text: `qipu-id`, `title`, `type` (as you see it, e.g. "Entrevista"), `authors` and `date` when set, `created`, `updated`, `tags` and `projects` when it has any, and `google-doc` (the Doc's address) for a source linked to a Google Doc.
- **Reference files** (built 2026-12-15): every reference or source with a citekey that has highlights or comments with words, a general comment, or notes citing it gets **`@citekey.md`** (`@mauss1925.md`) in `Drive/Qipu/Referencias/` (`References/` in English, `Referências/` in Portuguese; any of the names is recognised). Once made, a file is kept up to date even if those go away. It holds:
  - a header (Obsidian properties): `qipu-id`, `citekey`, `title`, `type` (as you see it), `authors`, `date`, `container` (journal or book), `doi`, `url`, `tags` and `projects`, each only when set;
  - `# Title`, then the reference in your citation style (none when the style leaves the work out, as APA does with personal communications);
  - `## Comment` (the general comment), when there is one;
  - `## Highlights`: in reading order (page, then place in the text), each highlight as a `> quote` and each comment as plain text, followed by "— p. 81 · colour name · #tags" (the colour's own name, or "Color 2"; tags written as in notes, `#Tesis_grado`);
  - `## Notes that cite it`: `[[Note title]]` for each, so they open in Obsidian.
  Headings follow the app's language. Changing the citekey renames the file; changing the style rewrites them all. A work moved to Qipu's trash has its file moved to `Papelera/`, unchanged.
- **`library.json`** (built 2026-12-15), in the Qipu folder: every reference and source not in the trash as CSL-JSON, with the citekey as `id`, kept up to date. It is what Pandoc (`--bibliography library.json`), Zotero and Obsidian's citation plugins read, so a note's `[@mauss1925, p. 81]` can be formatted outside Qipu.
  - Copies of notes, pasted texts, references and the library carry a hidden Drive mark (`qipu: note` / `text` / `reference` / `library` and the item's id), so Qipu finds them wherever they are moved inside Drive.
- **One trash folder in Drive** (decided 2026-12-08): `Qipu/Papelera/` (`Trash/` in English, `Lixeira/` in Portuguese; any of the names is recognised), in the Qipu folder itself. An item moved to Qipu's Trash has its file moved there (a note's or pasted text's `.md`, an item's PDF and its plain-text `.txt` copy) and back when restored; a PDF or `.txt` goes back to the folder it came from (the Qipu folder if that one is gone or out of reach). Qipu never deletes these files. (Note copies that were in the old `Notas/Papelera/` move over on their own; the old empty folder is left for you to delete.)
- **Settings → Sync → Testing → Clear all data** (decided 2026-12-09, moved under Sync 2026-12-16; only for this testing stage; to be hidden further before publishing): deletes every project and tag and moves every item to the trash. Asked twice: first a summary (how many items, projects and tags), then typing **BORRAR** / **CLEAR**. Files in Drive are not touched; items can be restored from the trash or removed for good with Empty trash. Notes keep their text, written #tags included.
- **Settings → Sync** (decided 2026-12-08; shown in the Settings window itself since 2026-12-16, no separate Sync window): **Google Drive**: the Qipu folder's name, **Open in Drive**, **Change folder**, last sync, the number of files (PDFs, pasted texts, notes, reference files and `library.json`, not counting the trash), and **Sync now**; Connect / Choose folder in its place when something blocks it. Below, **Backups**: the last backup, **Back up now** and **Restore…** (see *Library backups*). At the bottom, **Testing → Clear all data**.
  - **Open in Drive** in the right panel's Info (decided 2026-12-08): for items with a PDF, the PDF; for notes and pasted texts, their `.md` file (greyed out, with an explanation, until the first copy). A reference without a PDF has none.
  - Qipu finds its copies by marks it leaves on them in Drive (note ID and a fingerprint of the text), so moving a file elsewhere in Drive does not break it, and only missing or outdated copies are written. A note deleted for good leaves its file in Drive.
  - One way for now: the database stays the working copy. Editing the files and bringing changes back (two-way sync) comes later; the `qipu-id` makes it possible.
- **Every file knows its item** (decided 2026-12-08): each PDF and plain-text `.txt` copy carries an invisible Drive label with its item's ID (`qipu: pdf` / `qipu: plaintext`), like the `.md` copies. Files from before get it on the next sync. So:
  - **One `.txt` per item, always:** processing a PDF again overwrites its copy (the one the item remembers, or else the one labelled with it); a new one is made only when there is none.
  - **The same PDF is not added twice:** when adding files (upload or import), a PDF identical to one already in the library (same MD5 fingerprint, which Drive keeps for every file) is not added. Qipu says where it is: **Open it**, or **Restore it** if it is in the Trash, or **Add anyway**.
  - **Importing again what is in the Trash restores it** instead of making a second item (`mayer2002b`): such references are listed under "Already in the library" as "in the Trash", ticked to restore.
  - Later: a **Check files** pass in Settings → Sync (leftover files, items missing their file, likely duplicates), with merging duplicates (always asking) and moving leftovers to `Papelera`.
- **Library backups** (decided 2026-12-14): everything that lives only in the database is saved as open files in **`Drive/Qipu/Backup/`** (the same name in every language), one subfolder per backup named by date and time (`2026-12-14 18.30`), with three files:
  - `qipu.json`: the whole library (items with their details, the trash included; annotations with their tags; tags and colors; projects; which items are in which tag and project; links; which annotations each note was made from; your source types and palette). Not in it: the PDFs (they stay in Drive), the text read from them (read again with **Process**), deleted annotations, note history and recently opened.
  - `library.json` (CSL-JSON) and `library.bib` (BibTeX): the references, for Zotero, Paperpile, Pandoc or LaTeX.
  - **When:** once a day, the first time Qipu opens (about 15 seconds after the library loads), and with **Back up now** in Settings → Sync.
  - **The newest 14 are kept;** older ones go to **Drive's own trash** (Google keeps them 30 days), as agreed.
- **Restore** (decided 2026-12-14): Settings → Sync → **Restore…** lists the backups in Drive (newest first, each with Open in Drive), or takes a `qipu.json` from this computer. Qipu first shows what would come back (references, sources, notes, annotations, tags, projects) and how many things are already in the library. Restoring **only adds what is missing**; nothing already in the library changes. Things come back with their own ids, so tags, projects, links and notes find them again; where the library has the same thing under another id (a tag with the same name, the same PDF added again), the backup's links point to it. A citekey that is taken gets a new letter, and a note title that is taken gets "(1)". Restored PDFs come back unprocessed: **Process** reads their text again. An item still in Qipu's trash counts as there (restore it from the trash). The same `qipu.json` is how a library will move to the desktop version.
- **Note version history** is kept in the database (a screen to see and restore versions was dropped 2026-12-19).
- Two tabs editing the same note: detect it and warn instead of overwriting.
- Trash keeps items until you empty it (nothing is purged on its own yet; later, perhaps after 30 days). Qipu never deletes a Drive file unless you explicitly ask.
- **Empty trash** (decided 2026-12-08): a button in the Trash view, greyed out when it is empty. It asks twice (see *Deleting asks twice*), saying how many items go. The items leave Qipu for good, with their annotations, tags, links and places in projects. Their files (PDF, `.txt` and `.md` copies) go to **Google Drive's own trash**, where Google keeps them 30 days, so they can still be recovered from Drive; a file still used by an item outside the trash stays. While it works, the dialog shows how many files have gone to Drive's trash ("34 of 210"); several files are moved at once, a file already deleted in Drive counts as done, and a request that hangs is given up after 30 seconds. If Drive is not connected, nothing is removed and Qipu says to connect it first. Files Drive refuses to move stay in `Papelera`, and Qipu says how many.
- The Trash view has **Open the Trash folder in Drive** and **Empty trash** at the top right (the first greyed out until that folder exists), in place of a link back to the library (decided 2026-12-08).

---

## 11. Future directions (not built now, but designed for)

### Desktop app, offline, with local files
Not a separate project, as long as the code follows four rules from the start:
1. Screens never call Supabase or Drive directly. They go through one data layer ("save note", "load annotations", "store file"). Today it uses Supabase + Drive; later a second version uses a local database + a local folder.
2. App logic runs in the browser, not on the server. Server code only for small jobs (e.g. refreshing Google access). The desktop wrapper (Electron or Tauri, to decide; the decisions so far are in `docs/overview.md` §5) runs browser code.
3. IDs are generated by Qipu; notes stay plain Markdown files (a local folder works like an Obsidian vault). Search goes through the data layer too.
4. PDF display, highlighting and export happen in the browser.

### Quote library (noted 2026-12-06)
Quotes (highlighted text) are a key raw material. Later: search every quote to insert it into a note (with citation and link back), and a quote library to build matrices and qualitative-analysis tables or charts. Section 7 is the first step.

### New kinds of sources: images, web pages and social media posts (decided 2026-12-18)
**Step 1 built 2026-12-18** (the general rule, the link check, canvas links as text); **step 2 built 2026-12-18** (*Web page* and *Post*); **step 3 built 2026-12-18** (adding images, the viewer, annotations; images in notes, exports, image cards, post screenshots); *Later* below not built, in the roadmap under *Later* (`docs/overview.md` §5). Replaces the old rule "text items only for now".

**General rule: one library, the same items everywhere.**
- Every item lives in the **library**. Canvases, notes, matrices, search, Jump to and the browser extension only show or point to library items; none keeps a copy of its own.
- The same **kinds** (Bibliography, Sources, Notes) and **types** are used everywhere. An image dropped into a note or onto a canvas goes through the library first (its details form), then appears there as that item.
- **One link check:** "already in your library?" compares links after tidying them: scheme (`http`/`https`), `www.`, a final `/` and tracking parameters (`utm_…`, `fbclid`, `gclid`…) are ignored. + Add, canvases and the extension use the same function, so the same page never becomes two items. A match offers **Open it** / **Add anyway** (Restore in the Trash), as for DOIs and ISBNs.
  - **Built 2026-12-18:** `linkKey` / `sameLink` in `src/lib/links.ts` (tested). Also left out: the default port and the part after `#` (a place on the page; kept when it is a route, `#/…` or `#!…`); the site is lower case, the other parameters are sorted; the path keeps its capitals. Used by **+ Add → Bibliography** (a plain web page's link against references' URL) and by **canvases** (a pasted address against references' and sources' links: *Use its card*, §7D).
- **Built 2026-12-18 — what the rule means today:** no screen keeps its own copy of an item. Canvases hold item and highlight cards that point to library items (link cards are gone, §7D). **Dropping a file** onto a canvas or into a text note goes through the library: the usual upload (Bibliography or Source, details form), then the canvas shows the item's card where it was dropped and the note gets its citation `[@key]` where it was dropped (before, a note's editor took the drop itself: a PDF was silently lost and a text file's words were pasted in). Matrices only show what a search finds in the library, and take no drops.

**Type vs. file.**
- A source has a **type** (what it is) and a **file** (what it holds): a PDF, an image, or none yet.
- **Every text source is a PDF** (pasted text already becomes one, §4). Texts pasted before 2026-12-17 and Google Docs added the old way keep the text reader (there are none with real data).
- *Image*: an image file (JPG, PNG, WebP; **HEIC left out for now**, decided by the user 2026-12-18: browsers can't show it) — photos and screen captures. Document scans are *Document* (or *Archival*) sources, as PDFs.
- *Web page*: a PDF print of the page.
- *Social media post*: a PDF print **or** a screenshot (image file).

**Images.**
- **Built 2026-12-18 (step 3, parts a and b; decided by the user: HEIC left out, privacy later):**
  - **Adding:** JPG, PNG and WebP from this computer, in + Add → Sources (the drop area says *PDFs or images*) or dropped anywhere; an image is always a **source of type *Image*** (dropping only images skips "Bibliography or Source?"), uploaded to the Qipu folder as it is (`content_source` `drive_image`, migration 018; its size in metadata `image`), with the same hidden label as a PDF ("this item's file"), so the same image is never added twice. Nothing is read from it (no text). Its file is renamed from its details like a PDF, keeping its extension (`Feria de Huancayo_2026.jpg`).
  - **Its details** (CSL `graphic`): *Author or photographer*, the source date, **Place**, **Medium** (*Photograph, screenshot, drawing…*), archive and catalogue reference.
  - **Viewer:** the reader itself. It opens an **empty** one-page PDF the size of the image (one point per pixel; `blankPagePdf` in `src/lib/images.ts`, made in the browser, in memory only), and the browser draws the **picture itself** over that page, under the marks (PdfView's `picture` layer): the original pixels, no conversion on opening (fixed 2026-12-18: drawing the picture inside the PDF, first as PNG, then as JPEG, left the page blank in the person's browser). While it opens it says *Opening the image…*; texts about files that may be PDFs or images say *file* (dropping, duplicates, keeping or removing what was just added), and Attach on a post or an Image source says *PDF or image*. The reader shows: zoom, Select, Square, Circle, Star, Pen, Text and Comment, Eraser, the five colors, Undo. No page number, no first-page setting, no Search tab (there is no text). The file in Drive is never changed.
  - **Annotations:** the same table and the same tools as PDFs (colors, names, tags, Make note, copy with citation, matrices, canvases, comment words found by search), anchored on page 1 in the **image's own pixels** (origin at the bottom left, as in a PDF page). No locator ("p. N"); a note made from them cites the image without a place.
  - **Download annotated** in the reader: a PDF of the picture (`imageAsPdf`: the picture as a high-quality JPEG, on white where it was transparent) with the marks as standard PDF annotations (named `…_anotado.pdf`). **Download** in the library gives the image as it is.
  - **Info** says *Image (file name)*; the library's *Has* column shows an image icon; **Open in Drive** opens the image.
- **Built 2026-12-18 (step 3, part c):**
  - **In notes:** an image dropped into a text note goes to the library first (or, if it is already there, is that item), then the note gets a standard Markdown image on its own line, where it was dropped: `![Title](../File%20name_2026.jpg)`, the file relative to the note's own file in `Notes/` (`imageMarkdown` in `src/lib/noteImages.ts`), so Obsidian and Pandoc show it. The editor shows the **picture** (at most the column's width and 70 % of the window's height) while its line is not being written; the Markdown shows on that line. An image shown in a note **links** the note to the image's item (it is under *Mentions*, and the image lists the note), and when the image is **renamed** (its details changed) every note that shows it is rewritten to the new file name (both data backends). Any other file dropped into a note is cited, as before.
  - **Exports:** **Word** and **Google Docs** (the same .docx, converted by Drive) put the picture in the document, at most 6 inches wide and 8 tall, its description as alt text (WebP drawn as PNG). An image the export can't read keeps its description. Read-only views (the text reader, canvas text cards, pasted text made into a PDF) show the description.
  - **The library's Download → with annotations** includes images with marks or a comment: a PDF of the image with its marks as standard PDF annotations (`…_anotado.pdf`); without, the image as it is.
  - **Canvases:** an Image source's card shows its **picture** above its type and title (at most 220 px tall); a dropped image appears as that card. A file dropped on a canvas or into a note that is already in the library is shown there as that item (no new upload).
  - **A post's screenshot:** a *Social media post* or an *Image* source without a file can be given an image instead of a PDF: the Attach area says *Drop the PDF or the screenshot here* and takes JPG, PNG and WebP too (from this computer); the image is stored under the item's name and the item opens in the image viewer. An image dropped as a new source can also be switched to the *Post* type in its form.
- The file stays an image in the Qipu folder (named like PDFs, `Title_Year.jpg`), labelled with its item's id, never altered.
- **Image viewer**, like the PDF reader: the same toolbar minus text tools — Select, Comment (icon or text), Square, Circle, Star, Pen, Eraser, the 5 colors; zoom and pan. Right panel Info · Annotations.
- **The same annotations** as PDFs, in the same table: colors 1–5 and their names, tags, Make note, copy with citation, matrices, canvases, search of comment words. Anchored to the image in its own pixels (where a PDF uses PDF points); no text highlights (no text until OCR). Locator: none, or the image's own (e.g. a figure number) when set.
- **In notes:** a standard Markdown image, `![caption](path)` pointing to the file in the Qipu folder, so Obsidian and Pandoc show it; the editor shows the picture. Export to Word and Google Docs puts the picture in the document.
- **Files:** **Download annotated** makes a PDF with the image as its page and the marks as standard PDF annotations (as for PDFs, §6 Download); the comments also go in `References/@citekey.md`.
- **Citation:** CSL type `graphic` (author or photographer, date, title, place, medium).
- **Canvas:** its item card shows the picture.

**Web pages** (sources to study: a company's about page, a blog…).
- Keeps: the **live link**, the **details for a full reference** (CSL `webpage`: title, author or organization, site name, date published, URL, date accessed), and a **PDF print** as the page was that day, searchable and highlightable like any PDF.
- **For now:** the person saves the page as a PDF from their browser (Print → Save as PDF) and drops it into the *Web page* form (+ Add → Sources) with the link; the date captured is filled in. The form explains how in one line.
- **Built 2026-12-18 (step 2; decided by the user the same day):**
  - **Two ways in:** drop or choose the PDF print in + Add → Sources and choose the type *Web page* (or *Social media post*) in the form; or **+ Add → Sources → Add web page** (from its link): the same form (type *Web page*, changeable to *Post*), no file, saved as a source without a PDF; its PDF print is attached later with **Attach PDF** (§6).
  - **The form** (§4, *Source*): the fields above, today as the date accessed (only filled in when empty), a line on how to make the PDF print, and the one link check against the library.
  - **Stored as CSL:** web page `webpage` and post `post` (the CSL types), site or platform as `container-title`, what a post is as `genre`, the date accessed as `accessed` (web pages saved before kept it in metadata: it moves to CSL the next time their details are saved), the handle in metadata (`handle`).
  - **Citations:** citeproc with the person's style. APA: *Municipalidad de Huancayo. (2019). About us. Municipalidad de Huancayo. https://…*; *Gates, B. [@BillGates]. (2020, May 3). We need more vaccines for everyone [Post]. X. https://…*, and in the text (Gates, 2020). The handle goes after the author's name in the reference list only (decided by the user 2026-12-18): Qipu gives it to citeproc as the name's suffix and writes it after a space, as APA does. A post with a handle and no author has the handle as its author: (@BillGates, 2020).
  - **Exports:** CSL-JSON as above (the handle as the author's suffix); BibTeX `@online` with the site or platform as `organization` and the date accessed as `urldate`; RIS `ELEC` with the date accessed as `Y2`.
  - **The post's text and time** (built 2026-12-18): kept in metadata (`postText`, `postTime`); the text is found by the library search, shown in Info, and written into the post's `@citekey.md` reference file under *Text of the post*, quoted as written (file over app). Citations can't show the time (CSL dates have none): it is in the details and the files.
  - **A screenshot as a post's file:** built with images (step 3, part c, 2026-12-18): Attach takes an image for a post.
- **The goal: the browser extension** (§ below) captures in one click the details, the link and the PDF print together.
- No reading pages through Qipu's server (it would send the address to the server, can't see pages behind a login, and is blocked by social sites), and **no scraping**: material is collected by hand.

**Social media posts.**
- The same logic as web pages, with its own fields: **platform**, **author** and **handle** (@…), **post date**, **link**, **what it is** (post, comment, story, reel…), date captured. CSL type `post`.
- File: a PDF print or a screenshot. With a screenshot it opens in the image viewer.

**Order.** Step 1 (built 2026-12-18): the general rule, the link check, canvas links as text. Step 2 (built 2026-12-18): *Web page* and *Post* (forms, fields, citations, attaching the PDF; screenshots with step 3). Step 3: images (viewer, annotations, notes, annotated download, image cards). **Later:** one-click capture with the extension, OCR of images, other page formats (a web archive), video and audio.

**Future concerns (privacy; not decided, 2026-12-18):** location data hidden in photos (offer to store the Drive copy without it?); aliases for private individuals on social media (the link itself identifies them); people visible in photos (an optional consent / conditions-of-use field?). Already a rule: sources are never sent to outside services.

### Graph view (decided 2026-12-21)
A map of the library as a network, like Obsidian's graph. Designed with the owner; **built in steps** (status in `docs/overview.md` §5).

- **Where it lives.** Inside the Library, not a separate screen: a single **icon button** at the end of the search row, where the column picker used to be (changed 2026-12-21). It shows the icon of the view you would switch to (a graph while in the list, a list while in the graph), with the tooltip *Change to graph view* / *Change to list view*; no text. The graph shows exactly what the list would show: the same search, kind switch and filters apply, so a filtered library gives a filtered graph. The switch is hidden in the Trash view. The sidebar gets no new entry.
- **Dots.** Every item of the library: bibliography, sources and notes (canvases and matrices are notes). Colored by kind with the kind colors of `tokens.ts` (light and dark). Size grows with the number of lines and annotations. **Optional dots** for **tags** and **projects**, **off by default** (step 3); a tag or project dot is joined to the items that have it, so grouping shows without a tangle of shared-tag lines.
- **Lines.** What joins two dots, and what is on by default:
  - `[[links]]` between notes: **on**.
  - **Citations** (a note citing a reference or source with `@citekey`): **on**.
  - **Same canvas** (a canvas and the items it holds): **off**; one big canvas would join everything on it.
  - **Shared tags: not a kind of line.** Joining every pair of items with a common tag tangles the graph into one ball; tags are shown as optional dots instead.
  - **"Made from"** (a note made from a text's highlights): **not at first.** It needs one data-layer call per note (`listNoteAnnotations`), so it comes later, loaded only when asked for.
  - Citations are told apart from `[[links]]` in the browser: the library's `links` joins both (plus images shown in a note and canvas cards) without saying which is which, so the graph re-reads each note's text (`citedKeys`, `parseNoteLinks`) and each canvas's cards. **No database change.**
- **Interactions.** Click a dot opens the item (the app's own navigation; ← Back returns to the graph). Hover highlights the dot, its lines and its neighbours and dims the rest, with a small label. Zoom with the wheel or pinch, pan by dragging the background. Drag a dot to move it. Dots with no lines (orphans) are shown, and a step-3 option hides them. Light and dark themes both work.
- **Local graph** (one item and its neighbours in its Info panel): **later**, after the big graph. It is the same code with one item and its neighbours.
- **How it is built.** Pure logic (nodes and lines from the library's data) in `src/lib/graph.ts`, tested. Layout with **`d3-force`** (ISC licence, tiny; the force simulation only), drawn on a `<canvas>` element by Qipu itself; no graph framework. The graph code loads only when the graph is opened (`next/dynamic`, like canvases). Built to stay smooth at ~600 dots and ~2000 lines.
- **Status (2026-12-21):** step 2 is built: the List | Graph switch (the choice is remembered on the device), dots colored by kind and sized by connections, `[[link]]` lines dashed and citation lines solid, click to open, hover to highlight neighbours with their titles, wheel zoom, pan, dragging dots. **Step 3 is built (2026-12-21):** a floating **Options** card in the graph's top left corner, hideable by clicking its title, like Obsidian's (the Spanish name of the view is *Gráfico*) with a checkbox per line kind (`[[links]]`, citations, same canvas), tags and projects as dots (a membership line joins an item to its tag or project; clicking such a dot filters the library by it), and *hide items with no lines*; saved on the device. The Library's search and filters already apply. Left for later: the local graph, "made from" lines.
- **Steps.** (1) design, this section; (2) the basic graph: items as dots, `[[link]]` and citation lines, click, hover, zoom, pan; (3) the Library's filters apply, plus options: tags and projects as dots, each kind of line on or off, orphans shown or hidden; then the local graph, "made from" and "same canvas" lines.

### Datasets, text analysis and figures (decided 2026-12-18)
The general picture and the phases are in `docs/overview.md` §5. Not built; in the roadmap it comes under *Later*, as its last item (decided 2026-12-18).
- **Dataset** is a new built-in **type of Source**. Added from **+ Add → Sources** like any source (drop or choose a **CSV** or a **spreadsheet**). The file stays in Drive (or the local folder, desktop) and is never altered; a small metadata file beside it keeps the description, the origin and each column's type. Opening one shows a **searchable, sortable table**. Nothing about datasets shows in the interface until the library has one. No scraping.
  - Later phases: **charts and tables** from the data, saved as figures; then **cleaning** as a saved recipe of steps, the original untouched.
  - **Not in the plan:** running R or Python inside Qipu. Heavier analysis: export the data to other tools.
- **Text analysis of sources:** **Analyze** in a source's **Info** tab (that source), or from a library selection of several sources (below). First version: **word frequency** (ranked table + bar chart), **word cloud**, **keyword in context** (every sentence with the word, each opening the reader at its place), **comparison of two groups** of sources, **co-occurrence**. Stopwords per language (es, en, pt); accents handled. **Not included:** tone (sentiment) and topic modeling. Coding is done with **tags**, as today.
- **Note button in the library's selection bar:** the pencil, **built 2026-12-18** with **Note** · **Matrix** · **Canvas** (§1, *Make*); **Figure** (then which analysis) joins that menu with this work.
- **Figure** is a new **type of Note** (icon to choose), one type for every analysis result: word cloud, bar chart, pie chart, table, keyword-in-context list. The form is a property of the figure, not a type of its own.
  - **Files:** an **SVG** (the image, shown in the viewer, put into notes, exported) and a **JSON** recipe beside it: source or dataset ids, settings (stopwords, chart type…), the data behind the chart (e.g. word counts), caption, date made. Both in the Qipu folder next to the notes; the database holds the library entry only.
  - **Frozen by default**, with a **Refresh** button that remakes it from the recipe. A dynamic (redrawn) version later, from the same files.
  - Interpretation is written in an ordinary text note linked to the figure.

### Browser extension (Paperpile-style capture)
- Reads the standard citation tags in academic pages (title, authors, DOI, PDF link), shows a preview, saves to Qipu with the PDF. Can also save a page as a Source: a *Web page* or *Social media post* with its details, link, date accessed and a **PDF print** of the page, in one click (the goal set 2026-12-18; see *New kinds of sources*).
- Uses the same way in as the + Add dialog, CSL-JSON and citekeys.
- With the desktop app it would talk to a small local connection inside Qipu.
- **Licensing:** do not copy Zotero's site translators (AGPL; using them would require Qipu's code to be public under AGPL). Start with our own reader of the standard tags. Decide later whether to go open source.
