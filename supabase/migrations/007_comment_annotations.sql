-- ═══════════════════════════════════════════════════════════════════════════════
-- Qipu — Migration 007: comments are annotations too
--
-- A new annotation kind, 'comment': your own words placed on a PDF page, shown either
-- as visible text on top of the page or as a small comment icon (position.show = 'text'
-- or 'icon'; position.at = the top-left corner in PDF points). The words go in `text`,
-- like a highlight's quote, so lists and search treat both the same way.
-- Only the list of allowed kinds changes; nothing else, and no data is touched.
-- ═══════════════════════════════════════════════════════════════════════════════

alter table public.annotations drop constraint annotations_kind_check;
alter table public.annotations add constraint annotations_kind_check
  check (kind in ('highlight', 'square', 'circle', 'star', 'ink', 'comment'));
