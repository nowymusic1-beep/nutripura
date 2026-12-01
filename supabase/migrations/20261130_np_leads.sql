-- Contactos (correo y celular) pedidos para acceder al descuento web.
create table if not exists public.np_leads (
  id bigint generated always as identity primary key,
  created_at timestamptz not null default now(),
  email text not null,
  telefono text not null,
  pagina text,
  session_id text,
  visitor_id text
);
create unique index if not exists np_leads_email_idx on public.np_leads (lower(email));
alter table public.np_leads enable row level security;
-- Sin políticas: solo accede el servidor con la service role.
