'use client';

// A drop area around any part of the page (see useDropTarget). While an accepted drag is over it,
// it carries data-drop-over, which its class can style (data-[drop-over]:…).

import { useDropTarget, type DragPayload } from './drag';

export function DropZone(props: {
  accept: (p: DragPayload) => boolean;
  onDrop: (p: DragPayload, e: React.DragEvent) => void;
  onLinger?: () => void;
  effect?: (p: DragPayload, e: React.DragEvent) => 'copy' | 'move';
  className?: string;
  style?: React.CSSProperties;
  children: React.ReactNode;
}) {
  const { props: drop } = useDropTarget(props);
  return (
    <div {...drop} className={props.className} style={props.style}>
      {props.children}
    </div>
  );
}

/** How a drop area looks while something can be dropped on it. */
export const DROP_STYLE =
  'rounded-md data-[drop-over]:bg-soft data-[drop-over]:ring-1 data-[drop-over]:ring-inset data-[drop-over]:ring-accent';
