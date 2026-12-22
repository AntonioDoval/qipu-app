'use client';

// "Check author names" (spec §4, Authors): which names in the library are the same person. Yellow
// waits for the person, green is the same, grey is kept apart. Nothing is stored until "Save", and
// the items keep their names as written. Opened from an author, it shows only the names that may be
// theirs, with a link to all the others.

import { useState } from 'react';
import { useTranslations } from 'next-intl';
import { Check, Loader2, PersonIcon, Plus } from '@/components/ui/icons';
import { Modal } from '@/components/ui/Modal';
import { SearchPick } from '@/components/ui/SearchPick';
import { useToast } from '@/components/ui/Toaster';
import type { AuthorMatch } from '@/data';
import { itemForms, matchPair } from '@/lib/authors';
import { useLibrary } from './LibraryProvider';

/** The name it is, 'apart' (none of them), or null: not answered. */
type Answer = { is: string } | 'apart' | null;
interface Card {
  id: string;
  kind: 'ask' | 'saved' | 'automatic' | 'hand';
  name: string;
  options: string[];
  /** As it was when the window opened. */
  start: Answer;
}

const pair = (x: string, y: string) => {
  const [a, b] = matchPair(x, y);
  return { a, b };
};
const sameAnswer = (x: Answer, y: Answer) => x === y || (!!x && !!y && typeof x === 'object' && typeof y === 'object' && x.is === y.is);

