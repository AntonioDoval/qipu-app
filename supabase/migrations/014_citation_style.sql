-- ═══════════════════════════════════════════════════════════════════════════════
-- Qipu — Migration 014: citation style
--
-- Each person chooses the style for the citations Qipu writes (copy with citation,
-- notes made from annotations): one of the styles Qipu ships with, by its CSL id
-- ("apa", "modern-language-association"…), or "custom": a .csl file they uploaded,
-- kept here as text. The list of built-in styles lives in the app, so adding one
-- later needs no migration; an id the app does not know falls back to APA.
-- Existing permissions (003) already let each user read and update only their own
-- profile, including new columns.
-- ═══════════════════════════════════════════════════════════════════════════════

alter table public.profiles
  add column citation_style text not null default 'apa'
    check (citation_style ~ '^[a-z0-9-]{1,80}$'),
  add column custom_style text
    check (char_length(custom_style) <= 500000),
  add constraint profiles_custom_style_present
    check (citation_style <> 'custom' or custom_style is not null);

comment on column public.profiles.citation_style is
  'CSL id of a style the app ships with, or "custom" for custom_style.';
comment on column public.profiles.custom_style is
  'An uploaded CSL style (XML), used when citation_style is "custom".';
