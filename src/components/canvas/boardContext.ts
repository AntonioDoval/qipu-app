'use client';

// What the board's cards and arrows can ask of it (Board.tsx provides it).

import { createContext, useContext } from 'react';

export interface BoardApi {
  /** On a phone: the board is only looked at. */
  readOnly: boolean;
  /** The card or arrow whose text is being written. */
  editing: string | null;
  startEditing: (id: string) => void;
  stopEditing: (id: string) => void;
  setCardText: (id: string, text: string) => void;
  setArrowLabel: (id: string, label: string) => void;
  remove: (what: { nodes?: string[]; edges?: string[] }) => void;
  /** Change a card's or an arrow's fields (a field set to undefined is taken out). */
  patchCard: (id: string, patch: Record<string, unknown>) => void;
  patchArrow: (id: string, patch: Record<string, unknown>) => void;
}

export const BoardContext = createContext<BoardApi | null>(null);

export function useBoard(): BoardApi {
  const api = useContext(BoardContext);
  if (!api) throw new Error('useBoard must be used inside the canvas board');
  return api;
}
