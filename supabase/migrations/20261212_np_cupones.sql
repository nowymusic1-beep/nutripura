-- Cupones de descuento que el cliente canjea en el carrito (se administran en /admin › Cupones).
-- El % se aplica al total de productos (después de los packs) y reemplaza al 10 % web; no se suman.
create table if not exists public.np_cupones (
  codigo text primary key check (codigo ~ '^[A-Z0-9_-]{3,30}$'),
  porcentaje integer not null check (porcentaje between 1 and 90),
  activo boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
alter table public.np_cupones enable row level security;
-- Sin políticas: solo accede el servidor con la service role.
