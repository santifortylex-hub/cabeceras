import { createClient } from "@/lib/supabase/server";
import type { FilaCabecera } from "@/lib/types";
import { traerTodo } from "@/lib/paginar";

/** Todas las cabeceras visibles para el usuario (RLS filtra por rol) con su rentabilidad. */
export async function listarCabeceras(): Promise<FilaCabecera[]> {
  const supabase = await createClient();
  const filas = await traerTodo<FilaCabecera>((a, b) =>
    supabase.from("v_cabecera_rentabilidad").select("*").order("created_at", { ascending: false }).order("cabecera_id").range(a, b));
  // Solo los clientes que tienen cabeceras (la tabla de clientes puede tener decenas de miles de filas).
  const ids = [...new Set(filas.map((f) => f.cliente_id))];
  const trozos: string[][] = [];
  for (let i = 0; i < ids.length; i += 100) trozos.push(ids.slice(i, i + 100));
  const respuestas = await Promise.all(trozos.map((t) =>
    supabase.from("clientes").select("id, compra_directa, nombre_comercial, razon_social, localidad").in("id", t)));
  type DatosCliente = { id: string; compra_directa: boolean; nombre_comercial: string | null; razon_social: string | null; localidad: string | null };
  const datos = new Map<string, DatosCliente>();
  for (const r of respuestas) for (const c of (r.data ?? []) as DatosCliente[]) datos.set(c.id, c);
  return filas.map((f) => {
    const d = datos.get(f.cliente_id);
    return { ...f, compra_directa: d?.compra_directa ?? false, nombre_comercial: d?.nombre_comercial ?? null, razon_social: d?.razon_social ?? null, localidad: d?.localidad ?? null };
  });
}
