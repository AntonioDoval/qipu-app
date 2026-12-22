-- ═══════════════════════════════════════════════════════════════════════════════
-- Qipu — Migration 020: two more ways a citation between items is found
--
-- 'author-year': the text says "(Mauss 1925)" and exactly one item of the library fits.
-- 'manual': the person marked the citation by hand in the citation review.
--
-- Only the list of accepted values changes: no new tables, no data touched, same permissions.
-- ═══════════════════════════════════════════════════════════════════════════════

alter table public.item_references
  drop constraint item_references_via_check,
  add constraint item_references_via_check
    check (via in ('doi', 'isbn', 'title', 'title-start', 'title-only', 'short-title', 'edition', 'author-year', 'manual'));
