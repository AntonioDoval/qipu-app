# User guide

Qipu is one place for the whole work of reading and writing research: save literature, read it and highlight it, work with your own material (fieldnotes, interviews, documents), take notes, and write. This guide explains how each part works and suggests good ways to use it.

> Qipu comes in two versions. The **online version** works in the browser and keeps your files in your Google Drive. The **desktop version** (coming soon) works on your computer, offline, and keeps your files in a folder on it. Everything in this guide works the same in both, except where it says otherwise.

## The idea: your files are your own

Everything you make in Qipu also exists as an ordinary, open file that you own and can open with other programs, even without Qipu:

- your **PDFs** stay as they are, never altered;
- your **notes** are plain **Markdown** files (`.md`), which any text editor, Obsidian, Zettlr or Pandoc can open;
- your **highlights** can be written into a copy of the PDF as standard annotations, which Acrobat, Preview or Zotero can read;
- your **library** is saved as **CSL-JSON** and **BibTeX**, the formats every reference manager understands.

Qipu is one way to work on those files. If you stop using it one day, your work stays with you.

## Getting started

The first time you sign in, Qipu offers a quick look around: five short cards on your own screen (**Skip** leaves whenever you like). Then **Getting started**, a short list in the left panel, takes you through your first text, your first highlight, your first note and your first citation. Each step ticks itself when you do it, and a click on one takes you there. The **×** hides the list. To see either again: *Settings → Help and suggestions*. Qipu remembers it in your account, so you see it once, not once per computer.

1. **Sign in.** Online, with your Google account. The desktop version will need no account.
2. **Choose where your files go.** Online, Qipu asks for a folder in your Google Drive (it creates `Qipu/` by default). Qipu can only see the files it creates there or the ones you pick for it, never the rest of your Drive.
3. **Bring in what you already have.** With **+ Add → Bibliography → Import library** you can import a whole library from Paperpile (its JSON export, the most complete) or from any reference manager as **BibTeX**, together with the PDFs. Before importing, Qipu shows what it found; click a reference's title to check or correct its details on the usual details screen. What you don't open is imported as it comes. References starred in Paperpile get the **⭐** tag.
4. **Or start adding one by one** with **+ Add**, or by dropping PDFs anywhere on the screen. While your library is still empty, it shows four ways to start right in the middle: **Add bibliography**, **Add a source**, **Import your library** and **Make a note**.

## Three kinds of things

Everything in your library is an **item**, of one of three kinds, each with its own color:

- **Bibliography:** published literature (articles, books, chapters, theses, reports…). Qipu fills in its details (authors, year, journal…) from public catalogues.
- **Sources:** your own research material: fieldnotes, interviews, archival documents, web pages, social media posts. You can create your own types (for example "Price list"). **Sources are never looked up online or sent to other services: they stay in your Qipu library and your own Google Drive.**
- **Creations:** what you make yourself: text notes, **matrices** (tables for analysis) and **canvases** (boards of cards and arrows).

## Your library

