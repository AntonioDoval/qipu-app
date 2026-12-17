-- Migration 016: anyone signed in sends a message; only the admin password reads or deletes them.
set role authenticated;
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-0000000000f1', false);
insert into public.feedback (message, name, email) values ('The reader is great', 'Ana', 'ana@example.com');
insert into public.feedback (message) values ('Anonymous idea');

-- the sender cannot read messages, not even their own
do $$ declare refused boolean := false; begin
  begin perform 1 from public.feedback; exception when insufficient_privilege then refused := true; end;
  if not refused then raise exception 'authenticated can read feedback'; end if;
end $$;

-- an empty message is refused
do $$ declare refused boolean := false; begin
  begin insert into public.feedback (message) values ('   '); exception when check_violation then refused := true; end;
  if not refused then raise exception 'an empty message was accepted'; end if;
end $$;

-- the app cannot set the password
do $$ declare refused boolean := false; begin
  begin perform public.set_admin_password('anything-long'); exception when insufficient_privilege then refused := true; end;
  if not refused then raise exception 'authenticated can set the admin password'; end if;
end $$;
reset role;

set role anon;
do $$ declare refused boolean := false; begin
  begin insert into public.feedback (message) values ('spam'); exception when insufficient_privilege then refused := true; end;
  if not refused then raise exception 'anon can send feedback'; end if;
end $$;
do $$ declare refused boolean := false; begin
  begin perform public.feedback_for_admin('x'); exception when insufficient_privilege then refused := true; end;
  if not refused then raise exception 'anon can call feedback_for_admin'; end if;
end $$;
reset role;

-- with no password set, nothing opens
set role authenticated;
do $$ declare refused boolean := false; begin
  begin perform public.feedback_for_admin(''); exception when sqlstate '28P01' then refused := true; end;
  if not refused then raise exception 'feedback opened with no password set'; end if;
end $$;
reset role;

-- the owner sets it (as in Supabase's SQL editor); a short one is refused
do $$ declare refused boolean := false; begin
  begin perform public.set_admin_password('short'); exception when others then refused := true; end;
  if not refused then raise exception 'a short admin password was accepted'; end if;
end $$;
select public.set_admin_password('test-password-1');
select public.set_admin_password('test-password-2');   -- replaces it
do $$ begin
  if (select count(*) from private.admin_password) <> 1 then raise exception 'expected one admin password row'; end if;
  if exists (select 1 from private.admin_password where hash like '%test-password%' or salt like '%test-password%') then
    raise exception 'the password is stored in plain text';
  end if;
end $$;

set role authenticated;
do $$ declare refused boolean := false; begin
  begin perform public.feedback_for_admin('test-password-1'); exception when sqlstate '28P01' then refused := true; end;
  if not refused then raise exception 'the old password still works'; end if;
end $$;
do $$ declare n integer; first_message text; begin
  select count(*) into n from public.feedback_for_admin('test-password-2');
  if n <> 2 then raise exception 'expected 2 messages, got %', n; end if;
  select message into first_message from public.feedback_for_admin('test-password-2') limit 1;
  if first_message is null then raise exception 'messages came back empty'; end if;
end $$;
do $$ declare refused boolean := false; begin
  begin perform public.delete_feedback_for_admin('wrong-password', gen_random_uuid()); exception when sqlstate '28P01' then refused := true; end;
  if not refused then raise exception 'delete worked with a wrong password'; end if;
end $$;
select public.delete_feedback_for_admin('test-password-2', (select id from public.feedback_for_admin('test-password-2') where message = 'Anonymous idea'));
do $$ begin
  if (select count(*) from public.feedback_for_admin('test-password-2')) <> 1 then raise exception 'delete did not remove the message'; end if;
end $$;
reset role;

-- leave no password behind for later test files
delete from private.admin_password;
delete from public.feedback;
