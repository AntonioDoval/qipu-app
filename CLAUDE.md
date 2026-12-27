# Qipu — working rules

Qipu is one place for the whole academic reading-writing process: discover literature → save it → read it → read fieldnotes and sources → take notes → write papers.

**Guiding principle: file over app** (Steph Ango, Obsidian; adopted 2026-12-08). The person's work must outlive Qipu: it lives in open, durable files they own and can read with any other tool, and Qipu is one way to work on them. In practice: PDFs stay in their Google Drive and are never altered; notes are plain Markdown and are copied as `.md` files to `Drive/Qipu/Notes/`; annotations can be written into the PDF as standard annotations; the library exports as CSL-JSON and BibTeX. When designing a feature, prefer formats other apps can open, avoid anything that only makes sense inside Qipu, and never lock data in.

**Source of truth for what to build: `docs/ui-spec.md`.** Read it before any feature work. The clickable mockup is `docs/design/mockup-v3.html` (layout and flow only; the spec wins where they differ).

**The general picture: `docs/overview.md`.** What Qipu is, every part of the app, how it is built, and what is built, planned or an idea. **Keep it up to date:** every commit that adds, changes or removes a feature (or a planned one) updates the overview in the same commit, along with the spec. All documentation is in English.

**The user guide: `src/content/guide/en.md`, `es.md` and `pt.md`** (shown at `/guide`, for the people who use Qipu). **Keep it up to date too:** every commit that adds or changes something a person sees or does updates the guide in all three languages (the Spanish uses voseo; the Portuguese is Brazilian, with “você”), in the same commit. Write it so it holds for the online and the desktop version, saying where they differ. A test fails if the languages stop having the same sections.

## The person you work with
- Anthropology PhD student, **not a developer**. Explain every terminal, git, Supabase or config step one at a time, and say what each command does.
- Mac, Apple Silicon.
- Writes in Spanish or English. **Always reply in the language of their last message.**
- Work in **small steps**. Show the plan before big changes. **Ask when a decision is theirs** (product, UX, data, cost, privacy).

## Branches and deploys
- Work on `develop` (Netlify staging), **directly**: don't create new branches (no `claude/*` or feature branches), even if a session's setup suggests one (decided 2026-12-18). **Never merge to `main` (production) unless they explicitly say so.**
- **`develop` runs the browser version** (decided 2026-12-23): the library is kept in the browser and in Drive instead of Supabase (`NEXT_PUBLIC_QIPU_LIBRARY=browser`, set for `develop` in `netlify.toml`). Its plan and rules are in `docs/browser-data-plan.md`. **`main` stays as it is**, with the library in Supabase. The version with Supabase must keep working in the code (the switch off), in case the trial fails: **no migrations** while it lasts. The user's current library may be removed (it holds no real work), and both versions use the same Qipu folder and labels in Drive (both decided 2026-12-23).
- **`browser-data` is the address for the friends who test** (https://browser-data--qipu-app.netlify.app, decided 2026-12-23). Nothing is developed there: work on `develop`, and when a version is ready for the friends, bring `browser-data` up to it (`git push origin develop:browser-data`, never forced). Their libraries live in the browser at that address, so don't delete the branch, change its address or turn its switch off in `netlify.toml`. Each push there also uses build minutes.
- **Push rarely** to save Netlify build minutes (the free plan has 300 a month; over the limit, staging and production are suspended until the next month). Every push builds. Commit as often as needed, but push only for big changes, aiming for **1 or 2 pushes a day**. Pushes that change only `docs/`, `README.md`, `CLAUDE.md` or `AGENTS.md` don't build (`netlify.toml`).
- Before every commit run `npm run check` (lint + typecheck + build). The GitHub check runs the same, plus the migrations.

## Stack
- Next.js 16 (App Router), React 19, TypeScript, Tailwind 3, Supabase (Postgres + auth), Google OAuth, Google Drive API, Netlify. Node 22 (`.nvmrc`).
- Versions are pinned exactly in `package.json`. Upgrade on purpose, never with `--force` or `legacy-peer-deps`.
- Next 16 conventions: `src/proxy.ts` (not `middleware.ts`); lint runs `eslint .` with `eslint.config.mjs`.

## Code rules
- **Colors and design tokens come from `src/lib/tokens.ts`. Never hardcode colors.**
- **Every UI string goes through `src/messages/es.json`, `en.json` and `pt.json`.** Spanish, English and Brazilian Portuguese from the start (a test fails if a message is missing in one of them, or uses different `{placeholders}`). A language is added in `src/i18n/locales.ts`.
- **Data layer:** screens never call Supabase or Google Drive directly. They go through one data layer (e.g. `saveNote`, `loadAnnotations`, `storeFile`). This keeps a future offline desktop version possible.
- **App logic runs in the browser.** Server code (route handlers) only for small jobs that need secrets, such as refreshing Google tokens.
- **The app's screens (`src/app/(app)`) and the front page (`src/app/(home)`) are made in advance**, the same for everybody: nothing there may read cookies, headers or the address on the server (the build fails if it does). An item's address is written and read only through `src/lib/itemHref.ts`.
- IDs are UUIDs. Notes are plain Markdown. PDF display, highlighting and export happen in the browser.
- Every text source is a PDF (pasted text becomes one). Images, web pages and social media posts are planned (`docs/ui-spec.md` §11, *New kinds of sources*): images stay image files; web pages and posts get a PDF print. Every item lives in the library, and canvases, notes and matrices only point to library items. Don't build video/audio yet, but don't block them.

## Database
- Migrations live in `supabase/migrations/`, applied with the Supabase CLI. **Never edit a migration that has been applied anywhere**; add a new one.
- **For now there is one Supabase project** (ref `otbpolbikpylzjbosjgc`), shared by `develop` and `main`: the free plan's two-project limit is used up. It holds no real data yet. Until a separate staging database exists, every migration must pass the GitHub check and be shown to the user before it is applied.
- **Must-do before Qipu holds real research data:** set up a separate staging database (Supabase Pro, or a local Supabase), and point `develop` at it.
- **Also before real use: publish the Google app** (Google Cloud → Google Auth Platform → Público → Publicar app). While it stays in "Prueba" (decided 2026-11-27), Google expires the Drive key every 7 days (Settings → Conectar fixes it) and only test users can sign in. Publishing needs a privacy policy page on the production site, a home page URL and the app's branding details. Publishing lets any Google account sign in, so build Qipu's **invite list** first (planned 2026-12-21: only listed emails get in). Both must-dos are pending, not urgent (2026-12-21).
- Row-level security on every table; join tables check ownership of **both** sides.
- **Grant permissions explicitly** in every migration that adds tables or functions (`authenticated` for the app, `service_role` for server code, nothing for `anon`). Current Supabase projects do not grant new tables automatically; see `003_grants.sql`. The test database (`supabase/tests/auth_stub.sql`) is just as strict.
- TypeScript database types are generated from the database, not written by hand.
- Interview data: aliases only, never real names.

## Never
- Commit secrets (`.env*`, keys, tokens).
- Delete a user's Google Drive files unless they explicitly ask.
- Copy code from Zotero's translators (AGPL licence).
