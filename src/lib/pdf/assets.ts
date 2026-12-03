// Where pdf.js finds its helper files (copied into public/ by scripts/copy-pdf-worker.mjs).
// Needed for scanned books (JPEG 2000 / JBIG2 images), color profiles, standard fonts and CJK text.

export const PDF_WORKER = '/pdf.worker.min.mjs';

export const PDF_ASSETS = {
  wasmUrl: '/pdfjs/wasm/',
  iccUrl: '/pdfjs/iccs/',
  standardFontDataUrl: '/pdfjs/standard_fonts/',
  cMapUrl: '/pdfjs/cmaps/',
  cMapPacked: true,
} as const;
