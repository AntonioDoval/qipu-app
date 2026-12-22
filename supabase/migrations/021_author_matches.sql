-- ═══════════════════════════════════════════════════════════════════════════════
-- Qipu — Migration 021: which author names are the same person
--
-- The list of authors is worked out in the app from the items' details; nothing is stored for it.
-- What needs a place is the person's answer in "Check author names" (docs/ui-spec.md §4): whether
-- "Mauss, M." and "Mauss, Marcel" are the same person. One new table, one row per answer. The items
-- keep their names as they are written; no existing table is touched.
--
-- Row-level security: each person sees and changes only their own rows. Anonymous visitors get
-- nothing.
-- ═══════════════════════════════════════════════════════════════════════════════

create table public.author_matches (
  user_id    uuid not null default auth.uid() references auth.users(id) on delete cascade,
  -- Two names as written in the items ("Mauss, M."). The app always saves a pair in the same order.
  name_a     text not null check (char_length(name_a) between 1 and 500),
  name_b     text not null check (char_length(name_b) between 1 and 500),
  same       boolean not null,
  created_at timestamptz not null default now(),
  primary key (user_id, name_a, name_b),
  check (name_a <> name_b)
);

alter table public.author_matches enable row level security;

create policy "own author matches" on public.author_matches for all to authenticated
  using (user_id = auth.uid())
  with check (user_id = auth.uid());

grant select, insert, update, delete on public.author_matches to authenticated;
grant select, insert, update, delete on public.author_matches to service_role;
