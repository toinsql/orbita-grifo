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
create policy sky_self on public.sky_profiles for all to authenticated using(owner=auth.uid()) with check(owner=auth.uid());
create index if not exists sky_sent on public.letters(sender,recipient,id desc);
create index if not exists sky_contacts_incoming on public.contacts(recipient,accepted);
create or replace function public.sky_delete_account() returns void
language plpgsql security definer set search_path='' as $$
begin
 if auth.uid() is null or (auth.jwt()->>'iat')::bigint < extract(epoch from now())-300 then
   raise exception 'Entre novamente para excluir sua conta';
 end if;
 delete from auth.users where id=auth.uid();
end;
$$;
revoke all on function public.sky_delete_account() from public,anon;
grant execute on function public.sky_delete_account() to authenticated;
commit;
