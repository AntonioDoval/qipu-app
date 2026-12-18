-- Portuguese (migration 017): a profile's language can be es, en or pt, and nothing else.
insert into auth.users (id, email) values ('00000000-0000-0000-0000-0000000000b7', 'f1@example.com');

set role authenticated;
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-0000000000b7', false);

do $$
begin
  if (select locale from public.profiles where id = '00000000-0000-0000-0000-0000000000b7') <> 'es' then
    raise exception 'expected Spanish by default';
  end if;

  update public.profiles set locale = 'pt';
  update public.profiles set locale = 'en';

  begin
    update public.profiles set locale = 'fr';
    raise exception 'a language Qipu does not have was accepted';
  exception when check_violation then null;
  end;
end $$;

reset role;
