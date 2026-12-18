begin;
create table public.handles(
 id uuid primary key default auth.uid() references auth.users on delete cascade,
 handle text unique not null check(handle ~ '^[a-z0-9_]{3,24}$')
);
create table public.contacts(
 sender uuid default auth.uid() references public.handles on delete cascade,
 recipient uuid references public.handles on delete cascade,
 accepted boolean not null default false,
 primary key(sender,recipient),check(sender<>recipient)
);
create unique index one_pair on public.contacts(least(sender,recipient),greatest(sender,recipient));
create table public.letters(
 id bigint generated always as identity primary key,
 sender uuid not null default auth.uid() references public.handles on delete cascade,
 recipient uuid not null references public.handles on delete cascade,
 body text not null check(length(trim(body)) between 1 and 1600),
 created_at timestamptz not null default now()
);
create index inbox on public.letters(recipient,sender,id desc);
create table public.bookmarks(
 owner uuid default auth.uid() references auth.users on delete cascade,
 code text check(code ~ '^[-a-z0-9]{8,50}$'),
 name text not null check(length(name) between 1 and 32),
 primary key(owner,code)
);
alter table public.handles enable row level security;
alter table public.contacts enable row level security;
alter table public.letters enable row level security;
alter table public.bookmarks enable row level security;
revoke all on public.handles,public.contacts,public.letters,public.bookmarks from public,anon,authenticated;
grant select on public.handles,public.contacts,public.letters,public.bookmarks to authenticated;
grant insert(handle) on public.handles to authenticated;
grant insert(recipient), update(accepted), delete on public.contacts to authenticated;
grant insert(recipient,body), delete on public.letters to authenticated;
grant insert(code,name), update(name), delete on public.bookmarks to authenticated;
create policy find_users on public.handles for select to authenticated using(true);
create policy set_name on public.handles for insert to authenticated with check(id=auth.uid());
create policy see_requests on public.contacts for select to authenticated using(auth.uid() in(sender,recipient));
create policy send_request on public.contacts for insert to authenticated with check(sender=auth.uid() and not accepted);
create policy accept_request on public.contacts for update to authenticated using(recipient=auth.uid()) with check(recipient=auth.uid());
create policy remove_contact on public.contacts for delete to authenticated using(auth.uid() in(sender,recipient));
create policy read_private on public.letters for select to authenticated using(auth.uid() in(sender,recipient));
create policy remove_own on public.letters for delete to authenticated using(auth.uid()=sender);
create policy write_private on public.letters for insert to authenticated with check(sender=auth.uid() and exists(
 select 1 from public.contacts c where c.accepted and
 ((c.sender=auth.uid() and c.recipient=letters.recipient) or (c.recipient=auth.uid() and c.sender=letters.recipient))));
create policy own_groups on public.bookmarks to authenticated using(owner=auth.uid()) with check(owner=auth.uid());
commit;
