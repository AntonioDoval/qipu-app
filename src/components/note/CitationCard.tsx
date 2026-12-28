'use client';

// The card a citation opens in a note (spec §8, Citations in notes): for each work cited, its full
// reference, the page (or other place) and how it reads ("(Mauss, 1925)", "Mauss (1925)",
// "(1925)", or the full reference), with Open at page, Details and Remove. Changes are written back
// as Pandoc Markdown.

import { useEffect, useState } from 'react';
import { useTranslations } from 'next-intl';
import { BookIcon, Info, TrashIcon } from '@/components/ui/icons';
import { useCitations } from '@/components/citation/CitationProvider';
import { richText } from '@/components/citation/richText';
import { FloatingPanel } from '@/components/reader/FloatingPanel';
import type { Item } from '@/data';
import { formatCitation, type CiteCluster, type CiteItem } from '@/lib/pandocCite';

type Form = 'paren' | 'narrative' | 'noAuthor' | 'full';

const formOf = (cluster: CiteCluster): Form =>
  cluster.mode === 'full'
    ? 'full'
    : cluster.mode === 'narrative'
      ? 'narrative'
      : cluster.items.length === 1 && cluster.items[0].suppressAuthor
        ? 'noAuthor'
        : 'paren';

/** The cluster with one form for its (single) work. */
function withForm(cluster: CiteCluster, form: Form): Pick<CiteCluster, 'mode' | 'items'> {
  const items = cluster.items.map((i) => ({ ...i, suppressAuthor: form === 'noAuthor' }));
  return { mode: form === 'narrative' ? 'narrative' : form === 'full' ? 'full' : 'paren', items };
}

export function CitationCard(props: {
  cluster: CiteCluster;
  /** The cited works, in the cluster's order (null: no reference with that key). */
  items: (Item | null)[];
  anchor: DOMRect;
  /** Write the citation back (Markdown), or remove it (empty string). */
  onReplace: (markdown: string) => void;
  onOpen: (item: Item, part: CiteItem) => void;
  onDetails: (item: Item) => void;
  onClose: () => void;
}) {
  const t = useTranslations('note');
  const citations = useCitations();
  const { cluster, items } = props;
  const [places, setPlaces] = useState(() => cluster.items.map((i) => i.suffix));
  const [references, setReferences] = useState<(string | null)[]>([]);

  // Each work's full reference in the chosen style.
  useEffect(() => {
    let alive = true;
    void Promise.all(items.map((item) => (item ? citations.bibliography([item]).catch(() => null) : null))).then(
      (list) => alive && setReferences(list.map((b) => b?.html ?? null)),
    );
    return () => {
      alive = false;
    };
  }, [items, citations]);

  const write = (next: Pick<CiteCluster, 'mode' | 'items'>) => props.onReplace(formatCitation(next));
  const savePlaces = () => {
    if (places.every((p, i) => p === cluster.items[i].suffix)) return;
    write({ mode: cluster.mode, items: cluster.items.map((i, n) => ({ ...i, suffix: places[n].trim() })) });
  };
  const remove = (n: number) => {
    const rest = cluster.items.filter((_, i) => i !== n);
    // A narrative citation of several works reads in parentheses; a full one stays full.
    const mode = cluster.mode === 'narrative' && rest.length > 1 ? 'paren' : cluster.mode;
    props.onReplace(rest.length ? formatCitation({ mode, items: rest }) : '');
    props.onClose();
  };

  // The forms, as they read in the style (only for a citation of one work).
  const single = cluster.items.length === 1 && items[0];
  const current = formOf(cluster);
  // The three short forms read as an example; the full reference (already shown above) by its name.
  const forms: Form[] = ['paren', 'narrative', 'noAuthor', 'full'];
  const examples = single
    ? citations.clusters(
        [items[0]!],
        forms.slice(0, 3).map((f) => ({
          mode: f === 'narrative' ? 'narrative' : 'paren',
          parts: [{ id: items[0]!.id, locator: places[0].trim() || null, suppressAuthor: f === 'noAuthor' }],
        })),
      )
    : [];

  return (
    <FloatingPanel anchor={props.anchor} onClose={props.onClose} label={t('citation')} width={380}>
      <div
        className="flex flex-col gap-3"
        onKeyDown={(e) => {
          if (e.key === 'Escape') props.onClose();
        }}
      >
        {cluster.items.map((part, n) => {
          const item = items[n];
          return (
            <section key={`${part.key}-${n}`} className={`flex flex-col gap-2 ${n ? 'border-t border-dust pt-3' : ''}`}>
              {item ? (
                <p className="text-[12.5px] leading-snug text-ink">{references[n] ? richText(references[n]!) : item.title}</p>
              ) : (
                <p className="text-[12.5px] text-danger">{t('citationMissing', { key: part.key })}</p>
              )}
              <div className="flex items-center gap-2">
                <label className="flex min-w-0 flex-1 items-center gap-1.5 text-[12px] text-sage">
                  {t('citationPlace')}
                  <input
                    value={places[n]}
                    onChange={(e) => setPlaces((list) => list.map((p, i) => (i === n ? e.target.value : p)))}
                    onBlur={savePlaces}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault();
                        savePlaces();
                        props.onClose();
                      }
                    }}
                    placeholder="p. 81"
                    className="min-w-0 flex-1 rounded border border-dust bg-surface px-1.5 py-0.5 font-mono text-[12px] text-ink outline-none focus:border-accent2"
                  />
                </label>
                {item && (
                  <>
                    <button
                      type="button"
                      onClick={() => props.onOpen(item, { ...part, suffix: places[n].trim() })}
                      title={t('citationOpen')}
                      aria-label={t('citationOpen')}
                      className="rounded p-1 text-sage hover:bg-sand hover:text-ink"
                    >
                      <BookIcon size={14} />
                    </button>
                    <button
                      type="button"
                      onClick={() => props.onDetails(item)}
                      title={t('citationDetails')}
                      aria-label={t('citationDetails')}
                      className="rounded p-1 text-sage hover:bg-sand hover:text-ink"
                    >
                      <Info size={14} />
                    </button>
                  </>
                )}
                <button
                  type="button"
                  onClick={() => remove(n)}
                  title={t('citationRemove')}
                  aria-label={t('citationRemove')}
                  className="rounded p-1 text-sage hover:bg-sand hover:text-danger"
                >
                  <TrashIcon size={14} />
                </button>
              </div>
            </section>
          );
        })}

        {single && (
          <div role="radiogroup" aria-label={t('citationForm')} className="flex flex-col gap-1 border-t border-dust pt-2">
            <p className="font-mono text-[10px] uppercase tracking-wider text-stone">{t('citationForm')}</p>
            <div className="flex flex-wrap gap-1">
              {forms.map((f, i) => (
                <button
                  key={f}
                  type="button"
                  role="radio"
                  aria-checked={current === f}
                  onClick={() => {
                    if (current !== f) write(withForm({ ...cluster, items: cluster.items.map((p, k) => ({ ...p, suffix: places[k].trim() })) }, f));
                    props.onClose();
                  }}
                  className="font-body rounded-md border border-dust px-2 py-0.5 text-[12px] hover:border-stone aria-checked:border-accent2 aria-checked:bg-soft"
                >
                  {examples[i] ? richText(examples[i]!.html) : t(`citationForm_${f}`)}
                </button>
              ))}
            </div>
          </div>
        )}
        <p className="font-mono text-[10.5px] text-stone">{formatCitation({ mode: cluster.mode, items: cluster.items.map((p, i) => ({ ...p, suffix: places[i].trim() })) })}</p>
      </div>
    </FloatingPanel>
  );
}
