'use client';

// The one screen for an item's details (decided 2026-12-18): adding PDFs from this computer or Drive,
// a reference by DOI / ISBN / link or by hand, Edit details, pasted text, and a reference opened from
// an import's review all use this frame around the same DetailsForm. A short notice on top when there
// is something to say; a list on the left only when there are several items (several PDFs at once);
// the form; Cancel / Save at the foot. Empty when added by hand, filled with what is known otherwise.

import { Modal } from '@/components/ui/Modal';

export function DetailsScreen(props: {
  title: string;
  onClose: () => void;
  busy?: boolean;
  /** Buttons at the foot (Cancel, Save…). */
  footer: React.ReactNode;
  /** A short message above the form (found online, nothing found…). */
  notice?: React.ReactNode;
  /** Several items: their list, on the left. */
  list?: React.ReactNode;
  /** Opened on top of another dialog (e.g. the import's review). */
  layer?: 'z-[90]' | 'z-[95]';
  /** The form, and anything that goes with it (a pasted text, an error). */
  children: React.ReactNode;
}) {
  return (
    <Modal
      title={props.title}
      onClose={props.onClose}
      busy={props.busy}
      layer={props.layer}
      width={props.list ? 'max-w-[960px]' : 'max-w-[680px]'}
      bare
      footer={props.footer}
    >
      <div
        className={`grid min-h-0 flex-1 grid-cols-1 overflow-y-auto ${props.list ? 'md:grid-cols-[250px_1fr] md:grid-rows-[minmax(0,1fr)] md:overflow-hidden' : ''}`}
      >
        {props.list && (
          <div className="flex max-h-[30vh] flex-col overflow-y-auto border-b border-dust md:max-h-none md:min-h-0 md:border-b-0 md:border-r">{props.list}</div>
        )}
        <div className={`flex flex-col gap-4 px-5 py-4 ${props.list ? 'md:min-h-0 md:overflow-y-auto' : ''}`}>
          {props.notice && (
            <p role="status" className="rounded-md bg-cream px-3 py-2 text-[12.5px] text-sage">
              {props.notice}
            </p>
          )}
          {props.children}
        </div>
      </div>
    </Modal>
  );
}
