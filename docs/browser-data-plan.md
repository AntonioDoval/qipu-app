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

In later steps (4), Drive becomes the full copy, from which a library can be rebuilt:

| In Drive | Holds |
|---|---|
| PDFs, images, `.txt` copies | As now. The search index is rebuilt from the `.txt` copies |
| Notes `.md`, canvases `.canvas` | The original of each note |
| One small file of data per item | Details, tags, projects, links, annotations, comments (open JSON) |
| `Backup/` | Dated backups, as now |

One file per item, rather than one for the whole library, so that two computers rarely change the same file.

## Steps

Each ends with something to try. Stop or change course at any of them.

0. **Speed test** (built). `npm run speed-test`, below.
1. **The whole app on the browser's database** (built 2026-12-23; not yet tried by the user). It includes what were steps 2 and 3 (notes, annotations, comments, matrices, canvases, citations), since the data layer is shared.
2. **Online for the user to try** (under way, first on an older Windows laptop; the Mac, with Safari, later): the branch turned on in Netlify and its address allowed in Supabase and Google sign-in, the current library cleared, the Paperpile library imported.
3. **What is not in Drive yet:** a visible sign, also before signing out or closing (built 2026-12-23). Still to do: two computers changing the same note: ask which to keep, never lose either.
4. **A new computer:** everything rebuilt from Drive alone. The proof that nothing lives only in one browser.
5. **Light version** for phones, tablets and old computers: no text index (searching inside PDFs through Drive's own search, to be tested), some actions left for a computer, with a message. The **phone's screens are built** (2026-12-23, `docs/ui-spec.md` §10, *On a phone*); they still keep the whole library and its text index in the phone's browser, and a phone and a computer are not joined: the phone brings the library with Restore, and each keeps its own backup in Drive. The lighter data is still to do.
6. **Decision:** bring it to `main`, or turn the switch off on `develop` and restore a backup there.

## Risks to watch

- **Drive disconnected:** while the Google app is in testing the key expires every 7 days, and changes wait in the browser. The red box says so.
- **Safari** may erase a site's storage after about 7 days without a visit; any browser does when its data is cleared.
- **Old versions of notes:** today in Supabase. Drive keeps versions of files for a limited time; to decide.
- **Until step 4, the work lives in one browser**, plus the backups and the copies in Drive. On a shared computer, erase it when signing out.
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
