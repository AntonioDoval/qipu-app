# Library in the browser: plan of the trial

Started 2026-12-23 on its own branch, `browser-data`; **on `develop` since the same day** (decided by the user). `main` keeps the library in Supabase. **Status: step 1 built (the app works with its library in the browser); online at https://develop--qipu-app.netlify.app and, for the friends who test, https://browser-data--qipu-app.netlify.app. Now: step 2, with the user. The warning about work that isn't in Drive, and erasing the library when signing out, are built (2026-12-23), so friends can test.**

## Why

Today Supabase holds the full text of every PDF (fieldwork sources included), notes, annotations with their quotes, comments and all details. Each account can only read its own, but whoever administers the project can technically read everything. The trial keeps all of that in a database inside the browser, with **Google Drive as the permanent copy**. Supabase keeps only accounts, settings that say nothing about the research, and the encrypted Drive key.

What it does not solve: whoever runs Qipu holds the encrypted Drive key and what opens it, so they could technically reach the Qipu files in a person's Drive, backups included (the privacy page says so since 2026-12-23; only a version without that key, like the desktop one, avoids it). People still trust Google with their files, and trust the code Qipu publishes. The browser's database is not encrypted by Qipu.

## Rules while the trial lasts

1. **`develop` runs the browser version; `main` stays as it is** (decided 2026-12-23; the trial began on a branch of its own, `browser-data`, which is now only **the address the friends use**, decided the same day: it is brought up to `develop` when a version is ready). Nothing goes to `main` unless the user explicitly says so. The version with Supabase must keep working with the switch off, for the way back.
2. **No migrations.** Supabase is used for sign-in and the Drive key only. The settings live in the browser here; only the choice of Drive folder is also written back to the account (since 2026-12-23), because a browser that lost its library needs it to find the backups. What the person has seen of the tour is kept in the account too (2026-12-23), in Supabase's own user record.
3. **Start empty, same Drive folder** (decided by the user 2026-12-23; replaces the separate folder and labels). The current library holds no real work, so it is not moved: the trial starts with an empty library, filled from the Paperpile export and the PDFs in Drive. It uses the same Qipu folder and the same hidden labels.
   - The current library is removed **only when step 1 can be used**: Settings → Sync → *Clear all data*, then *Empty trash* (clearing alone leaves the text in Supabase and the files in Qipu's trash folder, and leftover labelled PDFs would count as already added when importing).
   - After that, only one version may hold a library: both write `library.json` in the same folder. An empty current app writes no `library.json` or copies, but it does add a daily backup and drops the oldest, so the trial keeps its backups in a folder of its own.
   - **Way back:** the trial writes its backups in the current `qipu.json` format, so if it fails the current app can bring the work back with *Restore*. Tested automatically (below).
4. **Each address has its own library.** A browser keeps the library per web address, so one made at https://browser-data--qipu-app.netlify.app does not show at `develop`'s, nor the other way round (*Settings → Sync → Restore* brings it over from its backup in Drive). A person should use only one address, since both would write to the same Drive folder: the friends use `browser-data`'s, which must therefore stay online and not change.
5. Bibliography only, or invented material, until the trial is accepted.

## How it works

- **The same data layer, another database.** `src/data/supabase.ts` holds all the logic, Drive included. The trial gives it a stand-in for the Supabase client (`src/data/browser/client.ts`) that answers from SQLite in the browser. So every feature works at once, and what is added later works in both.
- **A switch:** `NEXT_PUBLIC_QIPU_LIBRARY=browser` (`src/lib/libraryMode.ts`). Without it, the library is in Supabase, as on `main` (plus a fix found here: the daily backup ran only after adding a PDF or opening Settings). `npm run dev:browser` turns it on; `netlify.toml` turns it on for `develop` only.
- **SQLite** (`@sqlite.org/sqlite-wasm`), saved on disk in the browser's private storage (OPFS), one database per account, running in a worker so the screen never freezes. Text search with its FTS5 index (accents ignored, as now). The desktop version can use the same tables.
- **Tables:** `src/data/browser/schema.ts` has a twin of each Supabase table. **When a migration changes a table the app uses, add its twin there.** What Postgres does with triggers and functions (citekeys, revisions, versions of notes, the project tree) is in `engine.ts`.
- **Several tabs:** one tab owns the database and answers the others; when it closes, another takes over, and what was waiting is sent again (never saved twice).
- **What still goes to Supabase:** signing in, the Drive key, Help and suggestions messages, and what was seen of the tour. The first time, the settings (Drive folder, colors, citation style) are read from there and copied to the browser.
- **Backups** go to `Backup (browser)/`, in the current format. Today's one is brought up to date every 3 minutes if something changed. A browser only updates a backup it made itself, and never saves an empty library by itself: if its data is erased, the good backups stay.
- **Is everything in Drive?** (built 2026-12-23; the user approved the mockups.) The database counts the changes that a backup has not taken yet (`drive_state` in `schema.ts`; earlier versions of notes, the text of PDFs and detected citations don't count, because backups don't hold them). `LibraryBackupProvider` saves them and `DriveStateLine`, at the bottom of the left panel, shows the result:
  - *Everything is in Drive* (always visible, grey) · *Saving your last changes to Drive…*;
  - a red box when Drive is disconnected, has no folder, or fails: since when the work is only in this browser, and a button to fix it. With the panel hidden, a red dot on its button. Closing the tab then makes the browser ask first.
- **Signing out** (built 2026-12-23): Qipu first saves what is missing. If it can't, it says what would stay only here, with *Connect and save* (it comes back to the same place after Google's screen) or *Sign out anyway*. If it can, it asks each time: **keep the library on this computer** (default) or **erase it**, offered only when everything is in Drive. Erasing removes the database, the recent PDFs and the small lists of what was read, in every tab; Drive is never touched. *Restore* brings the library back without earlier versions of notes, detected citations, answers about author names, or the text of PDFs (*Process* reads it again).
- **Privacy page:** the paragraphs that differ here are in `privacyBrowser` (messages); the rest are shared with the Supabase version.

