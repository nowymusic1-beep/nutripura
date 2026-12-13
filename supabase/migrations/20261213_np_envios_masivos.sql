-- Envío de correos desde /admin con Resend (carritos, pagos pendientes, seguimiento, feedback, recuperar clientes, contactos).
create table if not exists public.np_envios_masivos (
  id bigint generated always as identity primary key,
  created_at timestamptz not null default now(),
  admin text,
  tipo text not null default 'contactos',
  asunto text not null,
  mensaje text not null,
  prueba boolean not null default false,
  destinatarios integer not null default 0,
  enviados integer not null default 0,
  fallidos integer not null default 0,
  estado text not null default 'enviando',
  error text,
  terminado_at timestamptz
);
create index if not exists np_envios_masivos_created_idx on public.np_envios_masivos (created_at desc);

-- Un registro por destinatario de cada envío.
create table if not exists public.np_envios_masivos_log (
  id bigint generated always as identity primary key,
  envio_id bigint not null references public.np_envios_masivos(id) on delete cascade,
  email text not null,
  estado text not null,
  resend_id text,
  error text,
  updated_at timestamptz not null default now(),
  unique (envio_id, email)
);

create index if not exists np_envios_masivos_log_email_idx on public.np_envios_masivos_log (email);

alter table public.np_envios_masivos enable row level security;
alter table public.np_envios_masivos_log enable row level security;
-- Sin políticas: solo accede el servidor con la service role.
