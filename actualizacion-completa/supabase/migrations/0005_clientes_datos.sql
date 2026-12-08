-- Clientes cargados desde Excel: un cliente = Cliente + Razón social + Localidad.
-- Los nombres se repiten entre locales distintos, por eso se reemplaza la unicidad por nombre.
alter table public.clientes
  add column if not exists razon_social    text,
  add column if not exists departamento    text,
  add column if not exists localidad       text,
  add column if not exists companias       text[] not null default '{}',
  add column if not exists marcas          text[] not null default '{}',
  add column if not exists distribuidores  text[] not null default '{}';

drop index if exists public.clientes_nombre_uk;

alter table public.clientes
  add column if not exists clave_unica text generated always as (
    lower(btrim(nombre)) || '|' || lower(btrim(coalesce(razon_social, ''))) || '|' || lower(btrim(coalesce(localidad, '')))
  ) stored;

create unique index if not exists clientes_clave_uk on public.clientes (clave_unica);
create index if not exists clientes_dep_loc_idx on public.clientes (departamento, localidad);
create index if not exists clientes_companias_gin on public.clientes using gin (companias);
create index if not exists clientes_distribuidores_gin on public.clientes using gin (distribuidores);

-- Opciones de los filtros del formulario "Nueva cabecera" (una sola consulta, respeta RLS).
create or replace function public.fn_filtros_clientes() returns jsonb
language sql stable security invoker set search_path = public as $$
  select jsonb_build_object(
    'departamentos', coalesce((
      select jsonb_agg(jsonb_build_object('nombre', d, 'localidades', coalesce(l, '[]'::jsonb)) order by d)
      from (
        select departamento as d, jsonb_agg(distinct localidad) filter (where localidad is not null) as l
        from public.clientes where activo and departamento is not null group by departamento
      ) x), '[]'::jsonb),
    'companias', coalesce((select jsonb_agg(c order by c) from (select distinct unnest(companias) as c from public.clientes where activo) y), '[]'::jsonb),
    'distribuidores', coalesce((select jsonb_agg(d order by d) from (select distinct unnest(distribuidores) as d from public.clientes where activo) z), '[]'::jsonb)
  )
$$;
grant execute on function public.fn_filtros_clientes() to authenticated;
