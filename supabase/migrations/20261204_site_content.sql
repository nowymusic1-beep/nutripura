-- Contenido editable de la portada (textos y colores de fondo por sección).
create table if not exists public.site_content (
  id text primary key,
  data jsonb not null default '{}'::jsonb,
  updated_by text,
  updated_at timestamptz not null default now()
);
-- Copia de cada versión anterior, por si hay que volver atrás.
create table if not exists public.site_content_history (
  id bigint generated always as identity primary key,
  saved_at timestamptz not null default now(),
  saved_by text,
  data jsonb not null
);
alter table public.site_content enable row level security;
alter table public.site_content_history enable row level security;
-- Sin políticas: solo accede el servidor con la service role.
insert into public.site_content (id, data) values ('home', '{}'::jsonb) on conflict (id) do nothing;
