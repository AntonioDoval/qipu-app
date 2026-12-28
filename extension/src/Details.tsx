// "See details": what is saved, field by field, to check and correct.

import { fieldLabel, fieldsFor, type CslField, type DetailsDraft } from '@/components/details/detailsDraft';
import { BIBLIOGRAPHY_TYPES } from '@/data/types';
import type { LibraryContext } from '@/lib/extension/protocol';
import { tagLabel } from '@/lib/tags';
import type { Words } from './words';

export function Details({ words, draft, authors, onDraft, onAuthors }: { words: Words; draft: DetailsDraft; authors: string; onDraft: (d: DetailsDraft) => void; onAuthors: (text: string) => void }) {
  const t = words.extension;
  const change = onDraft;
  return (
    <>
      <label>
        {words.form.title}
        <textarea className="title" rows={2} required value={draft.title} onChange={(e) => change({ ...draft, title: e.target.value.replace(/\n/g, ' ') })} />
      </label>
      <label>
        {words.form.authors}
        <textarea
          rows={Math.min(4, Math.max(1, authors.split('\n').length))}
          placeholder={t.onePerLine}
          title={t.onePerLine}
          value={authors}
          onChange={(e) => onAuthors(e.target.value)}
        />
      </label>
      <div className="fields">
        <label className="half">
          {words.form.type}
          <select value={draft.type} onChange={(e) => change({ ...draft, type: e.target.value })}>
            {BIBLIOGRAPHY_TYPES.map((k) => (
              <option key={k} value={k}>
                {words.types[k]}
              </option>
            ))}
          </select>
        </label>
        <label className="half">
          {words.form.date}
          <input value={draft.date} onChange={(e) => change({ ...draft, date: e.target.value })} />
        </label>
        {fieldsFor(draft)
          .filter((f): f is CslField => f !== 'editor' && f !== 'accessed')
          .map((f) => (
            <label key={f} className={['volume', 'issue', 'page'].includes(f) && draft.type === 'article-journal' ? 'third' : ['publisher', 'publisher-place', 'edition'].includes(f) ? 'half' : ''}>
              {words.form.fields[fieldLabel(draft.type, f) as keyof Words['form']['fields']]}
              <input value={draft.fields[f] ?? ''} onChange={(e) => change({ ...draft, fields: { ...draft.fields, [f]: e.target.value } })} />
            </label>
          ))}
      </div>
    </>
  );
}

/** Its project and tags: before saving, in the details; after, on the spot. */
export function Place({ words, library, project, tags, onProject, onTags, onDone }: { words: Words; library: LibraryContext; project: string; tags: string; onProject: (id: string) => void; onTags: (text: string) => void; onDone?: () => void }) {
  const t = words.extension;
  return (
    <div className="fields">
      <label className="half">
        {t.project}
        <select value={project} onChange={(e) => onProject(e.target.value)}>
          <option value="">{t.noProject}</option>
          {library.projects.map((p) => (
            <option key={p.id} value={p.id}>
              {p.name}
            </option>
          ))}
        </select>
      </label>
      <label className="half">
        {t.tags}
        <input value={tags} list="known-tags" placeholder={t.tagsHint} onChange={(e) => onTags(e.target.value)} onBlur={onDone} onKeyDown={(e) => e.key === 'Enter' && onDone?.()} />
        <datalist id="known-tags">
          {library.tags.map((p) => (
            <option key={p} value={tagLabel(p)} />
          ))}
        </datalist>
      </label>
    </div>
  );
}
