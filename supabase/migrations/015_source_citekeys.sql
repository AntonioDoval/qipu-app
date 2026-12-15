-- ═══════════════════════════════════════════════════════════════════════════════
-- Qipu — Migration 015: sources get citekeys too
--
-- Notes cite references and sources the same way, with Pandoc's citation form
-- ([@mauss1925, p. 81], [@donar2026, ¶4]), so every source needs a stable key like
-- bibliography items have: the first author's surname (or the alias, or the
-- organisation), else the title's first word, plus the year ("nd" without one).
--
-- 1. The rule "only bibliography items have a citekey" now also allows sources.
-- 2. New sources get a key when they are created (same trigger as bibliography).
-- 3. Existing sources get one now, oldest first, never taking a key in use.
-- No new tables or functions: existing permissions (003) still apply.
-- ═══════════════════════════════════════════════════════════════════════════════

alter table public.items drop constraint items_citekey_bibliography;
alter table public.items add constraint items_citekey_reference
  check (citekey is null or kind in ('bibliography', 'source'));

create or replace function public.items_derive()
returns trigger language plpgsql set search_path = ''
as $$
declare
  dp    jsonb;
  y     integer;
  m     integer;
  d     integer;
  first text;
  base  text;
begin
  -- dates: csl.issued.date-parts[0] = [year, month?, day?]
  new.year := null; new.date_value := null; new.date_precision := null;
  dp := new.csl #> '{issued,date-parts,0}';
  if jsonb_typeof(dp) = 'array' and coalesce(dp ->> 0, '') ~ '^-?[0-9]{1,4}$' then
    y := (dp ->> 0)::integer;
    new.year := y;
    m := case when coalesce(dp ->> 1, '') ~ '^[0-9]{1,2}$' and (dp ->> 1)::integer between 1 and 12
              then (dp ->> 1)::integer end;
    d := case when m is not null and coalesce(dp ->> 2, '') ~ '^[0-9]{1,2}$' then (dp ->> 2)::integer end;
    begin
      new.date_value := make_date(y, coalesce(m, 1), coalesce(d, 1));
      new.date_precision := case when d is not null then 'day' when m is not null then 'month' else 'year' end;
    exception when others then
      new.date_value := null; new.date_precision := 'year';
    end;
  end if;

  -- people: authors, then editors, then interviewers
  with people as (
    select r.role_ord, a.ord, a.p
    from (values ('author', 1), ('editor', 2), ('interviewer', 3)) as r(role, role_ord)
    cross join lateral jsonb_array_elements(
      case when jsonb_typeof(new.csl -> r.role) = 'array' then new.csl -> r.role else '[]'::jsonb end
    ) with ordinality as a(p, ord)
    where jsonb_typeof(a.p) = 'object'
  )
  select
    coalesce(string_agg(btrim(concat_ws(' ', p ->> 'given', p ->> 'family', p ->> 'literal')), '; '
                        order by role_ord, ord), ''),
    (array_agg(coalesce(p ->> 'family', p ->> 'literal') order by role_ord, ord))[1]
  into new.creators_text, first
  from people;
  new.creators_text := coalesce(new.creators_text, '');
  new.sort_creator := coalesce(public.qipu_fold(first), '');

  -- citekey: surname + year (or "nd"), lower case, letters and digits only; stable once set.
  -- Bibliography and sources (migration 015).
  if tg_op = 'INSERT' and new.kind in ('bibliography', 'source') and new.citekey is null then
    base := regexp_replace(public.qipu_fold(coalesce(first, split_part(new.title, ' ', 1))), '[^a-z0-9]', '', 'g');
    if base = '' then base := 'ref'; end if;
    base := left(base, 40) || coalesce(new.year::text, 'nd');
    new.citekey := public.next_citekey(base);
  end if;
  return new;
end $$;

-- Keys for the sources that already exist, per user (this runs without row-level security,
-- so the free key is checked among that user's own items). Giving a key is not an edit: their
-- "modified" date and revision stay as they are.
alter table public.items disable trigger items_touch;

do $$
declare
  r     record;
  base  text;
  k     text;
  n     integer;
begin
  for r in
    select i.id, i.user_id, i.title, i.year,
           (select coalesce(p ->> 'family', p ->> 'literal')
              from (values ('author', 1), ('editor', 2), ('interviewer', 3)) as roles(role, ord)
              cross join lateral jsonb_array_elements(
                case when jsonb_typeof(i.csl -> roles.role) = 'array' then i.csl -> roles.role else '[]'::jsonb end
              ) with ordinality as a(p, pos)
              where jsonb_typeof(a.p) = 'object' and coalesce(p ->> 'family', p ->> 'literal') is not null
              order by roles.ord, a.pos limit 1) as first
    from public.items i
    where i.kind = 'source' and i.citekey is null
    order by i.created_at, i.id
  loop
    base := regexp_replace(public.qipu_fold(coalesce(r.first, split_part(r.title, ' ', 1))), '[^a-z0-9]', '', 'g');
    if base = '' then base := 'ref'; end if;
    base := left(base, 40) || coalesce(r.year::text, 'nd');
    n := 0;
    loop
      k := base || case when n = 0 then '' when n < 26 then chr(97 + n) else chr(96 + n / 26) || chr(97 + n % 26) end;
      exit when not exists (select 1 from public.items where user_id = r.user_id and citekey = k);
      n := n + 1;
    end loop;
    update public.items set citekey = k where id = r.id;
  end loop;
end $$;

alter table public.items enable trigger items_touch;
