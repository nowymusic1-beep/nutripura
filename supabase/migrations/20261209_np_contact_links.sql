create table if not exists public.np_contact_links (
  id integer primary key check (id = 1),
  links jsonb not null default '{}'::jsonb check (jsonb_typeof(links) = 'object')
);

alter table public.np_contact_links enable row level security;
revoke all on public.np_contact_links from public, anon, authenticated;
grant select, insert, update on public.np_contact_links to service_role;