export function AuthorNamesDialog({ author, onClose }: { author: string | null; onClose: () => void }) {
  const t = useTranslations('authors');
  const tCommon = useTranslations('common');
  const lib = useLibrary();
  const { toast } = useToast();
  // The cards stay as they were on opening, so an answered one doesn't jump away.
  const [cards, setCards] = useState<Card[]>(() => {
    const index = lib.authors;
    return [
      ...index.suggestions.map((s): Card => ({ id: `ask|${s.name}`, kind: 'ask', name: s.name, options: s.options, start: null })),
      ...lib.authorMatches
        .filter((m) => index.byForm.has(m.a) && index.byForm.has(m.b))
        .map((m): Card => ({ id: `saved|${m.a}|${m.b}`, kind: 'saved', name: m.a, options: [m.b], start: m.same ? { is: m.b } : 'apart' })),
      ...index.automatic.map((m): Card => ({ id: `automatic|${m.other}`, kind: 'automatic', name: m.other, options: [m.name], start: { is: m.name } })),
    ];
  });
  const about = author ? lib.authors.byForm.get(author) : undefined;
  const [all, setAll] = useState(!about);
  const [answers, setAnswers] = useState<Record<string, Answer>>({});
  const [adding, setAdding] = useState(false);
  const [first, setFirst] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const answerOf = (c: Card) => (c.id in answers ? answers[c.id] : c.start);
  const answer = (c: Card, a: Answer) => setAnswers((all) => ({ ...all, [c.id]: a }));
  const undo = (c: Card) => {
    if (c.kind === 'hand') return setCards((all) => all.filter((x) => x.id !== c.id));
    // An automatic match has nothing to go back to but its opposite.
    if (c.kind === 'automatic') return answer(c, answerOf(c) === 'apart' ? c.start : 'apart');
    answer(c, null);
  };
  const addByHand = (second: string) => {
    if (!first) return;
    const id = `hand|${matchPair(first, second).join('|')}`;
    setCards((all) => (all.some((c) => c.id === id) ? all : [...all, { id, kind: 'hand', name: first, options: [second], start: null }]));
    setAnswers((all) => ({ ...all, [id]: { is: second } }));
    setFirst(null);
    setAdding(false);
  };

  const saved: AuthorMatch[] = [];
  const removed: Pick<AuthorMatch, 'a' | 'b'>[] = [];
  for (const c of cards) {
    const now = answerOf(c);
    if (sameAnswer(now, c.start)) continue;
    if (now === null) removed.push(pair(c.name, c.options[0]));
    else if (now === 'apart') saved.push(...c.options.map((o) => ({ ...pair(c.name, o), same: false })));
    else saved.push({ ...pair(c.name, now.is), same: true });
  }
  const changed = saved.length + removed.length > 0;
  // The last answer about a pair counts (a pair joined by hand may also be on another card).
  const unique = [...new Map(saved.map((m) => [`${m.a}\u0000${m.b}`, m])).values()];

  const save = async () => {
    setSaving(true);
    try {
      await lib.saveAuthorMatches(unique, removed);
      onClose();
    } catch (e) {
      toast(e instanceof Error ? e.message : String(e));
      setSaving(false);
    }
  };

  /** Some of the works under exactly this name, to help decide. */
  const works = (form: string) => {
    const all = lib.items.filter((i) => !i.deletedAt && itemForms(i).includes(form));
    return all.slice(0, 2).map((i) => (i.year == null ? i.title : `${i.title} (${i.year})`)).join('; ') + (all.length > 2 ? '…' : '');
  };
  const primary = 'rounded-md bg-accent px-2.5 py-1 text-[12.5px] text-paper hover:opacity-90';
  const secondary = 'rounded-md border border-dust bg-surface px-2.5 py-1 text-[12.5px] hover:border-stone';
  const heading = 'font-mono text-[10.5px] uppercase tracking-wider text-sage';

  const Name = (form: string) => (
    <div key={form} className="min-w-0 break-words">
      <p className="text-[13.5px] font-semibold leading-snug">{form}</p>
      <p className="line-clamp-2 text-[12px] leading-snug text-sage">{works(form)}</p>
    </div>
  );
  const show = (c: Card) => {
    const now = answerOf(c);
    const tone = now === null ? 'border-review-doubt-line bg-review-doubt' : now === 'apart' ? 'border-dust bg-sand' : 'border-review-ready-line bg-review-ready';
    const one = c.options.length === 1;
    return (
      <li key={c.id} className={`flex flex-col gap-2 rounded-lg border px-3.5 py-2.5 ${tone}`}>
        <div className="grid gap-x-4 gap-y-2 sm:grid-cols-2">
          {Name(c.name)}
          {(now && now !== 'apart' ? [now.is] : c.options).map(Name)}
        </div>
        <div className="flex flex-wrap items-center gap-2 text-[12.5px]">
          {now === null ? (
            <>
              {c.options.map((o) => (
                <button key={o} type="button" onClick={() => answer(c, { is: o })} className={primary}>
                  {one ? t('same') : t('itIs', { name: lib.authors.byForm.get(o)?.label ?? o })}
                </button>
              ))}
              <button type="button" onClick={() => answer(c, 'apart')} className={secondary}>
                {t(one ? 'different' : 'someoneElse')}
              </button>
            </>
          ) : (
            <>
              <span className="flex items-center gap-1">
                {now !== 'apart' && <Check size={13} />}
                {t(now === 'apart' ? 'apart' : 'same')}
              </span>
              <button type="button" onClick={() => undo(c)} className="text-accent hover:underline">
                {tCommon('undo')}
              </button>
            </>
          )}
        </div>
      </li>
    );
  };
  const section = (title: string | null, list: Card[]) =>
    list.length > 0 && (
      <section className="flex flex-col gap-2">
        {title && <h3 className={heading}>{title}</h3>}
        <ul className="flex flex-col gap-2">{list.map(show)}</ul>
      </section>
    );
  // What was joined by hand here always shows; the rest, only if it is about this author.
  const shown = all || !about ? cards : cards.filter((c) => c.kind === 'hand' || [c.name, ...c.options].some((n) => about.forms.includes(n)));
  const others = cards.filter((c) => c.kind === 'ask' && answerOf(c) === null && !shown.includes(c)).length;
  const of = (...kinds: Card['kind'][]) => shown.filter((c) => kinds.includes(c.kind));
  const left = of('ask').filter((c) => answerOf(c) === null).length;
  const firstAuthor = first ? lib.authors.byForm.get(first) : undefined;

  return (
    <Modal
      title={t('checkTitle')}
      onClose={onClose}
      busy={saving}
      width="max-w-[640px]"
      layer="z-[95]"
      footer={
        <>
          <button type="button" onClick={onClose} disabled={saving} className="rounded-md px-3 py-1.5 text-[13.5px] text-sage hover:bg-sand">
            {tCommon('cancel')}
          </button>
          <button
            type="button"
            disabled={!changed || saving}
            onClick={() => void save()}
            className="flex shrink-0 items-center gap-1.5 rounded-md bg-accent px-3 py-1.5 text-[13.5px] text-paper hover:opacity-90 disabled:opacity-50"
          >
            {saving && <Loader2 size={14} className="animate-spin" />} {tCommon('save')}
          </button>
        </>
      }
    >
      <p className="text-[13px] text-sage">
        {about && !all ? t('about', { name: about.label, count: left }) : t('toCheck', { count: left })} {t('checkHint')}
      </p>
      {section(null, of('ask'))}
      <section className="flex flex-col gap-2">
        {adding ? (
          <div className="flex flex-col gap-2 rounded-lg border border-dust bg-surface p-3">
            <p className="text-[13px]">{first ? t('joinSecond', { name: first }) : t('joinFirst')}</p>
            <SearchPick
              key={first ?? ''}
              options={lib.authors.authors.filter((a) => a !== firstAuthor).map((a) => ({ id: a.name, label: a.name }))}
              placeholder={t('search')}
              emptyLabel={t('none')}
              icon={<PersonIcon size={13} />}
              onPick={(o) => (first ? addByHand(o.id) : setFirst(o.id))}
            />
            <button
              type="button"
              onClick={() => {
                setAdding(false);
                setFirst(null);
              }}
              className="self-start text-[12.5px] text-accent hover:underline"
            >
              {tCommon('cancel')}
            </button>
          </div>
        ) : (
          <button type="button" onClick={() => {
              if (about && !all) setFirst(about.name);
              setAdding(true);
            }}
            className="flex items-center gap-1 self-start text-[13px] text-accent hover:underline">
            <Plus size={13} /> {about && !all ? t('joinTo', { name: about.label }) : t('joinOther')}
          </button>
        )}
      </section>
      {section(t('yours'), of('hand', 'saved'))}
      {section(t('automatic'), of('automatic'))}
      {about && !all && others > 0 && (
        <button type="button" onClick={() => setAll(true)} className="self-start border-t border-dust pt-3 text-[13px] text-accent hover:underline">
          {t('showAll', { count: others })}
        </button>
      )}
    </Modal>
  );
}
