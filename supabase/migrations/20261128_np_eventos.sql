-- Seguimiento propio de la tienda: visitas, origen del tráfico (vectores), clics y embudo.
-- Aditivo: no borra datos. La tabla ya existía vacía; se completan columnas, índices y permisos.

create table if not exists public.np_eventos (
  id bigint generated always as identity primary key,
  created_at timestamptz not null default now(),
  session_id text,
  tipo text not null,
  pagina text,
  producto text,
  elemento text,
  valor numeric,
  detalle jsonb,
  user_agent text,
  referrer text
);

alter table public.np_eventos
  add column if not exists visitor_id text,
  add column if not exists origen text,      -- utm_source, o dominio del referrer, o 'directo'
  add column if not exists medio text,       -- utm_medium (cpc, social, email, organico, referral…)
  add column if not exists plataforma text,  -- meta, tiktok, google, mercadolibre, whatsapp, instagram, directo, otro
  add column if not exists campana text,
  add column if not exists contenido text,
  add column if not exists termino text,
  add column if not exists dispositivo text; -- movil, tablet, escritorio

create index if not exists np_eventos_visitor_idx on public.np_eventos (visitor_id);
create index if not exists np_eventos_plataforma_idx on public.np_eventos (plataforma, created_at desc);
create index if not exists np_eventos_tipo_created_idx on public.np_eventos (tipo, created_at desc);

-- Solo escribe el endpoint /api/track (service role), que valida y acota los datos.
-- Se elimina la inserción directa de anon para que nadie pueda llenar la tabla desde fuera.
alter table public.np_eventos enable row level security;
drop policy if exists np_eventos_insert_anon on public.np_eventos;
revoke all on public.np_eventos from anon, authenticated;

-- Resumen para el panel de administración.
create or replace function public.np_resumen(p_dias int default 30)
returns jsonb
language sql
stable
set search_path = public
as $$
  with e as (
    select * from public.np_eventos
    where created_at >= now() - make_interval(days => greatest(1, least(coalesce(p_dias, 30), 365)))
  ),
  por_sesion as (
    select session_id,
           coalesce(max(plataforma), 'directo') as plataforma,
           coalesce(max(origen), 'directo') as origen,
           coalesce(max(campana), '(sin campaña)') as campana,
           bool_or(tipo = 'ver_producto') as vio_producto,
           bool_or(tipo = 'agregar_carrito') as agrego,
           bool_or(tipo = 'iniciar_pago') as inicio_pago,
           bool_or(tipo = 'compra') as compro,
           bool_or(tipo = 'click_mercadolibre') as fue_ml
    from e where session_id is not null group by session_id
  )
  select jsonb_build_object(
    'totales', (select jsonb_build_object(
        'visitantes', count(distinct visitor_id),
        'sesiones', count(distinct session_id),
        'paginas_vistas', count(*) filter (where tipo = 'pagina'),
        'clics', count(*) filter (where tipo like 'click%'),
        'ver_producto', count(distinct session_id) filter (where tipo = 'ver_producto'),
        'agregar_carrito', count(distinct session_id) filter (where tipo = 'agregar_carrito'),
        'iniciar_pago', count(distinct session_id) filter (where tipo = 'iniciar_pago'),
        'compras', count(distinct session_id) filter (where tipo = 'compra'),
        'clics_mercadolibre', count(*) filter (where tipo = 'click_mercadolibre')
      ) from e),
    'plataformas', coalesce((select jsonb_agg(x order by (x->>'sesiones')::int desc) from (
        select jsonb_build_object('nombre', plataforma, 'sesiones', count(*), 'carrito', count(*) filter (where agrego),
               'pago', count(*) filter (where inicio_pago), 'compras', count(*) filter (where compro),
               'mercadolibre', count(*) filter (where fue_ml)) x
        from por_sesion group by plataforma) t), '[]'::jsonb),
    'origenes', coalesce((select jsonb_agg(x order by (x->>'sesiones')::int desc) from (
        select jsonb_build_object('nombre', origen, 'sesiones', count(*), 'compras', count(*) filter (where compro)) x
        from por_sesion group by origen order by count(*) desc limit 15) t), '[]'::jsonb),
    'campanas', coalesce((select jsonb_agg(x order by (x->>'sesiones')::int desc) from (
        select jsonb_build_object('nombre', campana, 'sesiones', count(*), 'carrito', count(*) filter (where agrego),
               'compras', count(*) filter (where compro)) x
        from por_sesion where campana <> '(sin campaña)' group by campana order by count(*) desc limit 15) t), '[]'::jsonb),
    'clics', coalesce((select jsonb_agg(x order by (x->>'clics')::int desc) from (
        select jsonb_build_object('elemento', elemento, 'tipo', tipo, 'clics', count(*)) x
        from e where tipo like 'click%' and elemento is not null
        group by elemento, tipo order by count(*) desc limit 20) t), '[]'::jsonb),
    'paginas', coalesce((select jsonb_agg(x order by (x->>'vistas')::int desc) from (
        select jsonb_build_object('pagina', pagina, 'vistas', count(*), 'sesiones', count(distinct session_id)) x
        from e where tipo = 'pagina' group by pagina order by count(*) desc limit 15) t), '[]'::jsonb),
    'dispositivos', coalesce((select jsonb_agg(x) from (
        select jsonb_build_object('nombre', coalesce(dispositivo, 'desconocido'), 'sesiones', count(distinct session_id)) x
        from e group by dispositivo) t), '[]'::jsonb),
    'dias', coalesce((select jsonb_agg(x order by x->>'dia') from (
        select jsonb_build_object('dia', dia, 'sesiones', n) x from (
          select to_char(created_at at time zone 'America/Santiago', 'YYYY-MM-DD') as dia,
                 count(distinct session_id) as n
          from e group by 1) q) t), '[]'::jsonb)
  );
$$;

revoke all on function public.np_resumen(int) from public, anon, authenticated;
grant execute on function public.np_resumen(int) to service_role;