| Checked by | What |
|---|---|
| The same tests as Supabase (`supabase.integration.test.ts`) | Both databases answer alike, and a trial backup is restored in the current app's data layer (against a real Postgres on GitHub) |
| `src/data/browser/browser.test.ts` | Tabs, nothing saved twice, search, rules of the database, what is not in Drive yet, erasing, opening a library made with the first version |
| By hand, in Chromium with a pretend Drive (2026-12-23) | Paperpile import, a PDF added and searched, a note, two tabs, closing the owner, reloading, backup, erasing the browser's data and restoring; Drive disconnected (box, dot, closing, signing out, connecting again) and erasing with two tabs open |

## One library on every device (decided 2026-12-26; all its steps built, to be tried on real devices)

The phone and the computer work on the same library, through Drive. **Chosen by the user: two files per device.** The options considered:

| Option | Why not |
|---|---|
| One shared file | Two devices saving at once erase each other's work: Drive seems to offer no dependable "save only if nobody changed it" |
| One full file per device | Nothing is erased, but every small edit sends the whole library (about 4 MB for 541 texts and 1,500 highlights, 38 MB for 3,000 texts and 20,000; made-up data), and one project can't be shared |
| One file per item (the earlier plan) | Hundreds of downloads on a new device, and two devices can still clash on an item |
| The library on Qipu's server (as on `main`) | Whoever runs Qipu can read the research |
| Encrypted changes through a server | The hardest to build; keys to look after. Kept in mind for shared projects |

**In Drive**, a `Sync/` folder inside the Qipu folder, with two files for each device. A device writes only its own and reads everyone's:

| File | Holds | Written |
|---|---|---|
| Recent changes | What was added, edited or deleted on that device, in order | Seconds after a change |
| Full library | Everything that device knows, deletions included | When the changes file gets long; then the changes file starts again (full library first, so nothing is missing in between) |

PDFs, `.md` notes, `library.json` and the dated backups stay as they are. Both files are open JSON.

