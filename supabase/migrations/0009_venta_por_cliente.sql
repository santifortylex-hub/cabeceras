-- 0009: si la sucursal de la cabecera no tiene ventas propias, se usa la venta del cliente (la planilla es por cliente).
create or replace view public.v_cabecera_rentabilidad as
with tc as (
  select usd_uyu from public.tipos_cambio order by fecha desc limit 1
),
cfg as (
  select
    coalesce((select valor from public.configuracion where clave = 'dias_gracia_inicio'), 60) as gracia
),
vivas as (
  select id, sucursal_id from public.cabeceras
   where estado not in ('finalizada', 'dada_de_baja')
),
uv as (
  select distinct on (v.sucursal_id, v.marca_id)
         v.sucursal_id, v.marca_id, v.periodo,
         case when v.moneda = 'USD' then v.venta_mensual_promedio * (select usd_uyu from tc)
              else v.venta_mensual_promedio end as venta_uyu
    from public.ventas_sucursal v
   order by v.sucursal_id, v.marca_id, v.periodo desc
),
n_marca as (
  select vi.sucursal_id, cm.marca_id, count(*) as n
    from vivas vi join public.cabecera_marcas cm on cm.cabecera_id = vi.id
   group by vi.sucursal_id, cm.marca_id
),
n_suc as (
  select sucursal_id, count(*) as n from vivas group by sucursal_id
),
v_marca as (
  select c.id as cabecera_id,
         sum(uv.venta_uyu / nm.n) as venta,
         max(uv.periodo) as periodo
    from public.cabeceras c
    join public.cabecera_marcas cm on cm.cabecera_id = c.id
    join uv on uv.sucursal_id = c.sucursal_id and uv.marca_id = cm.marca_id
    join n_marca nm on nm.sucursal_id = c.sucursal_id and nm.marca_id = cm.marca_id
   group by c.id
),
v_gen as (
  select c.id as cabecera_id, uv.venta_uyu / ns.n as venta, uv.periodo
    from public.cabeceras c
    join uv on uv.sucursal_id = c.sucursal_id and uv.marca_id is null
    join n_suc ns on ns.sucursal_id = c.sucursal_id
),
-- Las ventas se cargan por CLIENTE (planilla mensual). Si la sucursal de la cabecera no tiene ventas propias
-- (p. ej. la sucursal se llama distinto de la «Principal» creada en la carga), se usa la venta del cliente,
-- repartida entre sus cabeceras vivas que no tienen venta propia.
v_cli as (
  select s.cliente_id, sum(uv.venta_uyu) as venta, max(uv.periodo) as periodo
    from uv join public.sucursales s on s.id = uv.sucursal_id
   where uv.marca_id is null
   group by s.cliente_id
),
n_cli as (
  select s.cliente_id, count(*) as n
    from vivas vi
    join public.sucursales s on s.id = vi.sucursal_id
   where not exists (select 1 from uv where uv.sucursal_id = vi.sucursal_id and uv.marca_id is null)
   group by s.cliente_id
),
v_cliente as (
  select c.id as cabecera_id, vc.venta / nc.n as venta, vc.periodo
    from public.cabeceras c
    join public.sucursales s on s.id = c.sucursal_id
    join v_cli vc on vc.cliente_id = s.cliente_id
    join n_cli nc on nc.cliente_id = s.cliente_id
   where not exists (select 1 from uv where uv.sucursal_id = c.sucursal_id and uv.marca_id is null)
),
base as (
  select
    c.id as cabecera_id, c.codigo, c.estado,
    cl.id as cliente_id, cl.nombre as cliente,
    s.id as sucursal_id, s.nombre as sucursal, s.direccion,
    c.vendedor_id, pv.nombre as vendedor,
    c.supervisor_id, ps.nombre as supervisor,
    (select array_agg(m.nombre order by m.nombre)
       from public.cabecera_marcas cm join public.marcas m on m.id = cm.marca_id
      where cm.cabecera_id = c.id) as marcas,
    (select count(*) from public.cabecera_marcas cm where cm.cabecera_id = c.id) > 1 as es_mix,
    (select cm.marca_id from public.cabecera_marcas cm where cm.cabecera_id = c.id limit 1) as marca_unica,
    c.costo, c.moneda,
    case when c.moneda = 'USD' then c.costo * (select usd_uyu from tc) else c.costo end as costo_uyu,
    c.fecha_inicio, c.fecha_fin, c.foto_path, c.created_at, c.vendedor_id as _v, c.supervisor_id as _s,
    coalesce(vm.venta, vg.venta, vcl.venta) as venta_asignada,
    coalesce(vm.periodo, vg.periodo, vcl.periodo) as ultimo_periodo,
    coalesce(b.fecha_baja,
             case when c.estado = 'finalizada' then c.fecha_fin end) as fecha_cierre,
    b.fecha_baja
  from public.cabeceras c
  join public.sucursales s on s.id = c.sucursal_id
  join public.clientes cl on cl.id = s.cliente_id
  join public.perfiles pv on pv.id = c.vendedor_id
  left join public.perfiles ps on ps.id = c.supervisor_id
  left join v_marca vm on vm.cabecera_id = c.id
  left join v_gen vg on vg.cabecera_id = c.id
  left join v_cliente vcl on vcl.cabecera_id = c.id
  left join public.cabecera_bajas b on b.cabecera_id = c.id
),
calc as (
  select b.*,
    case when b.venta_asignada > 0 and b.costo_uyu is not null
         then round(b.costo_uyu / b.venta_asignada * 100, 2) end as ratio,
    case when b.venta_asignada > 0 and b.costo_uyu is not null
         then round(b.costo_uyu / b.venta_asignada * 100, 2) end as ratio_mensual,
    u.rentable as umbral_rentable, u.no_rentable as umbral_no_rentable,
    b.costo_uyu as inversion_mensual   -- el costo de la cabecera se carga POR MES
  from base b
  left join lateral public.fn_umbral(case when b.es_mix then null else b.marca_unica end) u on true
)
select
  cabecera_id, codigo, estado, cliente_id, cliente, sucursal_id, sucursal, direccion,
  vendedor_id, vendedor, supervisor_id, supervisor, marcas, es_mix,
  costo, moneda, costo_uyu, fecha_inicio, fecha_fin, foto_path, created_at,
  venta_asignada, ultimo_periodo, ratio, ratio_mensual,
  umbral_rentable, umbral_no_rentable, fecha_cierre, fecha_baja,
  (fecha_fin - current_date) as dias_para_vencer,
  -- Evaluación por retorno mensual = (venta mensual - inversión mensual) / inversión mensual.
  --   venta <= inversión, o retorno bajo umbral_rentable (15 %)  -> no_rentable ("No rentable")
  --   retorno entre umbral_rentable y umbral_no_rentable (30 %)  -> seguimiento ("Revisar")
  --   retorno sobre umbral_no_rentable                           -> rentable    ("Bárbaro")
  case
    when venta_asignada is null or inversion_mensual is null or inversion_mensual <= 0
         or umbral_rentable is null or fecha_inicio > current_date then 'sin_datos'::clasificacion_t
    when venta_asignada <= inversion_mensual
         or (venta_asignada - inversion_mensual) / inversion_mensual * 100 < umbral_rentable then
      case when current_date - fecha_inicio <= (select gracia from cfg)
           then 'seguimiento'::clasificacion_t else 'no_rentable'::clasificacion_t end
    when (venta_asignada - inversion_mensual) / inversion_mensual * 100 <= umbral_no_rentable then 'seguimiento'::clasificacion_t
    else 'rentable'::clasificacion_t
  end as clasificacion,
  inversion_mensual,
  case when venta_asignada is not null and inversion_mensual > 0
       then round((venta_asignada - inversion_mensual) / inversion_mensual * 100, 2) end as retorno
from calc
where public.puede_ver(_v, _s);

grant select on public.v_cabecera_rentabilidad to authenticated;
grant select on public.v_cabecera_rentabilidad to authenticated;
