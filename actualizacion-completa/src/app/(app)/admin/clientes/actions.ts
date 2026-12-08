"use server";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requirePerfil } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";

export type LoteResultado = { ok: number; error?: string };

const texto = (max: number) => z.string().trim().max(max);
const lista = z.array(texto(120)).max(60);
const fila = z.object({
  nombre: texto(200).min(1),
  razon_social: texto(200).nullable(),
  departamento: texto(80).nullable(),
  localidad: texto(120).nullable(),
  companias: lista, marcas: lista, distribuidores: lista,
  nombre_comercial: texto(200).optional(),
  compra_directa: z.boolean().optional(),
});
const entrada = z.object({ filas: z.array(fila).min(1).max(1000), ultimo: z.boolean() });

/** Carga un lote de clientes (el navegador envía el archivo de a 500). Idempotente: se puede repetir. */
export async function importarLoteClientes(datos: unknown): Promise<LoteResultado> {
  const perfil = await requirePerfil(["admin"]);
  const p = entrada.safeParse(datos);
  if (!p.success) return { ok: 0, error: `Datos inválidos: ${p.error.issues[0]?.path.join(".")} ${p.error.issues[0]?.message}` };
  const sb = await createClient();

  // Las columnas opcionales solo se actualizan en las filas que las traen (un dato vacío no borra el existente).
  const grupos = new Map<string, z.infer<typeof fila>[]>();
  for (const f of p.data.filas) {
    const firma = `${f.nombre_comercial !== undefined ? "c" : "-"}${f.compra_directa !== undefined ? "d" : "-"}`;
    grupos.set(firma, [...(grupos.get(firma) ?? []), f]);
  }
  let ok = 0;
  for (const filas of grupos.values()) {
    const registros = filas.map((f) => ({
      ...f,
      razon_social: f.razon_social || null, departamento: f.departamento || null, localidad: f.localidad || null,
      created_by: perfil.id,
    }));
    const { error } = await sb.from("clientes").upsert(registros, { onConflict: "clave_unica" });
    if (error) return { ok, error: error.message };
    ok += filas.length;
  }
  if (p.data.ultimo) { revalidatePath("/admin/clientes"); revalidatePath("/cabeceras/nueva"); }
  return { ok };
}
