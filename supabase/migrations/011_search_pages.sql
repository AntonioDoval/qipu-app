-- Migration 011: every passage of a search in the text of PDFs.
--
-- search_library (002) returns only the best few matches. The library now lists every passage
-- under each item ("+ 5 more"), so this function returns every page that matches, with up to
-- five passages from each page.
--
-- The app builds the query itself (src/lib/searchWords.ts → toTsQuery): every word quoted, only
-- letters and digits, so what a person types can't break it. Titles, authors, notes, pasted texts
-- and annotations are searched in the browser with the same rules; only PDF pages live here.
--
-- Runs with the caller's rights, so row-level security applies (a person only finds their own pages).

create or replace function public.search_pages(tsq text, only_items uuid[] default null)
returns table (item_id uuid, page integer, passages text)
language sql stable set search_path = ''
as $$
  with query as (select to_tsquery('public.qipu', tsq) as q)
  select p.item_id, p.page,
         -- Passages are separated by ⟪⟫; matched words are marked ⟦ ⟧.
         ts_headline('public.qipu', p.text, query.q,
                     'MaxFragments=5, MaxWords=28, MinWords=10, StartSel=⟦, StopSel=⟧, FragmentDelimiter=⟪⟫') as passages
  from public.item_pages p join public.items i on i.id = p.item_id, query
  where i.deleted_at is null
    and p.search_vector @@ query.q
    and (only_items is null or p.item_id = any(only_items))
  order by p.item_id, p.page
  limit 3000
$$;

revoke all on function public.search_pages(text, uuid[]) from public, anon;
grant execute on function public.search_pages(text, uuid[]) to authenticated, service_role;
