# Qipu

**One place for the whole academic reading and writing process:** discover literature, save it, read and annotate it together with your own fieldwork sources, take notes, and write.

Qipu brings together a reference manager, a PDF reader with highlights, and linked Markdown notes, matrices and canvases, in Spanish, English and Brazilian Portuguese. Your work lives in open files you own: PDFs stay in your Google Drive and are never altered, notes are Markdown files (canvases are JSON Canvas files, which Obsidian opens), and the library is backed up as CSL-JSON and BibTeX.

Status: early testing. Production is qipu.com.ar (`main`); staging is the `develop` branch, which is trying out the library kept in the browser (`docs/browser-data-plan.md`); invited friends test it at the address of the `browser-data` branch. Sign-in is limited to invited test users while the Google app is in testing mode.

## Documents
- **[docs/overview.md](docs/overview.md)**: start here. What Qipu is, every part of the app, how it is built, and what is built, planned or an idea.
- [docs/ui-spec.md](docs/ui-spec.md): the detailed rules for every screen, with the date of each decision.
- [src/content/guide/en.md](src/content/guide/en.md) (also `es.md`, `pt.md`): the user guide, shown in the app at `/guide`.
- [docs/setup-migrations.md](docs/setup-migrations.md): how database changes are applied.
- [CLAUDE.md](CLAUDE.md): the working rules for this project.

## Running it locally
Needs Node 22 (`.nvmrc`).

```bash
npm ci
npm run preview:sample   # the app with a sample library in memory, no accounts needed
npm run check            # lint, typecheck, tests and build
```

The real app needs a Supabase project and Google OAuth credentials (see `.env.example`).

## Credits
Citations are formatted with [citeproc-js](https://github.com/Juris-M/citeproc-js) (CPAL 1.0) and styles and locales from the [Citation Style Language](https://citationstyles.org/) project (CC BY-SA 3.0). Icons from [Tabler Icons](https://tabler.io/icons) (MIT). PDFs made from pasted texts use the [EB Garamond](https://github.com/octaviopardo/EBGaramond12) font (SIL Open Font License, `public/fonts/eb-garamond/OFL.txt`). The interface uses EB Garamond, [IBM Plex Mono](https://github.com/IBM/plex) (licences in `src/app/fonts/`) and [Asap and Asap Condensed](https://github.com/Omnibus-Type/Asap), all under the SIL Open Font License.
