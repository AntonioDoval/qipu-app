'use client';

// The person's citation style (Settings → Citation style), ready to cite with. The style and the
// citation engine load in the background; until then (or if the style fails) citations use Qipu's
// simple form, "Mauss 1925, p. 81". Citations follow the app language.

import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { useLocale } from 'next-intl';
import { getData, type Item } from '@/data';
import { builtInStyle, cslLocaleFor, DEFAULT_CITATION_STYLE } from '@/lib/citationStyles';
import type { Bibliography, Citation, CitationCluster, Citer, DocumentCitation } from '@/lib/citations';
import { onLibraryChanged } from '@/lib/libraryChanged';
import { citationFor } from '@/lib/noteFrom';

type CiteItem = Pick<Item, 'id' | 'kind' | 'type' | 'title' | 'csl' | 'year'>;

interface CitationApi {
  /** The chosen style's id ("apa"…, or "custom"). */
  style: string;
  /** False while the style is loading. */
  ready: boolean;
  noteStyle: boolean;
  /** The citation of an item at a locator ("p. 81"), without outer parentheses. */
  cite(item: CiteItem, locator: string | null): Citation;
  /** A note's citations as they read in the text (see Citer.clusters); the simple form while loading. */
  clusters(items: CiteItem[], clusters: CitationCluster[]): (Citation | null)[];
  /** The reference list of these items in the chosen style (waits for the style to load); null if it has none. */
  bibliography(items: CiteItem[]): Promise<Bibliography | null>;
  /**
   * A whole note's citations for exporting it (footnotes in note styles) and the reference list of
   * the works cited, in the chosen style (waits for the style to load).
   */
  document(items: CiteItem[], clusters: CitationCluster[]): Promise<{ cites: DocumentCitation[]; bibliography: Bibliography | null }>;
  /** Choose a style; `customXml` uploads a .csl file. Rejects (and saves nothing) if the style does not work. */
  setStyle(style: string, customXml?: string): Promise<void>;
  /** The uploaded .csl style, if there is one. */
  customStyle(): Promise<string | null>;
}

const CitationContext = createContext<CitationApi | null>(null);

const files = new Map<string, Promise<string>>();
function cslFile(name: string): Promise<string> {
  let file = files.get(name);
  if (!file) {
    file = fetch(`/csl/${name}`).then((r) => (r.ok ? r.text() : Promise.reject(new Error(`Could not load ${name}`))));
    file.catch(() => files.delete(name));
    files.set(name, file);
  }
  return file;
}

async function buildCiter(styleXml: string, appLocale: string): Promise<Citer> {
  // citeproc always needs en-US (its fallback) besides the app language's own file.
  const lang = cslLocaleFor(appLocale);
  const wanted = [...new Set<string>(['en-US', lang])];
  const [{ makeCiter }, ...files] = await Promise.all([import('@/lib/citations'), ...wanted.map((l) => cslFile(`locales-${l}.xml`))]);
  return makeCiter(styleXml, Object.fromEntries(wanted.map((l, i) => [l, files[i]])), lang);
}

async function styleXml(style: string): Promise<string> {
  if (style === 'custom') {
    const xml = await getData().getCustomStyle();
    if (xml) return xml;
  }
  return cslFile((builtInStyle(style) ?? builtInStyle(DEFAULT_CITATION_STYLE))!.file);
}

const escapeHtml = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

/** A reference to try a style with (and to show it in Settings). */
export const EXAMPLE: CiteItem = {
  id: 'example-mauss',
  kind: 'bibliography',
  type: 'article-journal',
  title: 'Essai sur le don',
  year: 1925,
  csl: { author: [{ family: 'Mauss', given: 'Marcel' }], issued: { 'date-parts': [[1925]] }, 'container-title': "L'Année sociologique", volume: '1', page: '30-186', language: 'fr' },
};

