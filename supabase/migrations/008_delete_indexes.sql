-- ═══════════════════════════════════════════════════════════════════════════════
-- Qipu — Migration 008: faster deletes
--
-- When an item is deleted for good, Postgres also removes the rows that point to it
-- (its annotations, its "recently opened" row…). To find them it needs an index on the
-- column that points to the item. Two were missing:
--   · annotations: the old index only covered annotations NOT in the trash, so finding
--     all of an item's annotations meant reading the whole table, once per item.
--     It becomes an index on every annotation (it still serves the old use).
--   · item_activity: no index by item at all.
-- Only indexes change; no data is touched.
-- ═══════════════════════════════════════════════════════════════════════════════

drop index if exists public.annotations_item_idx;
create index annotations_item_idx on public.annotations(item_id);

create index if not exists item_activity_item_idx on public.item_activity(item_id);
