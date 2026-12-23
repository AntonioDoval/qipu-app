# Library in the browser: plan of the trial

Branch `browser-data`, started 2026-12-23. **Status: speed test built; waiting for its results in Chrome and Safari on the user's Mac. The later steps are a proposal for the user to review; nothing of them is built.**

## Why

Today Supabase holds the full text of every PDF (fieldwork sources included), notes, annotations with their quotes, comments and all details. Each account can only read its own, but whoever administers the project can technically read everything. The trial keeps all of that in a database inside the browser, with **Google Drive as the permanent copy**. Supabase keeps only accounts, settings that say nothing about the research, and the encrypted Drive key.

What it does not solve: people still trust Google with their files, and trust the code Qipu publishes. The browser's database is not encrypted by Qipu.

## Rules while the trial lasts

1. `develop` and `main` keep working as they are. `develop` is merged into this branch now and then, never the other way unless the user explicitly says so.
2. **No migrations.** Supabase is used for sign-in and the Drive key only. The choice of Drive folder, kept in Supabase today, is kept in the browser here.
3. **Start empty, same Drive folder** (decided by the user 2026-12-23; replaces the separate folder and labels). The current library holds no real work, so it is not moved: the trial starts with an empty library, filled from the Paperpile export and the PDFs in Drive. It uses the same Qipu folder and the same hidden labels.
   - The current library is removed **only when step 1 can be used**: Settings → Sync → *Clear all data*, then *Empty trash* (clearing alone leaves the text in Supabase and the files in Qipu's trash folder, and leftover labelled PDFs would count as already added when importing).
   - After that, only one version may hold a library: both write `library.json` in the same folder. An empty current app writes no `library.json` or copies, but it does add a daily backup and drops the oldest, so the trial keeps its backups in a folder of its own.
   - **Way back:** the trial writes its backups in the current `qipu.json` format, so if it fails the current app can bring the work back with *Restore*. To be tested in every step.
4. **Netlify:** this branch does not build (`netlify.toml`) until there is something to try online. Then: turn on the branch in Netlify, and allow its address in Supabase and Google sign-in.
5. Bibliography only, or invented material, until the trial is accepted.

## How it works

- A third version of the data layer (`QipuData`, `src/data/repository.ts`), beside Supabase and the in-memory sample. The screens do not change.
- **SQLite** in the browser (`@sqlite.org/sqlite-wasm`), saved on disk in the browser's private storage (OPFS), running in a worker so the screen never freezes. Text search with its FTS5 index (accents ignored, as now). The desktop version can use the same tables.
- **Several tabs:** this kind of storage can be open in one tab at a time, and people do open several items at once. One tab must own the database and answer for the others. To solve in step 1.
- Every change is saved in the browser at once, then sent to Drive. A visible sign says when something is **not in Drive yet**, also before signing out or closing.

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
1. **Library and search.** Empty library; import from Paperpile and PDFs from Drive, with details, tags and projects. Browse, read, filter and search. Several tabs. A backup the current app can restore.
2. **Notes**, saved to Drive as the original. Two computers changing the same note: ask which to keep, never lose either.
3. **Annotations, comments, matrices, canvases, citations.**
4. **A new computer:** everything rebuilt from Drive alone. The proof that nothing lives only in one browser. Clearing the browser's copy when signing out.
5. **Light version** for phones, tablets and old computers: no text index (searching inside PDFs through Drive's own search, to be tested), some actions left for a computer, with a message.
6. **Decision:** merge into `develop`, or restore a backup in the current app and drop the branch.

## Risks to watch

- **Drive disconnected:** while the Google app is in testing the key expires every 7 days, and changes wait in the browser.
- **Safari** may erase a site's storage after about 7 days without a visit; any browser does when its data is cleared.
- **Old versions of notes:** today in Supabase. Drive keeps versions of files for a limited time; to decide.
- **Support:** nobody can look at a person's data to fix a problem.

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
