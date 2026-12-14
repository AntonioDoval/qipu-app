'use client';

// Settings → Citation style: one of the styles Qipu ships with, or a .csl file of your own (from the
// Zotero style repository, for example), with an example citation in the chosen style.

import { useEffect, useRef, useState } from 'react';
import { useTranslations } from 'next-intl';
import { Loader2 } from '@/components/ui/icons';
import { useToast } from '@/components/ui/Toaster';
import { CITATION_STYLES, readCustomStyle } from '@/lib/citationStyles';
import { EXAMPLE, useCitations } from './CitationProvider';

const OTHER = '__other';

/** citeproc's HTML as React text, keeping only italics and bold (nothing from a style file runs as HTML). */
function richText(html: string): React.ReactNode[] {
  const walk = (node: Node, key: string): React.ReactNode => {
    if (node.nodeType === Node.TEXT_NODE) return node.textContent;
    const kids = [...node.childNodes].map((c, i) => walk(c, `${key}.${i}`));
    const tag = node.nodeName.toLowerCase();
    if (tag === 'i' || tag === 'em') return <i key={key}>{kids}</i>;
    if (tag === 'b' || tag === 'strong') return <b key={key}>{kids}</b>;
    return <span key={key}>{kids}</span>;
  };
  const doc = new DOMParser().parseFromString(`<body>${html}</body>`, 'text/html');
  return [...doc.body.childNodes].map((n, i) => walk(n, String(i)));
}

export function CitationStyleSetting() {
  const t = useTranslations('settings');
  const tStyle = useTranslations('citationStyles');
  const citations = useCitations();
  const { toast } = useToast();
  const [custom, setCustom] = useState<{ title: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const fileInput = useRef<HTMLInputElement>(null);
  const loadCustom = citations.customStyle;

  // The uploaded style's title, if there is one (it stays available after choosing another style).
  useEffect(() => {
    let alive = true;
    loadCustom()
      .then((xml) => {
        const read = xml ? readCustomStyle(xml) : null;
        if (alive) setCustom(read && 'title' in read ? { title: read.title } : null);
      })
      .catch(() => undefined);
    return () => {
      alive = false;
    };
  }, [loadCustom]);

  const choose = async (style: string, xml?: string) => {
    setBusy(true);
    try {
      await citations.setStyle(style, xml);
    } catch {
      toast(t('citationBroken'));
    } finally {
      setBusy(false);
    }
  };

  const upload = async (file: File) => {
    const xml = await file.text();
    const read = readCustomStyle(xml);
    if ('problem' in read) {
      toast(t(`citationProblem.${read.problem}`));
      return;
    }
    await choose('custom', xml);
    setCustom({ title: read.title });
  };

  const example = citations.cite(EXAMPLE, 'p. 81');

  return (
    <div className="mb-3">
      <div className="flex items-center gap-2">
        <select
          aria-label={t('citationStyle')}
          value={citations.style}
          disabled={busy}
          onChange={(e) => {
            if (e.target.value === OTHER) fileInput.current?.click();
            else void choose(e.target.value);
          }}
          className="min-w-0 flex-1 rounded-md border border-dust bg-surface px-2 py-1 text-[13px] text-ink"
        >
          {CITATION_STYLES.map((s) => (
            <option key={s.id} value={s.id}>
              {tStyle(s.id)}
            </option>
          ))}
          {custom && <option value="custom">{t('citationMine', { title: custom.title })}</option>}
          <option value={OTHER}>{t('citationOther')}</option>
        </select>
        {busy && <Loader2 size={14} className="shrink-0 animate-spin text-sage" />}
      </div>
      <input
        ref={fileInput}
        type="file"
        accept=".csl,.xml,application/xml,text/xml"
        className="hidden"
        onChange={(e) => {
          const file = e.target.files?.[0];
          e.target.value = '';
          if (file) void upload(file);
        }}
      />
      <p className="mt-1.5 text-[12.5px] text-sage" aria-live="polite">
        {t('citationExample')}{' '}
        <span className="text-ink">({richText(example.html)})</span>
      </p>
      <p className="mt-1 text-[11px] leading-snug text-stone">
        {t.rich('citationCredit', {
          citeproc: (chunks) => (
            <a href="https://github.com/Juris-M/citeproc-js" target="_blank" rel="noreferrer" className="underline hover:text-sage">
              {chunks}
            </a>
          ),
          csl: (chunks) => (
            <a href="https://citationstyles.org/" target="_blank" rel="noreferrer" className="underline hover:text-sage">
              {chunks}
            </a>
          ),
        })}
      </p>
    </div>
  );
}
