create table public.orbita_spaces (
 id text primary key check(length(id)=64),
 payload text not null check(length(payload)<=3500000),
 updated_at timestamptz default now()
);
alter table public.orbita_spaces enable row level security;
revoke all on public.orbita_spaces from public,anon,authenticated;
grant select, insert, update on public.orbita_spaces to anon;
create policy backend_only on public.orbita_spaces for all to anon using (
 encode(sha256(convert_to(current_setting('request.headers',true)::json->>'x-orbita-store','UTF8')),'hex')=':sha256'
);
create index by_recipient on public.contacts(recipient);
create index by_sender on public.letters(sender,recipient,id desc);
