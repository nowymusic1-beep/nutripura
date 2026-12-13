-- Guarda el código de cupón usado en cada pedido de Flow, para ver ventas por cupón en /admin › Resumen.
alter table public.flow_orders add column if not exists coupon text
  check (coupon is null or coupon ~ '^[A-Z0-9_-]{3,30}$');
create index if not exists flow_orders_coupon_idx on public.flow_orders (coupon) where coupon is not null;
