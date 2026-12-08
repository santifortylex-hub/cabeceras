-- Carga mensual de ventas por cliente (promedio mensual acumulado, en UYU sin impuestos).
-- Identifica al cliente por Cliente + Razón social + Localidad (clave_unica).
-- Sucursal: la única existente del cliente; si no tiene, se crea "Principal"; si tiene varias, se informa.
create or replace function public.fn_cargar_ventas_lote(p_periodo date, p_importacion uuid, p_filas jsonb)
returns jsonb language plpgsql security invoker set search_path = public as $$
declare
  r record;
  v_ok int := 0; v_noenc int := 0; v_var int := 0;
  v_muestras jsonb := '[]'::jsonb;
  v_suc uuid; v_n int; v_clave text;
begin
  if p_periodo is null then raise exception 'Período requerido'; end if;
  for r in
    select x.nombre, x.razon_social, x.localidad, greatest(coalesce(x.venta, 0), 0) as venta
      from jsonb_to_recordset(p_filas) as x(nombre text, razon_social text, localidad text, venta numeric)
  loop
    v_clave := lower(btrim(r.nombre)) || '|' || lower(btrim(coalesce(r.razon_social, ''))) || '|' || lower(btrim(coalesce(r.localidad, '')));
    declare v_cli uuid; begin
      select id into v_cli from clientes where clave_unica = v_clave;
      if v_cli is null then
        v_noenc := v_noenc + 1;
        if jsonb_array_length(v_muestras) < 15 then v_muestras := v_muestras || to_jsonb('Cliente no encontrado: ' || r.nombre || ' / ' || coalesce(r.razon_social,'') || ' / ' || coalesce(r.localidad,'')); end if;
        continue;
      end if;
      select count(*) into v_n from sucursales where cliente_id = v_cli;
      if v_n = 0 then
        insert into sucursales (cliente_id, nombre, created_by) values (v_cli, 'Principal', auth.uid()) returning id into v_suc;
      elsif v_n = 1 then
        select id into v_suc from sucursales where cliente_id = v_cli;
      else
        v_var := v_var + 1;
        if jsonb_array_length(v_muestras) < 15 then v_muestras := v_muestras || to_jsonb('Varias sucursales (cargar a mano): ' || r.nombre || ' / ' || coalesce(r.localidad,'')); end if;
        continue;
      end if;
      insert into ventas_sucursal (sucursal_id, marca_id, venta_mensual_promedio, moneda, periodo, origen, importacion_id, created_by)
      values (v_suc, null, r.venta, 'UYU', p_periodo, 'importacion', p_importacion, auth.uid())
      on conflict (sucursal_id, coalesce(marca_id, 0), periodo)
      do update set venta_mensual_promedio = excluded.venta_mensual_promedio, moneda = 'UYU',
                    origen = 'importacion', importacion_id = excluded.importacion_id;
      v_ok := v_ok + 1;
    end;
  end loop;
  return jsonb_build_object('ok', v_ok, 'no_encontrados', v_noenc, 'varias_sucursales', v_var, 'muestras', v_muestras);
end $$;
grant execute on function public.fn_cargar_ventas_lote(date, uuid, jsonb) to authenticated;