- **The list** shows everything together. Choose the columns, click a column title to sort, and click any tag, project or item badge to filter by it or open it.
- **Authors:** click an author's name, in the list or in *Info*, to see everything in your library they wrote or edited. When there are more than two, *et al.* lists them all. The filter shows as a badge above the list; its **×** only turns the filter off. If the same person is written in different ways (*Mauss, M.* and *Mauss, Marcel*), a yellow line offers **Check names**: a window with the names that may be that author, where you say whether they are the **same person** or **different people**, undo an answer, or join two other names yourself. Names that differ only in accents, capitals or punctuation are joined for you. To check all the names in your library at once, open **Filter → Check names** with no author chosen. Your references always keep the names as they are written.
- **Select** items with their boxes (Shift selects a range; the box at the top selects them all). The bar above the list acts on all of them at once; its buttons are icons, and their name shows when you hold the pointer over them: **Make** (the pencil), **Tag**, **Add to project**, **Export** (copy their references, download their files, with or without annotations, or a BibTeX or RIS file, for other reference managers) and **Delete** (they go to the trash, after asking you twice). While nothing is selected the bar stays there, greyed out. On its right are the filters and the search you are using, as small badges you can remove one by one; when they don't fit, **+N** shows the rest.
- **Make a note, matrix or canvas from the list:** the pencil in that bar makes one from the ticked items, with the passages shown under each one (to use everything the list shows, tick the box at the top). A **note** cites each item and quotes its passages, each with its page; a **canvas** has a card for each item with its passages under it; a **matrix** has the items as rows and the search as a column (or adds the search as a column of a matrix you already have). With more than 50 items it asks first; a note or canvas of more than 300 is not made (narrow the search or tick fewer).
- **The graph:** the icon at the right of the search bar (a list or a graph; hold the pointer over it to read “Change to graph view” / “Change to list view”) switches the Library between the list and a map of the same items. Each item is a dot, colored by its kind (reference, source, note) and bigger the more it is connected; a solid line is a citation (a note citing a reference with `@`), a dashed line a `[[link]]` between notes. Your search and filters apply to the graph too. Hover a dot to see its title and light up its neighbours, click it to select it (the graph centers on it and its details show in the right panel, as in the list; click its title there, or double click the dot, to open it; click on empty space to deselect), drag a dot to move it, drag the background to pan and use the wheel (or pinch) to zoom. Your choice (list or graph) is remembered on this device. The **Display** card, floating in the graph's top left corner (click its title to hide or show it), chooses what to show: which lines (`[[links]]`, citations, items on the same canvas), tags and projects as extra dots joined to their items (clicking one filters the library by it), and whether to hide items with no lines. Your choices are remembered on this device. A reference's dot is named *surname, year* (*Malinowski, 1922*). It works the same online and on the desktop.
- **Who cites whom:** Qipu can read the text of your PDFs and find where one item of your library cites another, anywhere in the text (a bibliography, a footnote, the body): by its DOI or ISBN, or by its title next to its author. It all happens on your own computer; nothing is sent anywhere. In the graph's **Display** card, **Find citations** reads the items it has not read yet (and **Read everything again** starts over). It asks you to confirm, then a window covers the app while it reads, with a progress bar and the number of citations found; keep the tab open, and **Stop** whenever you like (what was already read is kept). After your first reading, what you add later is read by itself a few seconds after (up to 10 items at once; a bigger import waits for the button). The result is a new line in the graph, **Citations between works (→)**, an arrow from the item that cites to the one cited, which you can turn off in the same card. Only sure and confirmed ones are drawn. In an item's right panel, **Citations** lists those with the page, under **Cites** and **Cited by** (the first four; **Show more** for the rest), and a yellow line says how many **possible** ones wait to be reviewed. A citation by author and year (“Geertz 1973”) is one of them, and only counts when a single item of your library fits. **Review** shows the passages of the item's text that cite something, with a card for each work: green is confirmed, yellow waits for your **Yes, this one**, red is not in your library (**Add to library**). **×** removes one for good; select text to mark a citation that was missed (**Show all the text** to reach any passage); **Save** records your decisions and never changes the PDF. **Find citations** there reads the whole library again, after asking, and **Copy as BibTeX** copies the references it cites. Scanned PDFs with no text cannot be read.
- **The right panel** shows the details of what is selected (click its title there to open it): its information, comment, tags, keywords, projects and the notes that use it. Under the title, small icon buttons edit its details, open its file in your Google Drive, download it (export, for a note) and move it to the trash; hold the pointer over one to see its name.
- **The ⋯ menu** of each row edits its details, opens it or moves it to the trash.
- **Moving around:** opening something replaces the list in the same place. **← Back** in the top bar returns to what you opened before, step by step (a note → the paper it cites → another note…); on the first item it says **← Library**. The **Qipu logo** always takes you to the library, which keeps your search, filters and selection. Next to the button you see what is open: *author, year: “title”* for a text, the title for a creation (hold the pointer over it to read it whole). The browser tab shows *author, year* for bibliography and the title for the rest. When opening or creating something takes a moment, a small card says what is happening (**Opening…** and the item's name, **Creating note…**); going back to a page you visited recently is instant.
- **The trash** keeps what you delete until you empty it, and you can restore anything from it. Emptying it moves the files to your Drive's own trash, where they stay 30 days.

## Adding literature and sources

- **One details screen.** However a reference arrives (a PDF from your computer or Drive, a DOI or ISBN, by hand, or from an imported library), its details are checked on the same screen with the same fields. By hand it starts empty; otherwise it shows what is already known and you fill in or change the rest. The fields follow what citation styles ask for each type: a chapter has the book's title and editors, a thesis its kind (PhD, MA…) and university, and so on. Less used fields (ISSN, language, abstract, date accessed…) are under **More fields**.
- **+ Add → Bibliography** or **Sources:** choose PDFs from your computer or from Google Drive (Google Docs too). For a source you can also **paste a text**, or save **a web page or post from its link**; in Bibliography you can also add **a reference without a PDF** or **import a whole library** (at the bottom of the window).
- **Web pages and social media posts:** to keep a page as it is today, open it in your browser and choose **Print → Save as PDF**. Then add that PDF as a source and choose the type *Web page* or *Social media post*. The form asks for the site (or the platform: Facebook, Instagram, TikTok…), the link and the date you looked at it (today, filled in for you); a post also asks for the author's handle (@…), the time it was posted, what it is (Photo, Video, Status update, Comment…) and the **text of the post**: copy it exactly, with its hashtags, links and emojis. The title fills itself in with the first 20 words, as citation styles ask (you can change it), and the library search finds words in the text. If you don't have the PDF yet, use **+ Add → Source → A web page or post, from its link**: it is saved with its details and link, and you attach the PDF later with **Attach PDF**. If the link is already in your library, the form tells you. A post can also keep a screenshot instead of a PDF (see *Images* below). In citations, a post looks like this in APA: *Gates, B. [@BillGates]. (2020, May 3). … [Post]. X.*, and (Gates, 2020) in the text.
- **Images (photos, screenshots):** add JPG, PNG or WebP files with **+ Add → Sources**, or drop them anywhere. An image is always a source of type *Image*; the form asks for the author or photographer, the date, the place and the medium (photograph, screenshot…). The file stays as it is in your Qipu folder, named from its details. Open it to zoom and mark it with the same tools as a PDF: squares, circles, stars, pen, comments and the five colours, with tags, notes and *Download annotated PDF*. An image has no text, so there is no search inside it and no page number. iPhone photos (HEIC) can't be added yet: export them as JPG first.
  - **In a note:** drop an image into a note and, once its details are saved, the picture appears where you dropped it. In the note's Markdown it is a standard image, `![Title](../File.jpg)`, which Obsidian and Pandoc show too; it follows the image if you change its details. **Word and Google Docs exports** include the picture.
  - **On a canvas:** an image's card shows the picture.
  - **A post's screenshot:** a social media post saved from its link can be given a screenshot instead of a PDF: open it and drop the image (JPG, PNG or WebP) on its attach area.
  - **Download → with annotations** in the library gives an image with marks as a PDF with the picture and your marks.
- **Paste a text** (an interview, field notes, a document): fill in its details and paste the text, and Qipu turns it into a **PDF** in your Qipu folder, named like your other PDFs. It is made on your own computer, and stays in your Qipu library and your Drive. From then on it is a PDF like any other: highlight it, annotate it, search it, cite it with page numbers, download it annotated. The PDF has your title, author or interviewee alias and date at the top, numbered pages, and keeps your paragraphs and line breaks; Markdown such as `# heading`, `**bold**`, `*italics*`, lists (`- `) and quotes (`> `) is shown formatted. Texts pasted before this change stay as they were, in the text view.
- When a PDF arrives, Qipu **reads it** in your browser or computer: the text of every page (so you can search it), and any DOI or ISBN in it.
- **For bibliography only,** Qipu looks up the details from that DOI, ISBN or title and shows you a form to check them before saving. Check them: citations and file names are built from them.
- At the bottom of that window, **Save** saves the PDF and closes the window (with several PDFs, it goes to the next one first). If you leave before saving them all (**Cancel**, **×** or a click outside), Qipu asks: **Keep, complete later** leaves them in your library to finish with ⋯ → Edit details; **Remove them** takes them out of your library, and their copies in your Qipu folder go to your Drive's trash.
- **A reference without a PDF:** choose **+ Add → Bibliography → Add by hand**. In the window that opens, type or paste a **DOI, ISBN or link** in the box at the top and press **Search** (or Enter): Qipu looks up the details and fills in the form below, for you to check and save. A small label says what Qipu recognised (DOI, ISBN, ISSN, Link…). Only the DOI or ISBN is sent to the public catalogues.
  - A link to an article page usually contains its DOI, and Qipu uses it. For any other web page, the link is put in the form and you complete the rest (Qipu's browser extension, below, does read the page). If the page is already in your library, Qipu tells you, even when the link is written a little differently (with or without `www.` or `https`, a final `/`, or tracking bits like `?utm_source=…`).
  - An **ISSN** identifies a journal, not an article or a book: type the article's DOI or the book's ISBN instead.
  - If nothing is found (or you are offline), the form keeps what you typed; complete the rest by hand.
  - If the reference is **already in your library**, Qipu says so and offers to open it or add it anyway.
  - **Without a DOI or ISBN,** leave the box empty and write the details in the form. Once there is a title, **Search by the title** looks for it online (only the title is sent) and lists what it finds: click **Use** on the right one, if it is there.
  - It is the same online and in the desktop version; looking details up needs an internet connection.
- **From the browser, with Qipu's extension** (first version, being tried; for Chrome, Edge and Brave, with the online version): on an article's page, press Qipu's button next to the address bar. Qipu reads the details the page gives (title, authors, year, journal, DOI…), completed from the public catalogues when there is a DOI or ISBN. The window shows only the title, authors and year: open **See details** to check or correct everything, and to choose a project and tags (you can also do that right after adding it). Then press **Add**.
  - If Qipu isn't open, it opens in a tab behind the page you are reading and saves the reference by itself. If it asks you to sign in, do it: nothing is lost meanwhile. The number on the button says how many are waiting.
  - If the work is **already in your library** or in the trash, it says so first and offers to open it or restore it; you can still add it as a new entry. **Undo** sends what you just saved to Qipu's trash.
  - If the page doesn't say what work it is, its title and link are filled in and you complete the rest.
  - **It saves the PDF too** when the page offers one and your access allows it (your university's, for example): it is attached in Qipu and copied to your Drive. The first time, it asks for the browser's permission to fetch files from the journals' sites; the browser words it as access to all websites, but Qipu uses it only for what you save. If you choose *Only references*, they are saved without their PDF; to change it, press Qipu's button on a page of Google Scholar results, then **Fetch PDFs…**.
  - If the site doesn't give the PDF, Qipu says what it answered. Open the article's own page, or its PDF, and press Qipu's button there: some sites only answer their visitors, not a list of results. If the PDF downloads instead of opening, add it with **Attach PDF** (below).
  - **When there is a PDF**, on an article's page or open in the browser, you choose: **Add with PDF**, **Add without PDF**, or **Add the PDF to an item you have…**. If Qipu sees that the work is already in your library without its PDF, it suggests **Add its PDF** first; if it doesn't notice, find it yourself with that last button, by title, author or year. A reference that already has its file can't be chosen: nothing is replaced. A PDF seldom says what it is, so when Qipu isn't sure it asks you to check the details.
  - **A small green arrow** on Qipu's button means that the page seems to have a PDF to save. It is a hint: some sites have one and don't show the arrow, and sometimes the PDF needs a subscription. The browser itself decides when to show it: Qipu isn't told which pages you visit.
  - The extension only reads a page when you press its button there, except the lists of Google Scholar, SciELO, Redalyc, Dialnet and JSTOR, where it puts its buttons by itself. It saves only what you press, and has no access to your Google Drive.
  - **On Google Scholar**, each result has a **+ Qipu** button on the right: one click saves it. The button says how things stand: **✓** it is in your library (a click opens it; *PDF* means it has its PDF), **!** it is saved but its details need a look, **↺** it is in Qipu's trash (a click restores it), **…** it is waiting for Qipu to open.
  - **On other lists**, the **+ Qipu** button goes under each title. On SciELO, Redalyc, Dialnet and JSTOR it is there by itself. On a journal's issue, a university repository or another site's search, press Qipu's toolbar button and the buttons appear; if the page isn't really a list, press **Save the page itself** in the small window. If a list gets no buttons, open the article and save it from there.
  - After saving, a small card at the bottom left lets you choose a project and tags, undo, or open it in Qipu. Qipu takes the details from the public catalogues when title, author and year agree; otherwise from what the list shows, which may shorten names and may have mistakes: that is the **!**.
- Files are renamed `Surname_Year.pdf` in your folder.
- If you add **the same PDF twice**, Qipu notices and offers to open the one you already have.
- **Attach a PDF later** to a reference that has none (one added by DOI, ISBN or by hand, or imported without its file): open it and **drop the PDF** on the area on its page, click it to **choose it from your computer**, or **Choose from Google Drive**. You can also use **Attach PDF…** in the row's ⋯ menu or in the Info panel, or simply **drop the PDF on the reference's row** in the library. The PDF goes to your Qipu folder, named after the reference (`Surname_Year.pdf`), is read for search, and any highlights already in it are offered with the colour choice. The reference keeps everything: its details, citekey, tags, projects, notes and citations; its page becomes the reader.
  - If the PDF's DOI or ISBN is not the reference's, Qipu says *This PDF seems to be another work*; if the same PDF is already another item, it says so and offers to open it. You can **Attach anyway** or **Cancel**.
  - The original file is not changed: Qipu copies it into its folder. It works the same online and in the desktop version.

## Reading and highlighting

- **Highlight:** select text and press a key from **1 to 5** (or click a color dot). Each number is a color.
- **Name your colors** ("1 = key argument", "2 = disagreement"…) from *Edit colors*: they become a light way of coding what you read. Changing a color changes every highlight that uses it.
- **Continue a highlight** on another line or page: it becomes one quote, joined with "(…)".
- **Shapes and pen** (square, circle, star, freehand) and **comments** on the page are in the toolbar. **⌘Z** (Ctrl+Z) undoes.
- **Click a highlight** (or its **⋯** in the *Annotations* tab) to change its color, tag it, copy it with its citation, make a note from it or delete it.
- **Several highlights at once:** tick them in the *Annotations* tab (the box at the start of the bar ticks every one shown, after the search and color filter) and use the three buttons in the bar under the color filters (their names show when you hover over them): the pencil, **Create**, makes a **note** or a **canvas** from them; the tag, **Add tag**; and the bin, **Delete**. Deleting highlights asks you once.
- **Page numbers:** citations use the **printed** page ("p. 17"), not the PDF's page number. If they don’t match, click the page number in the reader and say which printed page the PDF starts on.
- **Where you left off:** reopening a PDF takes you back to the page you were on, and a pasted text or Google Doc to where you had scrolled. It is remembered on each computer or browser separately (online, clearing the browser's data forgets it). Opening a highlight, a search result or a citation goes to that place instead.
- **The right panel** opens on *Info* (always the first tab, here and in notes and canvases; a matrix has only *Info*); *Annotations* and *Search* are next to it. Info ends with **Citations** and **Creations**: your notes on the text, then the canvases and matrices it is in, with **+ New note** to write another. Long lists show the first ones; click **more** to see them all. In the library, selecting a note shows the start of its text there, in a tinted box; open the note to edit it.
- **Highlights made elsewhere** (Acrobat, Preview, Zotero…) are found when you add the PDF (uploading it, importing it with your library, or attaching it to a reference): Qipu says how many there are and lets you choose their colors before bringing them in. This happens only then: *Process* reads a PDF's text again but does not bring its highlights in. The PDF itself is never changed.
- **Download annotated PDF** gives you a copy with all your highlights as standard PDF annotations. The original is never touched.

## Notes

- A note is **Markdown** that reads as formatted text: the symbols hide except on the line you are writing.
- **Lists:** start a line with `- ` or `1. ` (or use the buttons). A long item that wraps onto more lines stays lined up under its own text, nested levels too; the Markdown itself doesn't change.
- Type `#` to add a **tag** (`#andes/ayni`) and `[[` to **link** to another note. Renaming a note updates every link to it.
- **Drop a PDF into a note** and it is added to your library first, with the usual details form; once you save, its citation (`[@key]`) appears where you dropped it. A note never keeps a copy of a file: everything lives in your library.
- **Make a note from highlights:** tick them in the *Annotations* tab, click the pencil (*Create*) and choose **Note**, or click one and choose *Make note*: each quote arrives with its citation, linked to its place in the text.
- **Export** a note to **Word** or **Google Docs** (with citations and reference list), or download its Markdown.

## Citing while you write

- Type `@` in a note (or use the @ button) and search by author, title or key. **Enter** inserts the citation; for a highlight, it inserts the quote with its citation. **Shift+Enter** inserts the work's **full reference**, as in a reference list (handy for a syllabus or a reading list); for a highlight, it inserts only the citation.
- Citations are written in Pandoc's standard form, `[@mauss1925, p. 81]`, so your `.md` files also work in Pandoc, Quarto, Zettlr and Obsidian. In Qipu they read in your style: "(Mauss, 1925, p. 81)".
- Click a citation to see the full reference, change the page, open the text at that place, or change how it reads: **(Mauss, 1925)**, **Mauss (1925)**, **(1925)** or the **Full reference**. A full reference is saved as `[@mauss1925]{.full}`; other apps read it as an ordinary citation. When you export, it appears in full in the text, and the work is also in the reference list.
- Choose your **citation style** in *Settings → Citations*: APA, Chicago, MLA, Harvard, AAA, or any other style as a `.csl` file. Citations follow the language you choose in *Settings → Language* (Spanish, English or Portuguese): “y”, “and” or “e”, “personal communication” and so on.
- **Check citations** (the button above a note's text) finds citations you wrote by hand or in another app: author and year such as *(Mauss 1925: 12)* or *Mauss (1925)*, several works or years together, *Ibid.*, full references in footnotes or lists, and DOIs. A window shows your note with each one highlighted, and a card for each on the right. **Green** is ready; **yellow** needs you to choose or confirm (several items fit, the name may be a place, or it points to the citation before); **red** is not in your library. Click a card or a highlight to change the item or the page; **×** removes it from the list. To add one it missed, or to stretch or narrow a highlight, select the text and press **Mark as citation**. **Apply** turns the green ones into Qipu citations, which follow your citation style; yellow and red stay as you wrote them, and ⌘Z undoes it all at once. For a work that is not in your library, **Add to library** opens the new reference form filled with what the note says and looks it up in public catalogues: the DOI or ISBN if there is one, otherwise the title. Nothing else from your note is sent. A bare author and year may not be enough to find the work.

## Matrices

A matrix shows a theme across your sources: **one row per source** and **one column per search** (words, highlight tags, or both). Each cell holds the matching highlights, each opening the text at its place. It updates by itself: tag a new highlight and it appears. Empty cells stay visible, because absence is also data.

Make one from a library search (the pencil above the list → **Matrix**; tick sources first to make them the rows) or from **+ Add → Creations → Matrix**.

- **Which sources are rows:** click **Edit rows** in the first column's heading. It has the library's filters (kinds, project, tags, years…), the sources you added by hand and the ones you took out. The rows keep following these filters: a new source that passes them appears by itself.
- **Columns:** click a column's heading to change its words or tags, move it or remove it; **+ column** adds one. With several tags, choose **any of them** or **all at once** (where codes overlap).
- **Cells show** *Annotations only* or *Annotations + text*: the switch at the start of the toolbar is for the whole matrix, and a column can choose its own way (in its heading). A column with tags keeps to annotations.
- The title and properties stay in place when you scroll the table sideways.

## Canvases

A canvas is a board for thinking with space: **cards** of text joined by **arrows**. Use it to map concepts, sketch the structure of a chapter, or lay out how your sources relate.

- Make one from **+ Add → Creations → Canvas**, or from a text's highlights: tick them in the reader's *Annotations* tab, click the pencil (*Create*) and choose **Canvas**. The new canvas has the text's card at the top and a card for each highlight below it, in reading order, ready to arrange.
- **Double-click** anywhere on the board to add something there: **free text** (words on the board, without a card around them), a **text card**, or something **from your library** (search it and click it). **+ Card** adds a text card straight away. Write in Markdown. Double-click a card (or choose it and press **Enter**) to write in it again; **Escape** finishes.
- **Arrows:** drag from the dot on a card's edge to another card. Let go on empty space and a new card appears at the end of the arrow. Double-click an arrow to give it a **label**.
- Drag cards to move them and their corners to resize them. Scroll to move around the board; pinch (or ⌘/Ctrl + scroll) and the zoom buttons zoom in and out.
- Choose a card or an arrow and press **Delete** (or its ×) to remove it; **Undo** brings it back.
- The library search finds the words written on cards.
- It is saved as a **`.canvas`** file in `Notes/` ([JSON Canvas](https://jsoncanvas.org), the open format Obsidian uses), so Obsidian opens it too. *Download*, in the right panel, gives the same file.
- **Your library on the board:** double-click the board and choose **From your library**. Type to search titles, authors and the text of your highlights; **›** shows an item's highlights. Click one to put it where you double-clicked. A check shows what is on the board already.
- The right panel has **Info** and **Search**. Search finds words on the cards (and the titles and authors of items); click a result, or press Enter, to show its card.
- A **highlight card** shows the highlight in its color, with "Author Year, p. N", and always as it is now: change the highlight in the reader and the card follows. **Double-click** a card to open the reference, source or note, or the text at that highlight; the browser's Back button returns to the canvas.
- A reference, source or note on a canvas lists it in its **Info**, under *Creations* (*Mentioned in*, for a note).
- In the `.canvas` file, a highlight card holds the quote and its citation (`[@key, p. 12]`), and a reference card points to its `@citekey.md` file, so Obsidian shows them too.
- Cards for references, sources and notes are kept short: icon, type, title, author and year, tinted in their kind's color. They keep their size and color. Highlight cards show the whole quote; a long one shows its start and **Show all**.
- **Groups:** choose some cards (**Shift**-click adds one more, or Shift + drag a box around them) and click **Group**: a frame goes around them; type its name. Dragging the group moves the cards inside it. With nothing chosen, **Group** makes an empty one. Deleting a group leaves its cards.
- **Colors:** choose a text card, free text, a group or an arrow and click the palette in its small toolbar. Highlight cards keep their highlight's color.
- **Arrowheads:** a chosen arrow has a button that goes from one way to both ways to none.
- **Web links:** **paste** an address on the board and it becomes a text card with the link, which you click to open the page in a new tab (as a link in a Google Doc). You can also write a link in any text card. If that page is already in your library, Qipu says so and offers **Use its card**, to show the library item instead. Pasting any other text makes a text card. (Link cards made in Obsidian show up as text cards with their link.)
- **Drop a file on the board** (a PDF) and it is added to your library first, with the usual details form; once you save, its card appears where you dropped it.

## Organizing: tags, projects and keywords

- **Projects** are what you are working on (a thesis chapter, an article, a course). They are folders that can hold subprojects, and an item can be in several projects at once.
- **Tags** are what things are about (themes, concepts, places, people). They can be nested with `/` (`andes/ayni`), each has a color, and highlights have their own tags too.
- **Keywords** belong to the document itself (from the publisher or the PDF), not to you. They are searchable, and one click turns a keyword into a tag.

**Drag and drop** (with a mouse or trackpad): drag a tag onto items in the list to tag them; drag items onto a tag or project in the left panel; drag a project or tag onto another to put it inside; drag items to the trash. Hold **⌥ Option** (Alt) while dropping into a project to *move* items out of the project you are looking at. Every drop can be undone.

## Searching

- **Choose what to search in**, next to the search box:
  - **Details** (the default): titles, authors, citekeys, keywords and comments.
  - **Text**: the details and the text inside: every PDF page, notes and pasted texts.
  - **Annotations**: only your highlights, comments and shapes. With no words, it lists all of them (or those with the tags you choose).
  - **All**: details, text and annotations.
- **Typing** in the search box filters by title and author as you type (not when searching Annotations). **Enter** searches in what you chose. Each result shows its passages under it; click one to open the text right there.
- Accents and capitals don't matter. Use `"exact phrase"`, `deud*` for any ending, `;` between alternatives, and `-word` to leave a word out.
- The **filters** narrow which items to look in (kinds, projects, author, tags, years, with or without a PDF or annotations). You can choose several tags: **any of them** or **all at once**.
- **Tags choose what they are on:** searching Details or Text, they choose items (by the tags you gave the items); searching Annotations, they choose annotations (by the annotations' own tags); searching All, both. For example: choose *Annotations* and the tag *debt* to see every passage you coded as debt. *Without the tags* leaves out the items and the annotations that have them.

## Jump to anything

Press **⌘O** (Ctrl+O on Windows and Linux) on any screen, even while writing a note, to open **Jump to**:

- With nothing typed, it lists the **items you opened last**, so going back to a text is two keys.
- Type part of a **title, author or citekey** (accents and capitals don't matter) to find any item; matching **projects** and **tags** show the library filtered by them.
- It also runs a few **actions**: new note, matrix or canvas, add a source or bibliography, import a library, Settings and Trash.
- **↑ ↓** to move, **Enter** to open, **⌘Enter** (Ctrl+Enter) to open in a new browser tab, **Escape** to close and return to what you were doing.

Inside a note, **⌘K** still makes a link. In the online version ⌘O replaces the browser's "Open file" while Qipu is in front; the desktop version works the same way.

## Where your files live

Online, in your Google Drive folder (desktop: in a folder on your computer):

- the **PDFs**, renamed `Surname_Year.pdf`;
- `Notes/`: every note as a Markdown file (a canvas as a `.canvas` file);
- `References/`: a Markdown file per reference or source with its highlights and comments;
- `plaintext/`: the text of each PDF;
- `library.json`: the whole library as CSL-JSON;
- `Backup (browser)/`: daily backups;
- `Sync/`: what each of your devices gives the others (two files each; leave them there);
- `Exports/` and `Trash/`.

Online, you can move files to other folders inside Drive: Qipu finds them by an invisible label. Delete things from Qipu's trash, not directly in Drive.

If Qipu says it has **no access to your Drive files**, go to *Settings → Sync*, click **Connect Drive**, and on Google's screen **tick the box for Drive files**. Qipu only sees the files it creates or that you pick, never the rest of your Drive.

Your **library** itself (details, highlights, notes, tags, projects and the text of your PDFs) is kept **in the browser you use**, not on Qipu's servers, and is the same on all your devices (below). At the bottom of the left panel, Qipu tells you whether your work is also in Drive:

- **Everything is in Drive:** all is well.
- **Saving your last changes to Drive…:** your work is saved in the browser, and reaches Drive in a few seconds.
- **Bringing what you did on iPhone…:** something you did on another device is arriving.
- A **red box:** Drive is disconnected (Google asks for this now and then), there is no folder, or saving failed. You can keep working, but your new work is only in this browser until you click the button in the box. If the left panel is hidden, a red dot appears on the button that opens it.

When you **sign out**, Qipu first saves what is missing, and then asks what to do with the library in this browser: **keep it** (it will be there when you come back) or **erase it**, for shared or borrowed computers. Your Drive is never touched, and an erased library comes back from it when you sign in again.

## The same library on all your devices

Online, open Qipu with the same account on another computer or phone, and your library comes by itself. From then on, what you do on one reaches the others through your Drive.

- **When:** each change is sent a few seconds after you make it, and Qipu looks for the others' changes when you open it, when you come back to it, and once a minute while it is on screen. While you are typing, what arrives waits for a pause. To do it at once: *Settings → Sync → Sync now*. Before closing one device, give it about half a minute.
- **Without a connection** you can keep working. Everything is put together when the connection is back. While Qipu opens you see only its name. If it can't check your account, it says *No connection* and opens by itself as soon as it can.
- **Different changes are combined:** a highlight here and a tag there both stay. If you changed the same detail on both, the later change stays.
- **The same note written on both** before they could meet: Qipu keeps both versions and tells you. The later one stays in the note, and the other is next to it with the name of its device: *Kula (iPhone)*. Click **Compare** to see them side by side, with what differs marked. Keep one, keep the other, keep both as separate notes, or tick the passages you want and combine them in one note. What you don't keep goes to Qipu's trash, and **Undo** brings it back. A canvas or a matrix can't be combined: keep one or both.
- **What you delete for good** is deleted everywhere, unless you were working on it on another device without knowing: then it stays.
- **To search inside your PDFs**, their text has to be on the device. On a computer, the text of all of them comes by itself, in the background. On a phone or a tablet, the text of each PDF comes when you open it there: when you search in *Text* or *All*, Qipu says how many it is looking in, and a button brings the text of the others.
- **Your devices** are listed in *Settings → Sync*, with when each one last synced. There you can give this one a name, and **remove** one you no longer use: what you did on it stays in your library, and it comes back to the list if you use Qipu there again.
- **What stays on each device:** earlier versions of notes, citations found between texts, the language and the theme.
- The first time two libraries that already have things join, Qipu makes a **backup** of each one first.
- Use **the same Qipu address** on all of them. If one says that another has a **newer version**, reload the page.

## Backups and moving your library

- Every day Qipu saves a **backup** in `Backup (browser)/`, and brings it up to date every few minutes while you work: the whole library (`qipu.json`), plus `library.json` and `library.bib`. The newest 14 are kept. You can also choose *Back up now* in *Settings → Sync*.
- **Restore** brings back what is missing from a backup, without changing anything that is already there. Backups don't include earlier versions of notes, the citations found between texts, or the text of your PDFs (select them and choose *Process* to search inside them again).
- A backup is also how you will **move a library** between the online and the desktop version.

## On your phone

Open Qipu in your phone's browser, at the same address, and it takes the phone's shape: a bar at the bottom with three icons: **Library** (the stacked pages), **Add** (**+**) and **Browse** (the folder: your projects, your tags and the trash). It is made for reading, searching and writing things down away from your desk.

- **Your library, on a new phone.** Sign in with the same account and your library comes by itself. If it doesn't, open Qipu on your computer, wait until it says *Everything is in Drive*, and come back to the phone.

> What you do on the phone reaches the computer, and the other way round: see *The same library on all your devices*.

- **Read.** Move the page with one finger and zoom with two. At the bottom, the page icon (**Page**) shows the PDF as it is, and **T** (**Text**) shows the same words at a comfortable size; **Aa** makes them larger or smaller. It isn't there for images or scans without text.
- **Highlight.** Hold your finger on a word, stretch the selection and tap a color. It works the same in **Page** and in **Text**, and the highlight shows in both. From the same place you can copy the passage with its citation (the two sheets), or comment on it (the speech bubble). Tap a highlight to change it, tag it or make a note from it.
- **Comment.** Tap the speech bubble, then the place on the page. Comments show in **Page** and in the list of annotations (the highlighter), not in **Text**.
- **Write.** The buttons for headings, bold, lists, citations, tags and links are above the keyboard. The camera button puts a photo in the note. While you write, the top bar hides to leave more room for the text; close the keyboard to bring it back. If the note can't be saved, it stays and tells you.
- **Take a photo.** With **+ → Take a photo**, a page, a sign or an object is saved as an image, among your sources.
- **Details.** **⋯** beside a text in the list, or **ⓘ** at the bottom right when it is open.
- **Settings.** Your picture, at the top right, in the library and in any open text.
- **Matrices and canvases** can be looked at but not changed. A matrix shows one column at a time; on a canvas, tap a card to open its text. To start or change them, or to import a library, use a computer.

## Settings

Click your picture and name at the bottom of the left panel. Settings has: **Account** (sign out), **Language** (Español, English or Português), **Theme** (**Light**, **Dark** or **System**, which follows your computer; remembered on each device), **Sync** (your Drive folder and backups), **Citations** (your citation style), **Keyboard shortcuts**, and **Help and suggestions** (the tour, this guide and a form to write to us).

## Keyboard shortcuts

- **1–5:** highlight the selected text with that color.
- **⌘Z** (Ctrl+Z): undo in the reader.
- **⌘O** (Ctrl+O): jump to any item, project, tag or action.
- **⌘F** (Ctrl+F): search inside the open PDF, note or canvas (in an image, its annotations). **Enter** goes to the next match; in a note, **Escape** goes back to the text.
- **⌃⌘S** (Ctrl+Alt+S): show or hide the left panel.
- **⌃⌘I** (Ctrl+Alt+I): show or hide the right panel.
- **Enter** in the search box: search in what you chose (Details, Text, Annotations or All).
- In the **@** search of a note: **Enter** inserts the citation, **Shift+Enter** the full reference.
- **Escape:** close a window or menu.

## Good practices

- **Projects for what you are doing, tags for what it is about.** A text can serve several chapters; it is still about the same things.
- **Keep few tags, and nest them.** Agree with yourself on a form (singular, lowercase, one language) so the same idea doesn't end up under three names.
- **Give your colors a meaning and keep it** across every text you read. Write the meaning as the color's name.
- **Check the details when you add a reference.** The author and year make its key, its file name and every citation of it.
- **Set the printed page** when a PDF's numbering doesn't match, before you start highlighting, so every quote cites the right page.
- **Use aliases in interviews and fieldnotes**, never real names. Sources stay private, but your notes and exports may travel.
- **Cite as you write** with `@`: your notes then export to Word or Google Docs with their reference list already made.
- **One idea per note, linked with `[[ ]]`**: small notes are easier to find, reuse and recombine than long ones.
- **Make a backup before big changes** (an import, a restore, a big reorganization).

## Help and suggestions

Found a problem, or have an idea? Write to us from *Settings → Help and suggestions*. Name and email are optional.
