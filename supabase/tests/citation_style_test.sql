-- Citation style (migration 014): APA by default; each user changes only their own; "custom" needs a style.
insert into auth.users (id, email) values ('00000000-0000-0000-0000-0000000000c1', 'c1@example.com');
insert into auth.users (id, email) values ('00000000-0000-0000-0000-0000000000c2', 'c2@example.com');

set role authenticated;
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-0000000000c1', false);

do $$
declare
  n integer;
begin
  if (select citation_style from public.profiles where id = '00000000-0000-0000-0000-0000000000c1') <> 'apa' then
    raise exception 'expected APA by default';
  end if;

  update public.profiles set citation_style = 'modern-language-association';
  get diagnostics n = row_count;
  if n <> 1 then raise exception 'expected to change only my own profile, changed %', n; end if;

  begin
    update public.profiles set citation_style = 'custom', custom_style = null;
    raise exception 'custom without a style was accepted';
  exception when check_violation then null;
  end;

  begin
    update public.profiles set citation_style = 'APA; drop table';
    raise exception 'a malformed style id was accepted';
  exception when check_violation then null;
  end;

  update public.profiles set citation_style = 'custom', custom_style = '<style xmlns="http://purl.org/net/xbiblio/csl"/>';
end $$;

reset role;

do $$
begin
  if (select citation_style from public.profiles where id = '00000000-0000-0000-0000-0000000000c2') <> 'apa' then
    raise exception 'another user''s style changed';
  end if;
end $$;
