-- Migration 013: the PDF text search in small steps, so it stays within the database's time limit.
--
-- Measured on the real library (541 PDFs, 52,514 pages; "trabajo" on 17,712 of them), 012 still
-- took 5.5 s cold and 2.6 s warm before checking ownership, and about 2.4 s more for that check:
-- row-level security on item_pages calls owns_item() (security definer, so it can't be folded into
-- the query) once per matching page. Together they ran past the 8-second limit.
--
-- 1. Ownership once per item, not once per page. Both functions run as their owner (security
--    definer) and keep to the caller's own, non-deleted items explicitly (items.user_id =
--    auth.uid()), so they find exactly what row-level security would allow, without the per-row
--    check. Not for anonymous visitors.
-- 2. Two steps. search_pages only finds: each matching item's first three matching pages and how
--    many pages match (no passages, so it is quick). page_passages then makes the passages for
--    given pages, a batch at a time (100 pages at most per call), going straight to each page by
--    its key, without searching again. The app asks for the batches one after another.
-- 3. only_items: the app sends the items that pass the library's source filters (e.g. sources
--    only), so a narrowed search looks at fewer pages.

drop function if exists public.search_pages(text, uuid[]);

create function public.search_pages(tsq text, only_items uuid[] default null)
returns table (item_id uuid, page integer, page_count integer)
language sql stable security definer set search_path = ''
as $$
  with query as (select to_tsquery('public.qipu', tsq) as q),
  mine as (
    select i.id from public.items i
    where i.user_id = auth.uid()
      and i.deleted_at is null
      and (only_items is null or i.id = any(only_items))
  ),
  found as (
    select p.item_id, p.page,
           (count(*) over (partition by p.item_id))::integer as page_count,
           row_number() over (partition by p.item_id order by p.page) as best
    from public.item_pages p
    join mine on mine.id = p.item_id
    cross join query
    where p.search_vector @@ query.q
  )
  select f.item_id, f.page, f.page_count from found f
  where f.best <= 3
  order by f.item_id, f.page
$$;

create function public.page_passages(tsq text, item_ids uuid[], pages integer[])
returns table (item_id uuid, page integer, passages text)
language sql stable security definer set search_path = ''
as $$
  with query as (select to_tsquery('public.qipu', tsq) as q),
  wanted as (
    select distinct w.item_id, w.page from unnest(item_ids, pages) as w(item_id, page) limit 100
  )
  select p.item_id, p.page,
         -- Passages are separated by ⟪⟫; matched words are marked ⟦ ⟧.
         ts_headline('public.qipu', p.text, query.q,
                     'MaxFragments=5, MaxWords=28, MinWords=10, StartSel=⟦, StopSel=⟧, FragmentDelimiter=⟪⟫') as passages
  from wanted w
  join public.item_pages p on p.item_id = w.item_id and p.page = w.page
  join public.items i on i.id = p.item_id and i.user_id = auth.uid() and i.deleted_at is null
  cross join query
  order by p.item_id, p.page
$$;

revoke all on function public.search_pages(text, uuid[]) from public, anon;
grant execute on function public.search_pages(text, uuid[]) to authenticated, service_role;
revoke all on function public.page_passages(text, uuid[], integer[]) from public, anon;
grant execute on function public.page_passages(text, uuid[], integer[]) to authenticated, service_role;
