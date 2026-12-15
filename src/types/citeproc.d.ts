// The parts of citeproc-js (CPAL-1.0) that Qipu uses. The package ships without type declarations.
declare module 'citeproc' {
  interface CiteprocSys {
    retrieveLocale(lang: string): string | undefined;
    retrieveItem(id: string): Record<string, unknown> | undefined;
  }
  interface CitationItem {
    id: string;
    locator?: string;
    label?: string;
    /** 0 first, 1 subsequent, 2 ibid, 3 ibid with locator. */
    position?: number;
    prefix?: string;
    suffix?: string;
    'suppress-author'?: boolean;
    'author-only'?: boolean;
  }
  export class Engine {
    constructor(sys: CiteprocSys, style: string, lang?: string, forceLang?: boolean);
    opt: { xclass: 'in-text' | 'note' };
    setOutputFormat(format: 'html' | 'text' | 'rtf'): void;
    updateItems(ids: string[]): void;
    makeCitationCluster(items: CitationItem[]): string;
    makeBibliography(): [Record<string, unknown>, string[]] | false;
    /** Citations in document order; returns [citationID, noteIndex, html] in the same order. */
    rebuildProcessorState(
      citations: { citationID: string; citationItems: CitationItem[]; properties: { noteIndex: number } }[],
      mode?: 'html' | 'text' | 'rtf',
    ): [string, number, string][];
  }
  const CSL: { Engine: typeof Engine };
  export default CSL;
}
