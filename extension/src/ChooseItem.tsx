// "Add the PDF to an item you have": the library's references, the likely ones first, and a search.

import { useEffect, useState } from 'react';
import type { CaptureKeys, FoundItem } from '@/lib/extension/protocol';
import { CLOSED, request } from './messages';
import type { Words } from './words';

export function ChooseItem({ words, what, open, onChoose, onBack }: { words: Words; what: CaptureKeys; /** Qipu is open. */ open: boolean; onChoose: (item: FoundItem) => void; onBack: () => void }) {
  const t = words.extension;
  const [text, setText] = useState('');
  const [found, setFound] = useState<FoundItem[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  // What the PDF is doesn't change while this is shown.
  const [keys] = useState(what);
  useEffect(() => {
    let alive = true;
    const timer = setTimeout(
      () =>
        request({ do: 'find', text, keys }).then(
          (list) => {
            if (!alive) return;
            setFound(list);
            setError(null);
          },
          (e: unknown) => alive && setError(e instanceof Error ? e.message : String(e)),
        ),
      text ? 180 : 0,
    );
    return () => {
      alive = false;
      clearTimeout(timer);
    };
  }, [text, keys]);

  return (
    <div>
      <h1>{t.chooseItem}</h1>
      <input type="search" autoFocus aria-label={t.searchItems} placeholder={t.searchItems} value={text} onChange={(e) => setText(e.target.value)} />
      {error && (
        <div className="line doubt" role="alert">
          <span>{error === CLOSED ? t.needsQipu : error}</span>
          <div className="acts">
            <button onClick={() => void request({ do: 'show' })}>{t.goToQipu}</button>
          </div>
        </div>
      )}
      {!error && !found && (
        <p className="quiet" role="status">
          {open ? t.looking : t.openingToLook}
        </p>
      )}
      {found?.length === 0 && (
        <p className="quiet" role="status">
          {t.noItems}
        </p>
      )}
      <ul className="found">
        {found?.map((item) => (
          <li key={item.itemId}>
            <button disabled={item.hasFile} onClick={() => onChoose(item)}>
              <span className="name">{item.title}</span>
              <span className="by">{[item.by, item.hasFile && t.hasPdf].filter(Boolean).join(' · ')}</span>
            </button>
          </li>
        ))}
      </ul>
      <div className="acts">
        <button onClick={onBack}>{t.back}</button>
      </div>
    </div>
  );
}
