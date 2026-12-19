-- Integration test with disposable identities. Never commit the transaction.
begin;
do $test$
declare
  a uuid := gen_random_uuid();
  b uuid := gen_random_uuid();
  c uuid := gen_random_uuid();
  guest uuid := gen_random_uuid();
  ref text := gen_random_uuid()::text;
begin
  insert into auth.users(id) values(a),(b),(c);
  set local role authenticated;
  perform set_config('request.jwt.claims',json_build_object('sub',a,'role','authenticated')::text,true);
  insert into public.handles(handle) values('test_' || left(md5(a::text),16));
  insert into public.sky_profiles(identity_key,profile) values(guest,'{"name":"Local"}');
  update public.sky_profiles set profile='{"name":"Nome"}',updated_at=now() where owner=a;
  if not found then raise exception 'profile update failed'; end if;
  insert into public.bookmarks(code,name) values(ref,'Grupo') on conflict(owner,code) do nothing;
  if not exists(select 1 from public.sky_profiles where owner=a and identity_key=guest and profile->>'name'='Nome') then
    raise exception 'identity changed';
  end if;
  perform set_config('request.jwt.claims',json_build_object('sub',b,'role','authenticated')::text,true);
  if exists(select 1 from public.sky_profiles where owner=a) or exists(select 1 from public.bookmarks where owner=a) then
    raise exception 'cross-account disclosure';
  end if;
  update public.sky_profiles set profile='{}' where owner=a;
  if found then raise exception 'cross-account update'; end if;
  insert into public.handles(handle) values('test_' || left(md5(b::text),16));
  insert into public.contacts(recipient) values(a);
  update public.contacts set accepted=true where recipient=a;
  if found then raise exception 'self acceptance'; end if;
  perform set_config('request.jwt.claims',json_build_object('sub',a,'role','authenticated')::text,true);
  update public.contacts set accepted=true where sender=b and recipient=a;
  if not found then raise exception 'friend acceptance'; end if;
  insert into public.letters(recipient,body) values(b,ref);
  perform set_config('request.jwt.claims',json_build_object('sub',b,'role','authenticated')::text,true);
  if not exists(select 1 from public.letters where sender=a and body=ref) then raise exception 'missing message'; end if;
  perform set_config('request.jwt.claims',json_build_object('sub',c,'role','authenticated')::text,true);
  if exists(select 1 from public.letters where sender=a and body=ref) then raise exception 'unrelated reader'; end if;
  reset role;
end $test$;
select 'account isolation, bookmarks, friendship and private messages OK' as result;
rollback;