**Rules**
- **Every change is recorded in one place**, the browser database's engine (`src/data/browser/engine.ts`), together with the change itself. How it is kept and combined is in `src/data/browser/changes.ts`: for each record, who wrote each field last and when, and which changes of each device it includes. A table or column added to `schema.ts` later must be looked at there (does it travel?).
- **Different things combine.** Two different fields of the same item do too, also a comment and a corrected year. If the same field changed in both, the later one stays.
- **Deleting for good** leaves a small mark, so it doesn't come back. If another device was working on it without knowing (a highlight in the text, a text added to the project or given the tag), it stays there with all it has, and returns to the first one.
- **Order doesn't rest on the clock alone:** each change carries a number higher than any the device has seen.
- **The text of a note changed in both places is never decided alone:** both versions are kept and the person chooses (step 3). Same for a canvas or a matrix. For a note, there is no second version when the text that stays has every line of the other.
- **The same tag, or the same file in Drive, added on both** becomes one. The same PDF uploaded separately on each is two files in Drive, and stays two items. When a citekey repeats, the first keeps it and the other gets a new ending, the same one on every device; the notes that cite it follow.
- **Receive first, then write.** A device brings the others' changes before it updates the `.md` copies and `library.json`, so one that was closed for weeks doesn't write old text over new.
- **Nothing changes under the cursor:** a change to the note being written waits, or is offered.
- **Not sent:** the text of PDFs and its index and page counts (step 5), earlier versions of notes, what was opened last, the language and the theme, and detected citations, with the ones confirmed or discarded by hand and the answers about author names. Each device has its own.
- **When:** on opening, on coming back to the tab, and about once a minute while Qipu is on screen.
- **Before a device joins** for the first time, a dated backup is made.
- **How changes travel is separate from how they are combined**, so a server could carry them later.
- Only in the browser version; the version with Supabase doesn't change, and there are no migrations in Supabase.

