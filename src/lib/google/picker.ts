'use client';

// Google's own folder picker, so the user can choose where the Qipu folder goes.
// With the drive.file permission, picking a folder here is what lets Qipu create its folder inside it.
// Needs NEXT_PUBLIC_GOOGLE_API_KEY (a browser key limited to the Picker API) and
// NEXT_PUBLIC_GOOGLE_APP_ID (the Google Cloud project number).

import { getDriveAccessToken } from './driveAuth';
import { SAMPLE_MODE } from '@/lib/sampleMode';
import { GOOGLE_DOC_MIME } from '@/data/drive';
import { localeTag } from '@/i18n/locales';

export interface PickerDoc { id: string; name: string; sizeBytes?: number; mimeType?: string }
interface PickerData { action: string; docs?: PickerDoc[] }
interface GooglePicker {
  picker: {
    DocsView: new (viewId: string) => {
      setSelectFolderEnabled(v: boolean): unknown;
      setIncludeFolders(v: boolean): unknown;
      setMimeTypes(m: string): unknown;
      setParent(id: string): unknown;
      setFileIds(ids: string): unknown;
      setMode(mode: string): unknown;
    };
    DocsViewMode: { LIST: string };
    PickerBuilder: new () => PickerBuilderApi;
    ViewId: { FOLDERS: string; DOCS: string };
    Feature: { MULTISELECT_ENABLED: string };
    Action: { PICKED: string; CANCEL: string };
  };
}
interface PickerBuilderApi {
  addView(view: unknown): PickerBuilderApi;
  setOAuthToken(t: string): PickerBuilderApi;
  setDeveloperKey(k: string): PickerBuilderApi;
  setAppId(id: string): PickerBuilderApi;
  setTitle(t: string): PickerBuilderApi;
  setLocale(l: string): PickerBuilderApi;
  setCallback(cb: (data: PickerData) => void): PickerBuilderApi;
  enableFeature(f: string): PickerBuilderApi;
  setMaxItems(n: number): PickerBuilderApi;
  build(): { setVisible(v: boolean): void };
}
declare global {
  interface Window {
    gapi?: { load(name: string, cb: () => void): void };
    google?: GooglePicker;
  }
}

export class PickerNotConfiguredError extends Error {
  constructor() {
    super('The Google folder picker is not configured yet (NEXT_PUBLIC_GOOGLE_API_KEY / NEXT_PUBLIC_GOOGLE_APP_ID).');
    this.name = 'PickerNotConfiguredError';
  }
}

let loading: Promise<void> | null = null;
function loadPicker(): Promise<void> {
  loading ??= new Promise<void>((resolve, reject) => {
    const done = () => window.gapi!.load('picker', () => resolve());
    if (window.gapi) return done();
    const script = document.createElement('script');
    script.src = 'https://apis.google.com/js/api.js';
    script.async = true;
    script.onload = done;
    script.onerror = () => {
      loading = null;
      reject(new Error('Could not load the Google folder picker.'));
    };
    document.head.append(script);
  });
  return loading;
}

/** Let the user pick a folder in their Drive. Resolves with it, or null if they cancel. */
export async function pickDriveFolder(options: { title: string; locale: string }): Promise<PickerDoc | null> {
  const apiKey = process.env.NEXT_PUBLIC_GOOGLE_API_KEY;
  const appId = process.env.NEXT_PUBLIC_GOOGLE_APP_ID;
  if (!apiKey || !appId) throw new PickerNotConfiguredError();
  const [token] = await Promise.all([getDriveAccessToken(), loadPicker()]);
  const g = window.google!;
  const view = new g.picker.DocsView(g.picker.ViewId.FOLDERS);
  view.setSelectFolderEnabled(true);
  view.setIncludeFolders(true);
  view.setMimeTypes('application/vnd.google-apps.folder');
  view.setParent('root');
  return new Promise((resolve) => {
    new g.picker.PickerBuilder()
      .addView(view)
      .setOAuthToken(token)
      .setDeveloperKey(apiKey)
      .setAppId(appId)
      .setTitle(options.title)
      .setLocale(localeTag(options.locale))
      .setCallback((data) => {
        if (data.action === g.picker.Action.PICKED && data.docs?.[0]) resolve({ id: data.docs[0].id, name: data.docs[0].name });
        else if (data.action === g.picker.Action.CANCEL) resolve(null);
      })
      .build()
      .setVisible(true);
  });
}

/**
 * Let the user pick PDFs in their Drive (several at once; folders can be opened), and with
 * `docs` also Google Docs (Qipu turns those into PDFs). Picking them is what gives Qipu access to
 * those files (drive.file permission). In the sample preview, the sample's Docs are offered.
 */
