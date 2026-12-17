-- ═══════════════════════════════════════════════════════════════════════════════
-- Qipu — Migration 016: comments and suggestions
--
-- Settings → Help and suggestions sends a message, with an optional name and email.
-- Nothing else is kept with it (not even who sent it), so leaving name and email empty
-- really is anonymous.
--
-- 1. public.feedback: anyone signed in can add a message; nobody can read them directly.
-- 2. private.admin_password: one salted SHA-256 hash. No role can read it. The password
--    itself is never written here (this repository is public): the developer sets it once
--    in Supabase's SQL editor with  select public.set_admin_password('…');
-- 3. feedback_for_admin / delete_feedback_for_admin: the /admin page reads and deletes
--    messages by giving the password. A wrong password waits a second before failing,
--    to slow down guessing.
-- ═══════════════════════════════════════════════════════════════════════════════

create table public.feedback (
  id         uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  message    text not null check (char_length(btrim(message)) between 1 and 5000),
  name       text check (char_length(name) <= 200),
  email      text check (char_length(email) <= 320)
);

alter table public.feedback enable row level security;

create policy "signed-in people can send a message" on public.feedback
  for insert to authenticated with check (true);

grant insert on public.feedback to authenticated;
grant select, insert, delete on public.feedback to service_role;

create schema if not exists private;

create table private.admin_password (
  only_one   boolean primary key default true check (only_one),
  salt       text not null,
  hash       text not null,
  updated_at timestamptz not null default now()
);
revoke all on private.admin_password from public, anon, authenticated;

create or replace function private.admin_password_ok(p_password text)
returns boolean language sql stable security definer set search_path = ''
as $$
  select exists (
    select 1 from private.admin_password a
    where a.hash = encode(sha256(convert_to(a.salt || coalesce(p_password, ''), 'UTF8')), 'hex')
  )
$$;
revoke all on function private.admin_password_ok(text) from public, anon, authenticated;

-- Only for the database owner (Supabase's SQL editor): no app role may call it.
create or replace function public.set_admin_password(p_password text)
returns void language plpgsql security definer set search_path = ''
as $$
declare
  s text := gen_random_uuid()::text;
begin
  if char_length(coalesce(p_password, '')) < 8 then
    raise exception 'The password needs at least 8 characters';
  end if;
  insert into private.admin_password (only_one, salt, hash, updated_at)
  values (true, s, encode(sha256(convert_to(s || p_password, 'UTF8')), 'hex'), now())
  on conflict (only_one) do update
    set salt = excluded.salt, hash = excluded.hash, updated_at = now();
end $$;
revoke all on function public.set_admin_password(text) from public, anon, authenticated, service_role;

create or replace function public.feedback_for_admin(p_password text)
returns setof public.feedback language plpgsql security definer set search_path = ''
as $$
begin
  if not private.admin_password_ok(p_password) then
    perform pg_sleep(1);
    raise exception 'Wrong password' using errcode = '28P01';
  end if;
  return query select f.* from public.feedback f order by f.created_at desc;
end $$;
revoke all on function public.feedback_for_admin(text) from public, anon;
grant execute on function public.feedback_for_admin(text) to authenticated, service_role;

create or replace function public.delete_feedback_for_admin(p_password text, p_id uuid)
returns void language plpgsql security definer set search_path = ''
as $$
begin
  if not private.admin_password_ok(p_password) then
    perform pg_sleep(1);
    raise exception 'Wrong password' using errcode = '28P01';
  end if;
  delete from public.feedback where id = p_id;
end $$;
revoke all on function public.delete_feedback_for_admin(text, uuid) from public, anon;
grant execute on function public.delete_feedback_for_admin(text, uuid) to authenticated, service_role;