**In steps**
1. **Record the changes and deletions, and combine them** (built 2026-12-26). Nothing to see, and nothing is sent yet. What a library already had is recorded the first time it opens, by the date it was last changed. Tests (`changes.test.ts`): each rule by itself, and three pretend devices doing anything in any order, with their clocks up to an hour off, always the same library at the end and no word or highlight lost. A few of these made-up histories run with every check; for many more: `QIPU_SEEDS=100 QIPU_STEPS=200 npx vitest run src/data/browser/changes.test.ts --testTimeout 100000`.
2. **Send and receive** (built 2026-12-26; not yet tried with a real Drive, on a phone or in Safari). The first version to try on two devices. A note, canvas or matrix changed in both is kept twice: the later one stays, the other becomes a copy with its device's name, *Title (iPhone)*, and a message says so.
   - **How it travels:** `src/data/browser/sync.ts`, apart from Drive (`driveFolder.ts`) and from the screens. Each file's Drive label says which changes it holds, so one list request tells whether there is anything to read, and nothing else has to be remembered: files may be missing, repeated, broken or read twice. The recent changes start again from a new full library above 400,000 characters. A file from a newer Qipu is left alone, and the person is asked to reload (raise `CHANGES_VERSION` when an older Qipu could not read the changes well).
   - **When it runs:** `src/components/backup/DeviceSyncProvider.tsx`. Changes are sent about 5 seconds after they are made, at most every 15 seconds, once the `.md` files of the new notes are in Drive (so the other device finds them and doesn't make them again). What arrives waits for a pause of 2.5 seconds without typing or dragging.
   - **What is open** (note, canvas, matrix) is saved before combining and shown again after. In a note, what was typed meanwhile is put on top of what arrived; the cursor stays. A board or table is not mixed: the other one stays as a copy.
   - **The `.md` copies:** one that didn't change here but is different in Drive was written by another device, maybe in another language, and is left alone, so two devices don't write over each other forever.
   - **The backup before joining** is an extra one in `Backup (browser)/`, named *(before joining another device)*, only when the library has something in it. It counts among the 14 kept.
   - **A new device already fills itself** (this was step 5); *Bring the last backup* stays on an empty phone as a way out.
   - Tests: `sync.test.ts` (a made-up Drive with interruptions, lost answers, removed, broken and late files; for more, `QIPU_SEEDS=200 npx vitest run src/data/browser/sync.test.ts`), `deviceFiles.test.ts`, `mergeText.test.ts`.
3. **Choose between two versions of a note** (built 2026-12-26). The copy says whose version it holds (`metadata.otherVersionOf`, `otherVersionFrom`), and a notice on top of both opens the comparison (`src/components/note/CompareVersions.tsx`): side by side, one under the other on a phone, with what differs marked (`src/lib/compareTexts.ts`). *Keep this one*, *keep the other*, *keep both*, or, for a text, *combine what is ticked* (everything is ticked at first). What isn't kept goes to Qipu's trash, and *Undo* puts it all back (`src/data/otherVersion.ts`). When the other is kept, the note takes its words and the former ones go to the trash, so links to the note still work. A canvas or a matrix is not combined: its words are compared, and one or both are kept.
4. **Devices in Settings → Sync** (built 2026-12-26). Their names, when each last synced, *Sync now*. The first name is the kind of device (*Mac*, *iPhone*, *iPhone 2*); each one can change its own. The name and the time are labels on the device's files in Drive (`qipuName`, `qipuLast`), written at most once an hour when nothing changed. **Removing one** first reads what it left, writes this device's full library with it, and then sends its files to Drive's trash; if something of it can't be read, nothing is removed. A removed device that is used again comes back. The Drive line says *Bringing what you did on iPhone…*, and says *Everything is in Drive* once the other devices can read the last change, without waiting for the daily backup.
5. **A new device fills itself** from Drive (built with step 2), except for the text of PDFs. **A computer brings the text of all of them by itself**, in the background (`src/components/backup/useBringTexts.ts`); **a phone or a tablet, only that of the PDFs opened on it** (both decided 2026-12-26). It comes from the plain-text copy already in Drive (`src/lib/pdf/bringText.ts`); without one, opening the PDF or *Process* reads it. A search in *Text* or *All* says how many PDFs it looks in, with a button that brings the text of the others; a matrix with *Annotations + text* too.

**Shared projects (later, only an idea):** a folder of its own for each shared project, with the same two files per person and device, holding only that project. **To test first, with two Google accounts:** with the permission Qipu asks for (`drive.file`), each person's Qipu seems to see only the files it made or that person picked, so everyone would have to pick each other's files, and every new PDF. If so: a wider permission (Google may ask for a security review), or changes sent encrypted through a server. (From search results, 2026-12-26; Google's own pages not read.)

## Steps

Each ends with something to try. Stop or change course at any of them.

0. **Speed test** (built). `npm run speed-test`, below.
1. **The whole app on the browser's database** (built 2026-12-23; not yet tried by the user). It includes what were steps 2 and 3 (notes, annotations, comments, matrices, canvases, citations), since the data layer is shared.
2. **Online for the user to try** (under way, first on an older Windows laptop; the Mac, with Safari, later): the branch turned on in Netlify and its address allowed in Supabase and Google sign-in, the current library cleared, the Paperpile library imported.
3. **What is not in Drive yet:** a visible sign, also before signing out or closing (built 2026-12-23). Two devices changing the same note: in *One library on every device*, above.
4. **One library on every device** (decided 2026-12-26; above, in its own steps). It ends with a new computer or phone rebuilt from Drive alone: the proof that nothing lives only in one browser.
5. **Light version** for phones, tablets and old computers: no text index (searching inside PDFs through Drive's own search, to be tested), some actions left for a computer, with a message. The **phone's screens are built** (2026-12-23, `docs/ui-spec.md` §10, *On a phone*); they still keep the whole library in the phone's browser, joined with the computer's (above), and each keeps its own backup in Drive. The lighter data is still to do.
6. **Decision:** bring it to `main`, or turn the switch off on `develop` and restore a backup there.

## Risks to watch

- **Drive disconnected:** while the Google app is in testing the key expires every 7 days, and changes wait in the browser. The red box says so.
- **Safari** may erase a site's storage after about 7 days without a visit; any browser does when its data is cleared.
- **Old versions of notes:** today in Supabase. Drive keeps versions of files for a limited time; to decide.
- **The library is in each browser**, and in Drive (`Sync/`, the backups and the copies). On a shared computer, erase it when signing out.
- **What is deleted on one device is deleted on all**, *Clear all data* included. The daily backups are the way back.
- **Support:** the library is not on Qipu's servers, so nobody can look at it there to fix a problem.

## The speed test

`npm run speed-test`, then open `http://localhost:4777`. Made-up text only; it does not touch the library, Drive or Supabase, and it is not part of the app (`scripts/speed-test/`).

First results, 2026-12-23, Chromium on a Linux server (a Mac will differ; the time to download from Drive is not included):

| | 50 PDFs, 5,000 pages | 541 PDFs, 52,514 pages |
|---|---|---|
| Saving and indexing the text | 1.5 s | 19.8 s |
| Size on disk | 32 MB | 302 MB |
| Memory used by the database | 37 MB | 44 MB |
| Opening it again | 57 ms | 53 ms |
| Loading all items, notes and highlights | 6 ms | 51 ms |
| Ordinary word: list + first 100 passages | 13 ms | 32 ms |
| Very common word | 38 ms | 197 ms |
| Beginning of a word (`abc*`), the slowest | 160 ms | 1.4 s |
| Longest pause of the page while working | 18 ms | 19 ms |

Still to measure: Chrome and Safari on the user's Mac, and an older computer.