export async function pickDrivePdfs(options: { title: string; locale: string; docs?: boolean; single?: boolean }): Promise<PickerDoc[] | null> {
  if (SAMPLE_MODE && options.docs) {
    const { SAMPLE_GOOGLE_DOCS } = await import('@/data/sample');
    return SAMPLE_GOOGLE_DOCS.slice(0, options.single ? 1 : undefined).map((d) => ({ id: d.fileId, name: d.name, mimeType: GOOGLE_DOC_MIME }));
  }
  const mimeTypes = options.docs ? `application/pdf,${GOOGLE_DOC_MIME}` : 'application/pdf';
  const apiKey = process.env.NEXT_PUBLIC_GOOGLE_API_KEY;
  const appId = process.env.NEXT_PUBLIC_GOOGLE_APP_ID;
  if (!apiKey || !appId) throw new PickerNotConfiguredError();
  const [token] = await Promise.all([getDriveAccessToken(), loadPicker()]);
  const g = window.google!;
  // Browse folders (e.g. Paperpile/All Papers/A…), or search, and select many with Shift / Ctrl.
  const browse = new g.picker.DocsView(g.picker.ViewId.DOCS);
  browse.setIncludeFolders(true);
  browse.setSelectFolderEnabled(false);
  browse.setMimeTypes(mimeTypes);
  browse.setParent('root');
  // All PDFs in one flat list: fastest way to select a whole library.
  const all = new g.picker.DocsView(g.picker.ViewId.DOCS);
  all.setMimeTypes(mimeTypes);
  return new Promise((resolve) => {
    const builder = new g.picker.PickerBuilder().addView(browse).addView(all);
    // One file (Attach PDF), or many at once.
    (options.single ? builder.setMaxItems(1) : builder.enableFeature(g.picker.Feature.MULTISELECT_ENABLED).setMaxItems(1000))
      .setOAuthToken(token)
      .setDeveloperKey(apiKey)
      .setAppId(appId)
      .setTitle(options.title)
      .setLocale(localeTag(options.locale))
      .setCallback((data) => {
        if (data.action === g.picker.Action.PICKED) resolve(data.docs ?? []);
        else if (data.action === g.picker.Action.CANCEL) resolve(null);
      })
      .build()
      .setVisible(true);
  });
}

/**
 * Let the user pick Google Docs (several at once; folders can be opened). Picking them is what lets
 * Qipu read them (drive.file permission). In the sample preview, the sample's Docs are offered.
 */
export async function pickGoogleDocs(options: { title: string; locale: string }): Promise<PickerDoc[] | null> {
  if (SAMPLE_MODE) {
    const { SAMPLE_GOOGLE_DOCS } = await import('@/data/sample');
    return SAMPLE_GOOGLE_DOCS.map((d) => ({ id: d.fileId, name: d.name, mimeType: GOOGLE_DOC_MIME }));
  }
  const apiKey = process.env.NEXT_PUBLIC_GOOGLE_API_KEY;
  const appId = process.env.NEXT_PUBLIC_GOOGLE_APP_ID;
  if (!apiKey || !appId) throw new PickerNotConfiguredError();
  const [token] = await Promise.all([getDriveAccessToken(), loadPicker()]);
  const g = window.google!;
  const browse = new g.picker.DocsView(g.picker.ViewId.DOCS);
  browse.setIncludeFolders(true);
  browse.setSelectFolderEnabled(false);
  browse.setMimeTypes(GOOGLE_DOC_MIME);
  browse.setParent('root');
  const all = new g.picker.DocsView(g.picker.ViewId.DOCS);
  all.setMimeTypes(GOOGLE_DOC_MIME);
  return new Promise((resolve) => {
    new g.picker.PickerBuilder()
      .addView(all)
      .addView(browse)
      .enableFeature(g.picker.Feature.MULTISELECT_ENABLED)
      .setMaxItems(50)
      .setOAuthToken(token)
      .setDeveloperKey(apiKey)
      .setAppId(appId)
      .setTitle(options.title)
      .setLocale(localeTag(options.locale))
      .setCallback((data) => {
        if (data.action === g.picker.Action.PICKED) resolve(data.docs ?? []);
        else if (data.action === g.picker.Action.CANCEL) resolve(null);
      })
      .build()
      .setVisible(true);
  });
}

/**
 * Show only these files (e.g. the PDFs a Paperpile export names, by their Drive ids), as a list,
 * so the user can select them all at once (click the first, Shift-click the last). Picking them is
 * what gives Qipu access to them (drive.file permission); files no longer in Drive are not shown.
 * `title` should say which batch this is. In the sample preview, every id comes back as picked.
 */
export async function pickDriveFilesById(options: { title: string; locale: string; fileIds: string[] }): Promise<PickerDoc[] | null> {
  if (SAMPLE_MODE) return options.fileIds.map((id) => ({ id, name: `${id}.pdf`, mimeType: 'application/pdf' }));
  const apiKey = process.env.NEXT_PUBLIC_GOOGLE_API_KEY;
  const appId = process.env.NEXT_PUBLIC_GOOGLE_APP_ID;
  if (!apiKey || !appId) throw new PickerNotConfiguredError();
  const [token] = await Promise.all([getDriveAccessToken(), loadPicker()]);
  const g = window.google!;
  const view = new g.picker.DocsView(g.picker.ViewId.DOCS);
  view.setFileIds(options.fileIds.join(','));
  view.setMode(g.picker.DocsViewMode.LIST);
  return new Promise((resolve) => {
    new g.picker.PickerBuilder()
      .addView(view)
      .enableFeature(g.picker.Feature.MULTISELECT_ENABLED)
      .setMaxItems(options.fileIds.length)
      .setOAuthToken(token)
      .setDeveloperKey(apiKey)
      .setAppId(appId)
      .setTitle(options.title)
      .setLocale(localeTag(options.locale))
      .setCallback((data) => {
        if (data.action === g.picker.Action.PICKED) resolve(data.docs ?? []);
        else if (data.action === g.picker.Action.CANCEL) resolve(null);
      })
      .build()
      .setVisible(true);
  });
}
