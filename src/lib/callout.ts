// Where a card that points at a part of the screen goes: beside it, inside the window, with a small
// arrow at it. Only numbers here; the card is components/onboarding/Callout.tsx.

export interface Box {
  left: number;
  top: number;
  width: number;
  height: number;
}
export interface Size {
  width: number;
  height: number;
}
/** The side of the target the card goes on. */
export type Side = 'top' | 'bottom' | 'left' | 'right';

export interface Place {
  left: number;
  top: number;
  /** The card's edge the arrow is on, and how far along it. None when the card could not go beside the target. */
  arrow: { edge: Side; at: number } | null;
}

const GAP = 14;
const MARGIN = 12;
/** The card points this far into a large target, rather than at its middle. */
const REACH = 90;
/** Room for the arrow at the card's rounded corners. */
const CORNER = 22;

const OPPOSITE: Record<Side, Side> = { top: 'bottom', bottom: 'top', left: 'right', right: 'left' };
const clamp = (v: number, min: number, max: number) => Math.max(min, Math.min(v, max));

/** `sides`: the ones to try, in order. None fits, or there is no target: the bottom of the window. */
export function placeCallout(target: Box | null, card: Size, view: Size, sides: readonly Side[]): Place {
  const centered = clamp((view.width - card.width) / 2, MARGIN, view.width);
  if (target) {
    for (const side of sides) {
      const across = side === 'top' || side === 'bottom';
      const room = {
        top: target.top,
        bottom: view.height - target.top - target.height,
        left: target.left,
        right: view.width - target.left - target.width,
      }[side];
      if (room < (across ? card.height : card.width) + GAP + MARGIN) continue;
      const [start, size, own, max] = across
        ? [target.left, target.width, card.width, view.width]
        : [target.top, target.height, card.height, view.height];
      if (own + 2 * MARGIN > max) continue;
      const point = start + Math.min(size / 2, REACH);
      const along = clamp(point - Math.min(own / 2, 60), MARGIN, max - own - MARGIN);
      const away = { top: target.top - GAP - card.height, bottom: target.top + target.height + GAP, left: target.left - GAP - card.width, right: target.left + target.width + GAP }[side];
      return {
        left: across ? along : away,
        top: across ? away : along,
        arrow: { edge: OPPOSITE[side], at: clamp(point - along, CORNER, own - CORNER) },
      };
    }
  }
  return { left: centered, top: Math.max(MARGIN, view.height - card.height - 2 * MARGIN), arrow: null };
}

/**
 * On a phone: as wide as the window; right above what it points at when that is low on the screen (a
 * bar at the foot). Otherwise at the bottom, or at the top when it would cover more of the target there.
 */
export function placeOnPhone(target: Box | null, card: Size, view: Size): Place {
  const above = target ? target.top - card.height - 2 * MARGIN : 0;
  if (target && target.top > view.height / 2 && above >= MARGIN) return { left: MARGIN, top: above, arrow: null };
  const bottom = view.height - card.height - MARGIN;
  const covered = (top: number) => (target ? Math.max(0, Math.min(top + card.height, target.top + target.height) - Math.max(top, target.top)) : 0);
  return { left: MARGIN, top: Math.max(MARGIN, covered(bottom) > covered(MARGIN) ? MARGIN : bottom), arrow: null };
}

/** The smallest box around all of them, or null. */
export function around(boxes: Box[]): Box | null {
  if (!boxes.length) return null;
  const left = Math.min(...boxes.map((b) => b.left));
  const top = Math.min(...boxes.map((b) => b.top));
  return {
    left,
    top,
    width: Math.max(...boxes.map((b) => b.left + b.width)) - left,
    height: Math.max(...boxes.map((b) => b.top + b.height)) - top,
  };
}

/** The part of a box inside another, or null when none of it is. */
export function within(box: Box, frame: Box): Box | null {
  const left = Math.max(box.left, frame.left);
  const top = Math.max(box.top, frame.top);
  const width = Math.min(box.left + box.width, frame.left + frame.width) - left;
  const height = Math.min(box.top + box.height, frame.top + frame.height) - top;
  return width > 0 && height > 0 ? { left, top, width, height } : null;
}
