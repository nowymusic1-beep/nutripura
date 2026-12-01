-- Recordatorio de carrito abandonado: un solo correo por contacto y baja voluntaria.
alter table public.np_leads
  add column if not exists recordatorio_enviado_at timestamptz,
  add column if not exists baja boolean not null default false;
