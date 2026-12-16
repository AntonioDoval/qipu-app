-- ═══════════════════════════════════════════════════════════════════════════════
-- Qipu — Migration 010: matrices and canvases are notes
--
-- Spec §7: matrices and canvases are types of the Note kind, next to text notes, so
-- they live, filter and sync like notes. Until now a note's type had to be 'note'.
-- It may now also be 'matrix' or 'canvas' (canvases come later). Everything else a
-- note must be stays the same (no citation details, no file). No data is touched.
-- ═══════════════════════════════════════════════════════════════════════════════

alter table public.items drop constraint items_note_shape;
alter table public.items add constraint items_note_shape check (kind <> 'note'
  or (type in ('note', 'matrix', 'canvas') and csl = '{}'::jsonb and content_source = 'none'));
