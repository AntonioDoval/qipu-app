# Qipu's browser extension

Saves the reference on the page you are reading, with its PDF when it can, to your Qipu library. What it does and why: `docs/ui-spec.md` §11, *Browser extension*.

## Build

```bash
npm run extension
```

makes the folder `extension/dist`, which works with staging (`develop--qipu-app.netlify.app`). For Qipu running on this computer (`npm run dev`), use `npm run extension -- --local`.

## Install by hand (Chrome, Edge, Brave)

1. Open `chrome://extensions`.
2. Turn on **Developer mode** (top right).
3. Press **Load unpacked** and choose the folder `extension/dist`. The browser reads it from there every time, so don't delete or move it.
4. Press the puzzle piece next to the address bar and pin **Qipu**.

After building a new version, press the round arrow on Qipu's card in `chrome://extensions`.

## How the pieces talk

window (`popup.tsx`) → background (`background.ts`: keeps each capture until Qipu confirms it) → script on Qipu's page (`bridge.ts`) → `src/components/extension/ExtensionBridge.tsx`, which saves it through the data layer.

The + Qipu buttons: `list.ts` runs by itself on Google Scholar (`sites/scholar.ts`) and the sites in `sites/known.json`, and on any other page when the window finds a list there (`sites/works.ts`, by the addresses of the articles). It asks the background in the same way. What each button says comes from what the extension keeps (`marks.ts`), so it also works with Qipu closed.

PDFs: `fetchPdf.ts` gets them (from inside the page, or with the browser's permission, `permission.ts`), `files.ts` keeps them until Qipu takes them, in parts, through `bridge.ts`.

The extension holds no Google or Supabase keys. What the two sides say to each other is in `src/lib/extension/protocol.ts`; when it changes, raise `EXTENSION_PROTOCOL` there.