/** Qipu's own simple citation, for while the style loads. */
function simple(item: CiteItem, locator: string | null): Citation {
  const text = citationFor(item, locator);
  return { text, markdown: text, html: escapeHtml(text) };
}

export function CitationProvider({ children }: { children: React.ReactNode }) {
  const locale = useLocale();
  const [style, setStyleId] = useState<string | null>(null);
  const [citer, setCiter] = useState<{ style: string; locale: string; citer: Citer } | null>(null);

  useEffect(() => {
    let alive = true;
    const load = () =>
      void getData()
        .getProfile()
        .then((p) => alive && setStyleId(p.citationStyle || DEFAULT_CITATION_STYLE))
        .catch(() => alive && setStyleId((was) => was ?? DEFAULT_CITATION_STYLE));
    load();
    const stop = onLibraryChanged(load);
    return () => {
      alive = false;
      stop();
    };
  }, []);

  useEffect(() => {
    if (!style) return;
    let alive = true;
    styleXml(style)
      .then((xml) => buildCiter(xml, locale))
      .then((c) => alive && setCiter({ style, locale, citer: c }))
      .catch(() => undefined); // keep the simple form
    return () => {
      alive = false;
    };
  }, [style, locale]);

  const current = citer && citer.style === style && citer.locale === locale ? citer.citer : null;

  const cite = useCallback((item: CiteItem, locator: string | null) => current?.cite(item, locator) ?? simple(item, locator), [current]);

  const clusters = useCallback(
    (items: CiteItem[], list: CitationCluster[]) => {
      if (current) return current.clusters(items, list);
      const byId = new Map(items.map((i) => [i.id, i]));
      return list.map((c) => {
        const parts = c.parts.map((p) => byId.get(p.id));
        if (parts.some((p) => !p)) return null;
        const text = `(${c.parts.map((p, i) => citationFor(parts[i]!, p.locator)).join('; ')})`;
        return { text, markdown: text, html: escapeHtml(text) };
      });
    },
    [current],
  );

  const bibliography = useCallback(
    async (items: CiteItem[]) => {
      const engine = current ?? (await buildCiter(await styleXml(style ?? DEFAULT_CITATION_STYLE), locale));
      return engine.bibliography(items);
    },
    [current, style, locale],
  );

  // Named apart from the browser's `document`.
  const forDocument = useCallback(
    async (items: CiteItem[], list: CitationCluster[]) => {
      const engine = current ?? (await buildCiter(await styleXml(style ?? DEFAULT_CITATION_STYLE), locale));
      const cites = engine.document(items, list);
      const cited = new Set(list.flatMap((c) => c.parts.map((p) => p.id)));
      return { cites, bibliography: cited.size ? engine.bibliography(items.filter((i) => cited.has(i.id))) : null };
    },
    [current, style, locale],
  );

  const setStyle = useCallback(
    async (next: string, customXml?: string) => {
      const xml = customXml ?? (await styleXml(next));
      const built = await buildCiter(xml, locale); // throws if the style does not work
      if (!built.cite(EXAMPLE, 'p. 81')) throw new Error('This style cannot cite.');
      await getData().setCitationStyle(next, customXml);
      setCiter({ style: next, locale, citer: built });
      setStyleId(next);
    },
    [locale],
  );

  const api = useMemo<CitationApi>(
    () => ({
      style: style ?? DEFAULT_CITATION_STYLE,
      ready: !!current,
      noteStyle: current?.noteStyle ?? false,
      cite,
      clusters,
      bibliography,
      document: forDocument,
      setStyle,
      customStyle: () => getData().getCustomStyle(),
    }),
    [style, current, cite, clusters, bibliography, forDocument, setStyle],
  );

  return <CitationContext.Provider value={api}>{children}</CitationContext.Provider>;
}

export function useCitations(): CitationApi {
  const api = useContext(CitationContext);
  if (!api) throw new Error('useCitations must be used inside CitationProvider');
  return api;
}
