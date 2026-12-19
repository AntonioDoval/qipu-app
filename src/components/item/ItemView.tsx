'use client';

// An opened item: matrices open as a table; canvases as a board (loaded only then); other notes in the note editor; PDFs and images in the reader; pasted texts and Google Docs in
// the text reader; anything else waits for later steps.

import dynamic from 'next/dynamic';
import { useParams } from 'next/navigation';
import { useLibrary } from '@/components/library/LibraryProvider';
import { NoteEditor } from '@/components/note/NoteEditor';
import { MatrixView } from '@/components/matrix/MatrixView';
import { isMatrix } from '@/lib/matrix';
import { isCanvas } from '@/lib/canvas';
import { ItemPlaceholder } from './ItemPlaceholder';
import { Reader } from '@/components/reader/Reader';
import { TextReader } from '@/components/textReader/TextReader';
import { Loading } from '@/components/ui/Loading';

// The board's library is only fetched when a canvas is opened.
const CanvasView = dynamic(() => import('@/components/canvas/CanvasView').then((m) => m.CanvasView), {
  ssr: false,
  loading: () => <Loading className="mx-auto mt-16 justify-center" />,
});

export function ItemView() {
  const { id } = useParams<{ id: string }>();
  const { itemById, status } = useLibrary();
  const item = itemById(id);
  if (status === 'loading' && !item) return <Loading className="mx-auto mt-16 justify-center" />;
  // key: a different note gets a fresh editor (no text carried over)
  if (item && isMatrix(item)) return <MatrixView key={id} id={id} />;
  if (item && isCanvas(item)) return <CanvasView key={id} id={id} />;
  if (item?.kind === 'note') return <NoteEditor key={id} id={id} />;
  // An image opens in the same reader (shown through a one-page PDF made in memory).
  if ((item?.contentSource === 'drive_pdf' || item?.contentSource === 'drive_image') && item.drive) return <Reader key={id} item={item} />;
  if (item?.contentSource === 'pasted') return <TextReader key={id} item={item} />;
  return <ItemPlaceholder />;
}
