// Entry point for screens: `getData()` gives the data layer for the signed-in user.
// Screens import from '@/data' only, never from Supabase or Google Drive directly.

import { createClient } from '@/lib/supabase/client';
import { BROWSER_LIBRARY } from '@/lib/libraryMode';
import { SAMPLE_MODE } from '@/lib/sampleMode';
import { openBrowserData } from './browser';
import { createMemoryData } from './memory';
import type { QipuData } from './repository';
import { createSupabaseData } from './supabase';

let instance: QipuData | null = null;

/** The data layer in the browser (one shared instance). Sample mode uses the in-memory library. */
export function getData(): QipuData {
  instance ??= SAMPLE_MODE ? createMemoryData() : BROWSER_LIBRARY ? openBrowserData() : createSupabaseData(createClient());
  return instance;
}

export type { QipuData } from './repository';
export * from './types';
export { DeviceNotReadError, type KnownDevice } from './browser/sync';
export { saveItemDetails, citekeyFits, type ItemDetailsInput, type SavedDetails } from './details';
export { storedFileIds, storedFileUrl, storedFolderUrl } from './links';
export { passagesInBatches, PASSAGE_BATCH } from './pageSearch';
export { attachStoredImage, attachStoredPdf, attachedImageName, attachedPdfName, canAttachImage, canAttachPdf, pdfMismatch, type PdfMismatch } from './attach';
