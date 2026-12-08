-- 0007: evaluación por retorno mensual + baja automática.
-- Retorno mensual = (venta mensual - inversión mensual) / inversión mensual.
-- Venta <= inversión o retorno < 15 %: No rentable. 15 % a 30 %: Revisar. Más de 30 %: Bárbaro.
-- (umbral_rentable = 15 y umbral_no_rentable = 30 siguen siendo editables en Parámetros.)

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
    coalesce(vm.venta, vg.venta) as venta_asignada,
    coalesce(vm.periodo, vg.periodo) as ultimo_periodo,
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
  left join public.cabecera_bajas b on b.cabecera_id = c.id
),
calc as (
  select b.*,
    case when b.venta_asignada > 0 and b.costo_uyu is not null
         then round(b.costo_uyu / b.venta_asignada * 100, 2) end as ratio,
    case when b.venta_asignada > 0 and b.costo_uyu is not null
         then round(b.costo_uyu / greatest(1, ((b.fecha_fin - b.fecha_inicio) / 30.4375))
                    / b.venta_asignada * 100, 2) end as ratio_mensual,
    u.rentable as umbral_rentable, u.no_rentable as umbral_no_rentable,
    case when b.costo_uyu is not null
         then b.costo_uyu / greatest(1, ((b.fecha_fin - b.fecha_inicio) / 30.4375)) end as inversion_mensual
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

create or replace function public.fn_generar_alertas() returns int
language plpgsql security definer set search_path = public as $$
declare
  v_preaviso int := coalesce((select valor from public.configuracion where clave='dias_preaviso_vencimiento'), 60);
  v_sin_ventas int := coalesce((select valor from public.configuracion where clave='dias_max_sin_ventas'), 90);
  r record; a record; v_nuevas int := 0; v_id uuid; v_admin record; v_dest uuid; v_titulo text; v_det text;
begin
  if auth.uid() is not null and not public.es_admin() then
    raise exception 'Solo el administrador puede ejecutar la verificación de alertas';
  end if;

  create temp table _cond (cabecera_id uuid, tipo tipo_alerta, motivo text) on commit drop;

  insert into _cond
  select v.cabecera_id, 'inversion_elevada',
         'No rentable: venta mensual ' || round(v.venta_asignada) || ' vs inversión mensual ' || round(v.inversion_mensual) || ' (retorno ' || coalesce(v.retorno::text, '-') || '%, mínimo ' || v.umbral_rentable || '%)'
    from public.v_cabecera_rentabilidad v
   where v.clasificacion = 'no_rentable' and v.estado in ('activa','aprobada','en_observacion','en_revision','no_rentable');

  insert into _cond
  select v.cabecera_id, 'sin_ventas', 'No hay ventas cargadas para la sucursal ' || v.cliente || ' / ' || v.sucursal
    from public.v_cabecera_rentabilidad v
   where v.venta_asignada is null and v.fecha_inicio <= current_date
     and v.estado in ('activa','aprobada','en_observacion','en_revision','no_rentable');

  insert into _cond
  select v.cabecera_id, 'proxima_a_vencer', 'Vence en ' || v.dias_para_vencer || ' días (' || v.fecha_fin || ')'
    from public.v_cabecera_rentabilidad v
   where v.dias_para_vencer between 0 and v_preaviso
     and v.estado in ('activa','aprobada','en_observacion','en_revision','no_rentable');

  insert into _cond
  select v.cabecera_id, 'vencida', 'La fecha de finalización (' || v.fecha_fin || ') ya pasó y la cabecera sigue vigente'
    from public.v_cabecera_rentabilidad v
   where v.dias_para_vencer < 0
     and v.estado in ('activa','aprobada','en_observacion','en_revision','no_rentable');

  insert into _cond
  select v.cabecera_id, 'necesita_revision',
         'Fecha de revisión programada vencida (' || cc.fecha_revision || ')'
    from public.v_cabecera_rentabilidad v
    join lateral (select fecha_revision from public.cabecera_comentarios
                   where cabecera_id = v.cabecera_id and fecha_revision is not null
                   order by created_at desc limit 1) cc on true
   where v.estado = 'en_observacion' and cc.fecha_revision <= current_date;

  insert into _cond
  select v.cabecera_id, 'ventas_desactualizadas',
         'Última venta cargada: ' || to_char(v.ultimo_periodo, 'MM/YYYY') || ' (más de ' || v_sin_ventas || ' días)'
    from public.v_cabecera_rentabilidad v
   where v.ultimo_periodo is not null and v.ultimo_periodo < current_date - v_sin_ventas
     and v.estado in ('activa','aprobada','en_observacion','en_revision','no_rentable');

  -- Resolver alertas abiertas cuya condición ya no se cumple
  update public.alertas al set resuelta_en = now()
   where al.resuelta_en is null
     and not exists (select 1 from _cond c where c.cabecera_id = al.cabecera_id and c.tipo = al.tipo);

  -- Crear alertas nuevas y notificar
  for r in select * from _cond loop
    insert into public.alertas (cabecera_id, tipo, motivo)
    values (r.cabecera_id, r.tipo, r.motivo)
    on conflict (cabecera_id, tipo) where resuelta_en is null do nothing
    returning id into v_id;

    if v_id is not null then
      v_nuevas := v_nuevas + 1;
      select c.codigo, c.vendedor_id, c.supervisor_id, p.nombre as vendedor, cl.nombre as cliente, s.nombre as sucursal
        into a
        from public.cabeceras c
        join public.perfiles p on p.id = c.vendedor_id
        join public.sucursales s on s.id = c.sucursal_id
        join public.clientes cl on cl.id = s.cliente_id
       where c.id = r.cabecera_id;
      v_titulo := 'Alerta ' || a.codigo || ': ' || replace(r.tipo::text, '_', ' ');
      v_det := r.motivo || ' · ' || a.cliente || ' / ' || a.sucursal || ' · Responsable: ' || a.vendedor;

      for v_dest in
        select distinct x from (
          select a.vendedor_id as x
          union all select a.supervisor_id
          union all select id from public.perfiles where rol = 'admin' and activo
        ) q where x is not null
      loop
        insert into public.notificaciones (usuario_id, alerta_id, cabecera_id, titulo, detalle)
        values (v_dest, v_id, r.cabecera_id, v_titulo, v_det);
      end loop;

      -- correo: supervisor y administradores
      for v_admin in
        select distinct email from public.perfiles
         where activo and (id = a.supervisor_id or rol = 'admin')
      loop
        insert into public.correos_pendientes (destinatario, asunto, cuerpo)
        values (v_admin.email, '[Fortylex] ' || v_titulo, v_det || E'\n\nGenerada el ' || to_char(now(), 'DD/MM/YYYY HH24:MI'));
      end loop;
    end if;
    v_id := null;
  end loop;

  return v_nuevas;
end $$;
revoke all on function public.fn_generar_alertas() from public, anon;
grant execute on function public.fn_generar_alertas() to authenticated, service_role;

-- Baja automática: pasa la cabecera a "dada de baja" y fija la fecha de baja = fecha de fin de la cabecera.
create or replace function public.fn_baja_automatica(p_cabecera uuid, p_motivo text default null)
returns void language plpgsql security definer set search_path = public as $$
declare c public.cabeceras; v_motivo text := coalesce(nullif(trim(p_motivo), ''), 'Baja indicada por el usuario');
begin
  if public.auth_rol() is null then raise exception 'No autorizado'; end if;
  select * into c from public.cabeceras where id = p_cabecera;
  if not found then raise exception 'Cabecera inexistente'; end if;
  if not public.puede_ver(c.vendedor_id, c.supervisor_id) then raise exception 'La cabecera no pertenece a su equipo'; end if;
  if c.estado in ('dada_de_baja', 'finalizada') then raise exception 'La cabecera ya está cerrada'; end if;

  perform set_config('app.allow_estado', '1', true);
  update public.cabeceras set estado = 'dada_de_baja' where id = p_cabecera;
  insert into public.cabecera_estados_historial (cabecera_id, estado_anterior, estado_nuevo, motivo, usuario_id)
  values (p_cabecera, c.estado, 'dada_de_baja', v_motivo, auth.uid());
  insert into public.cabecera_bajas (cabecera_id, motivo, usuario_id, fecha_baja)
  values (p_cabecera, v_motivo, auth.uid(), c.fecha_fin)
  on conflict (cabecera_id) do update set motivo = excluded.motivo, usuario_id = excluded.usuario_id, fecha_baja = excluded.fecha_baja;
end $$;
grant execute on function public.fn_baja_automatica(uuid, text) to authenticated;
