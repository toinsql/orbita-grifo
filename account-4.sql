begin;
create table if not exists public.sky_profiles(
 owner uuid primary key default auth.uid() references auth.users on delete cascade,
 identity_key uuid not null unique,
 profile jsonb not null check(jsonb_typeof(profile)='object' and octet_length(profile::text)<20000),
 updated_at timestamptz not null default now()
);
alter table public.sky_profiles enable row level security;
revoke all on public.sky_profiles from public, anon, authenticated;
grant select,insert(identity_key,profile),update(profile,updated_at) on public.sky_profiles to authenticated;
drop policy if exists sky_self on public.sky_profiles;
create policy sky_self on public.sky_profiles for all to authenticated using(owner=(select auth.uid())) with check(owner=(select auth.uid()));
create index if not exists sky_sent on public.letters(sender,recipient,id desc);
create index if not exists sky_contacts_incoming on public.contacts(recipient,accepted);
create schema if not exists sky_internal;
revoke all on schema sky_internal from public,anon;
grant usage on schema sky_internal to authenticated;
create or replace function sky_internal.delete_own_account() returns void
language plpgsql security definer set search_path='' as $$
begin
 if auth.uid() is null or not exists (
   select 1 from auth.sessions s where s.id=(auth.jwt()->>'session_id')::uuid
   and s.user_id=auth.uid() and s.created_at >= now()-interval '5 minutes'
 ) then
   raise exception 'Entre novamente para excluir sua conta';
 end if;
 delete from auth.users where id=auth.uid();
end;
$$;
revoke all on function sky_internal.delete_own_account() from public,anon;
grant execute on function sky_internal.delete_own_account() to authenticated;
create or replace function public.sky_delete_account() returns void
language sql security invoker set search_path='' as $$
 select sky_internal.delete_own_account();
$$;
revoke all on function public.sky_delete_account() from public,anon;
grant execute on function public.sky_delete_account() to authenticated;
commit;
