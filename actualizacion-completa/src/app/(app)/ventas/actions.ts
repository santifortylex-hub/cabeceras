"use server";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requirePerfil } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import type { FormState } from "../cabeceras/actions";

type Sb = Awaited<ReturnType<typeof createClient>>;

/** "2026-05", "05/2026", "2026-05-17", Date → "2026-05-01" */
function normalizarPeriodo(v: unknown): string | null {
  if (v instanceof Date && !isNaN(v.getTime())) return `${v.getUTCFullYear()}-${String(v.getUTCMonth() + 1).padStart(2, "0")}-01`;
  const s = String(v ?? "").trim();
  let m = s.match(/^(\d{4})-(\d{1,2})(?:-\d{1,2})?$/);
  if (m) return `${m[1]}-${m[2].padStart(2, "0")}-01`;
  m = s.match(/^(\d{1,2})\/(\d{4})$/);
  if (m) return `${m[2]}-${m[1].padStart(2, "0")}-01`;
  m = s.match(/^\d{1,2}\/(\d{1,2})\/(\d{4})$/);
  if (m) return `${m[2]}-${m[1].padStart(2, "0")}-01`;
  return null;
}
function normalizarNumero(v: unknown): number | null {
  if (typeof v === "number") return isFinite(v) ? v : null;
  let s = String(v ?? "").trim().replace(/[^\d.,-]/g, "");
  if (!s) return null;
  if (s.includes(",") && s.includes(".")) s = s.lastIndexOf(",") > s.lastIndexOf(".") ? s.replace(/\./g, "").replace(",", ".") : s.replace(/,/g, "");
  else if (s.includes(",")) s = s.replace(",", ".");
  const n = Number(s);
  return isFinite(n) ? n : null;
}

async function guardarVenta(sb: Sb, v: {
  sucursal_id: string; marca_id: number | null; venta: number; moneda: "UYU" | "USD";
  periodo: string; origen: "manual" | "importacion"; importacion_id?: string; user: string;
}) {
  let q = sb.from("ventas_sucursal").select("id").eq("sucursal_id", v.sucursal_id).eq("periodo", v.periodo);
  q = v.marca_id == null ? q.is("marca_id", null) : q.eq("marca_id", v.marca_id);
  const { data: ex } = await q.maybeSingle();
  const payload = {
    sucursal_id: v.sucursal_id, marca_id: v.marca_id, venta_mensual_promedio: v.venta, moneda: v.moneda,
    periodo: v.periodo, origen: v.origen, importacion_id: v.importacion_id ?? null, created_by: v.user,
  };
  return ex
    ? sb.from("ventas_sucursal").update(payload).eq("id", ex.id)
    : sb.from("ventas_sucursal").insert(payload);
}

export async function cargarVenta(_: FormState, fd: FormData): Promise<FormState> {
  const perfil = await requirePerfil(["admin"]);
  const sucursal_id = String(fd.get("sucursal_id") ?? "");
  const venta = normalizarNumero(fd.get("venta"));
  const periodo = normalizarPeriodo(fd.get("periodo"));
  const moneda = fd.get("moneda") === "USD" ? "USD" : "UYU";
  const marcaRaw = String(fd.get("marca_id") ?? "");
  if (!sucursal_id) return { error: "Seleccione la sucursal" };
  if (venta == null || venta < 0) return { error: "Venta mensual promedio inválida" };
  if (!periodo) return { error: "Período inválido" };
  const sb = await createClient();
  const { error } = await guardarVenta(sb, {
    sucursal_id, marca_id: marcaRaw ? Number(marcaRaw) : null, venta, moneda, periodo, origen: "manual", user: perfil.id,
  });
  if (error) return { error: error.message };
  revalidatePath("/ventas");
  return { ok: "Venta registrada. Las ratios de las cabeceras vinculadas se recalcularon." };
}

export async function guardarTipoCambio(_: FormState, fd: FormData): Promise<FormState> {
  const perfil = await requirePerfil(["admin"]);
  const usd = normalizarNumero(fd.get("usd_uyu"));
  const f = String(fd.get("fecha") ?? "");
  if (!usd || usd <= 0 || !f) return { error: "Indique fecha y cotización válidas" };
  const sb = await createClient();
  const { error } = await sb.from("tipos_cambio").upsert({ fecha: f, usd_uyu: usd, es_demo: false, created_by: perfil.id });
  if (error) return { error: error.message };
  revalidatePath("/ventas");
  return { ok: "Tipo de cambio guardado" };
}

export type LoteVentas = { ok: number; noEncontrados: number; variasSucursales: number; muestras: string[]; error?: string };
const filaVenta = z.object({
  nombre: z.string().trim().min(1).max(200), razon_social: z.string().trim().max(200).nullable(),
  localidad: z.string().trim().max(120).nullable(), venta: z.number().min(0).max(1e12),
});

export async function iniciarImportacionVentas(archivo: string): Promise<{ id?: string; error?: string }> {
  const perfil = await requirePerfil(["admin"]);
  const sb = await createClient();
  const r = await sb.from("importaciones_ventas").insert({ archivo: String(archivo).slice(0, 200), usuario_id: perfil.id }).select("id").single();
  return r.error ? { error: r.error.message } : { id: r.data.id };
}

/** Carga un lote de ventas (el navegador envía el archivo de a 500). Idempotente: repetir no duplica. */
export async function importarLoteVentas(datos: unknown): Promise<LoteVentas> {
  await requirePerfil(["admin"]);
  const vacio = { ok: 0, noEncontrados: 0, variasSucursales: 0, muestras: [] as string[] };
  const p = z.object({ importacion_id: z.string().uuid(), periodo: z.string().regex(/^\d{4}-\d{2}-01$/), filas: z.array(filaVenta).min(1).max(1000) }).safeParse(datos);
  if (!p.success) return { ...vacio, error: `Datos inválidos: ${p.error.issues[0]?.path.join(".")} ${p.error.issues[0]?.message}` };
  const sb = await createClient();
  const { data, error } = await sb.rpc("fn_cargar_ventas_lote", { p_periodo: p.data.periodo, p_importacion: p.data.importacion_id, p_filas: p.data.filas });
  if (error) return { ...vacio, error: error.message };
  const d = data as { ok: number; no_encontrados: number; varias_sucursales: number; muestras: string[] };
  return { ok: d.ok, noEncontrados: d.no_encontrados, variasSucursales: d.varias_sucursales, muestras: d.muestras };
}

export async function cerrarImportacionVentas(id: string, ok: number, errores: string[], totalErrores: number): Promise<void> {
  await requirePerfil(["admin"]);
  const sb = await createClient();
  await sb.from("importaciones_ventas").update({
    filas_ok: ok, filas_error: totalErrores, errores: errores.slice(0, 200).map((motivo, i) => ({ fila: i + 1, motivo })),
  }).eq("id", id);
  revalidatePath("/ventas"); revalidatePath("/cabeceras"); revalidatePath("/dashboard");
}
