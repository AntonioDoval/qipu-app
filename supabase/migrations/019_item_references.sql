-- ═══════════════════════════════════════════════════════════════════════════════
-- Qipu — Migration 019: citations between items ("cites / cited by")
--
-- Qipu reads the page text it already stores (item_pages) and finds where one item cites
-- another (a DOI, an ISBN, or a title with its author; docs/ui-spec.md §11). Two new tables:
--
-- 1. public.item_references: one row per detected citation. The citing item, the page, a short
--    piece of text around it, how sure it is (sure / probable), how it was found, and the
--    person's decision (auto, confirmed, rejected: a rejected one is kept so it is not suggested
--    again). cited_item_id is empty when the work is not in the library but a DOI or ISBN was
--    found (a later "add to library" suggestion). item_links is not touched.
-- 2. public.item_reference_checks: one row per item already read, so the library is not read
--    again and again (state 'done', or 'no_text' for a scan or an item with no stored text).
--
-- Row-level security: each person sees and changes only their own rows, and a row must point to
-- items they own on both sides. No role but the signed-in person (and the server) gets access;
-- anonymous visitors get nothing.
-- ═══════════════════════════════════════════════════════════════════════════════

create table public.item_references (
  id             uuid primary key default gen_random_uuid(),
  user_id        uuid not null default auth.uid() references auth.users(id) on delete cascade,
  citing_item_id uuid not null references public.items(id) on delete cascade,
  cited_item_id  uuid references public.items(id) on delete cascade,
  page           integer not null check (page >= 1),
  confidence     text not null check (confidence in ('sure', 'probable')),
  via            text not null check (via in ('doi', 'isbn', 'title', 'title-start', 'title-only', 'short-title', 'edition')),
  status         text not null default 'auto' check (status in ('auto', 'confirmed', 'rejected')),
  doi            text check (char_length(doi) <= 300),
  isbn           text check (char_length(isbn) <= 20),
  snippet        text not null default '' check (char_length(snippet) <= 1000),
  created_at     timestamptz not null default now(),
  check (cited_item_id is null or citing_item_id <> cited_item_id),
  -- A citation with no item in the library must at least say what was cited.
  check (cited_item_id is not null or doi is not null or isbn is not null)
);

-- One row per (citing, cited) pair; one row per outside work (by DOI or ISBN) for each citing item.
create unique index item_references_pair_idx on public.item_references (citing_item_id, cited_item_id)
  where cited_item_id is not null;
create unique index item_references_outside_idx on public.item_references (citing_item_id, coalesce(doi, ''), coalesce(isbn, ''))
  where cited_item_id is null;
create index item_references_cited_idx on public.item_references (cited_item_id) where cited_item_id is not null;
create index item_references_user_idx on public.item_references (user_id);

create table public.item_reference_checks (
  item_id    uuid primary key references public.items(id) on delete cascade,
  user_id    uuid not null default auth.uid() references auth.users(id) on delete cascade,
  state      text not null check (state in ('done', 'no_text')),
  checked_at timestamptz not null default now()
);
create index item_reference_checks_user_idx on public.item_reference_checks (user_id);

alter table public.item_references enable row level security;
alter table public.item_reference_checks enable row level security;

create policy "own item references" on public.item_references for all to authenticated
  using (user_id = auth.uid())
  with check (
    user_id = auth.uid()
    and public.owns_item(citing_item_id)
    and (cited_item_id is null or public.owns_item(cited_item_id))
  );

create policy "own item reference checks" on public.item_reference_checks for all to authenticated
  using (user_id = auth.uid())
  with check (user_id = auth.uid() and public.owns_item(item_id));

grant select, insert, update, delete on public.item_references, public.item_reference_checks to authenticated;
grant select, insert, update, delete on public.item_references, public.item_reference_checks to service_role;
