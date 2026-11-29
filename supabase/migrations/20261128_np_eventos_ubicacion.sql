-- Ubicación aproximada y huella de IP (sin guardar la IP real).
alter table public.np_eventos
  add column if not exists ip_hash text,
  add column if not exists pais text,
  add column if not exists region text,
  add column if not exists ciudad text;

create index if not exists np_eventos_ip_hash_idx on public.np_eventos (ip_hash, created_at desc);

create or replace function public.np_ubicaciones(p_dias int default 30)
returns jsonb
language sql
stable
set search_path = public
as $$
  select coalesce(jsonb_agg(x order by (x->>'sesiones')::int desc), '[]'::jsonb) from (
    select jsonb_build_object(
      'nombre', coalesce(ciudad, 'desconocida') || coalesce(', ' || region, ''),
      'sesiones', count(distinct session_id)) x
    from public.np_eventos
    where created_at >= now() - make_interval(days => greatest(1, least(coalesce(p_dias, 30), 365)))
    group by ciudad, region order by count(distinct session_id) desc limit 15) t;
$$;
revoke all on function public.np_ubicaciones(int) from public, anon, authenticated;
grant execute on function public.np_ubicaciones(int) to service_role;
