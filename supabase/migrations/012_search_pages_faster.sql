-- Migration 012: a lighter search_pages, so a search in a large library finishes in time.
--
-- 011 made passages (ts_headline) for every matching page, up to 3000 pages. Making passages is the
-- slow part (finding the pages is fast, with the index), and in a library of a few hundred PDFs a
-- common word matches thousands of pages: the search ran past the database's time limit and failed.
--
-- Now every matching item still comes back, with its number of matching pages (page_count), but
-- only its first three matching pages, and passages are made for 600 pages at most (the items
-- with most matching pages first). Ranking pages by relevance (ts_rank) was tried: it cost more
-- than the passages themselves. A row whose passages were not made has passages = null;
-- the app shows "also on N other pages", which opens the reader's own search.
--
-- Same name and arguments as 011, so the app works with either while the migration is applied.
-- Runs with the caller's rights, so row-level security applies (a person only finds their own pages).

drop function if exists public.search_pages(text, uuid[]);

create function public.search_pages(tsq text, only_items uuid[] default null)
returns table (item_id uuid, page integer, passages text, page_count integer)
language sql stable set search_path = ''
as $$
  with query as (select to_tsquery('public.qipu', tsq) as q),
  found as (
    select p.item_id, p.page,
           (count(*) over (partition by p.item_id))::integer as page_count,
           row_number() over (partition by p.item_id order by p.page) as best
    from public.item_pages p join public.items i on i.id = p.item_id, query
    where i.deleted_at is null
      and p.search_vector @@ query.q
      and (only_items is null or p.item_id = any(only_items))
  ),
  shown as (
    select f.item_id, f.page from found f
    where f.best <= 3
    order by f.page_count desc, f.item_id, f.best
    limit 600
  )
  select f.item_id, f.page,
         -- Passages are separated by ⟪⟫; matched words are marked ⟦ ⟧.
         case when s.item_id is not null then
           ts_headline('public.qipu', t.text, query.q,
                       'MaxFragments=5, MaxWords=28, MinWords=10, StartSel=⟦, StopSel=⟧, FragmentDelimiter=⟪⟫')
         end as passages,
         f.page_count
  from found f
  join public.item_pages t on t.item_id = f.item_id and t.page = f.page
  left join shown s on s.item_id = f.item_id and s.page = f.page
  cross join query
  where f.best <= 3
  order by f.item_id, f.page
$$;

revoke all on function public.search_pages(text, uuid[]) from public, anon;
grant execute on function public.search_pages(text, uuid[]) to authenticated, service_role;
