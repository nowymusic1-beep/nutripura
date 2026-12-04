create table if not exists public.klap_orders (
 id uuid primary key, token_hash text not null unique, email text not null, customer jsonb not null,
 items jsonb not null, subtotal integer not null, discount integer not null, shipping integer not null,
 amount integer not null check(amount = subtotal - discount + shipping and amount > 0),
 status text not null check(status in ('pending','paid','failed','refunded')),
 klap_order_id text unique, payment_ref text unique, meta_event_id text not null,
 created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
alter table public.klap_orders enable row level security;
revoke all on public.klap_orders from public, anon, authenticated;
grant select,insert,update on public.klap_orders to service_role;
notify pgrst, 'reload schema';
