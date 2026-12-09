-- ═══════════════════════════════════════════════════════════════════════════════
-- Qipu — Migration 009: highlights already in a PDF, and new default colors
--
-- 1. New default highlight colors (keys 1–5): yellow, red, blue, green, purple.
--    People who never changed their colors get the new ones, and their annotations keep
--    looking the same as far as possible (each one moves to the slot of its color):
--      yellow 1 → 1 · green 2 → 4 · pink 3 → 5 (purple) · blue 4 → 3 · orange 5 → 2 (red).
--    People who changed their colors keep them, and their annotations are not touched.
--
-- 2. Annotations brought in from a PDF's own highlights (made in another app):
--    · original_color: the exact color it had in the PDF, when the person chose to keep
--      the original colors. It is still filed under a Qipu color (the slot), for filters.
--    · pdf_ref: which annotation of the PDF it came from, so importing again never
--      duplicates it (one per item).
--    Both are empty for every existing annotation.
-- ═══════════════════════════════════════════════════════════════════════════════

-- 1. Colors ─────────────────────────────────────────────────────────────────────
alter table public.profiles alter column palette set default
  '[{"color":"#F0E442","name":null},{"color":"#E5484D","name":null},{"color":"#56B4E9","name":null},{"color":"#009E73","name":null},{"color":"#8E6BD8","name":null}]'::jsonb;

-- Moving annotations to their new slot is not an edit: their "modified" date stays.
alter table public.annotations disable trigger annotations_updated_at;

update public.annotations a
set color = case a.color when 2 then 4 when 3 then 5 when 4 then 3 when 5 then 2 else a.color end
from public.profiles p
where p.id = a.user_id
  and p.palette = '[{"color":"#F0E442","name":null},{"color":"#009E73","name":null},{"color":"#CC79A7","name":null},{"color":"#56B4E9","name":null},{"color":"#E69F00","name":null}]'::jsonb;

alter table public.annotations enable trigger annotations_updated_at;

update public.profiles
set palette = '[{"color":"#F0E442","name":null},{"color":"#E5484D","name":null},{"color":"#56B4E9","name":null},{"color":"#009E73","name":null},{"color":"#8E6BD8","name":null}]'::jsonb
where palette = '[{"color":"#F0E442","name":null},{"color":"#009E73","name":null},{"color":"#CC79A7","name":null},{"color":"#56B4E9","name":null},{"color":"#E69F00","name":null}]'::jsonb;

-- 2. Highlights from PDFs ───────────────────────────────────────────────────────
alter table public.annotations
  add column original_color text check (original_color ~ '^#[0-9a-fA-F]{6}$'),
  add column pdf_ref text check (char_length(pdf_ref) <= 100);

comment on column public.annotations.original_color is
  'The exact color a highlight had in its PDF, kept when the person chose so; null = use the slot''s color.';
comment on column public.annotations.pdf_ref is
  'The PDF annotation it was brought in from ("12R"), so importing again does not duplicate it.';

create unique index annotations_pdf_ref_uq on public.annotations(item_id, pdf_ref) where pdf_ref is not null;
