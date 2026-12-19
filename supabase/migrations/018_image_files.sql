-- ═══════════════════════════════════════════════════════════════════════════════
-- Qipu — Migration 018: image files
--
-- An Image source (and, later, a post's screenshot) keeps its file as an image
-- (JPG, PNG or WebP) in the person's Qipu folder, never turned into a PDF: its
-- content_source is the new 'drive_image', and like 'drive_pdf' it must point to
-- a file in Drive. Its annotations use the existing columns (page 1, positions in
-- the image's own pixels). 002 declared the content_source check inline, so
-- Postgres named it items_content_source_check; it is replaced, not edited. No new
-- table or function: the permissions from 003 stay as they are.
-- ═══════════════════════════════════════════════════════════════════════════════

alter table public.items
  drop constraint items_content_source_check,
  add constraint items_content_source_check check (content_source in ('none', 'drive_pdf', 'drive_image', 'pasted')),
  add constraint items_drive_image_has_file check (content_source <> 'drive_image' or (drive_file_id is not null and kind = 'source'));
