import { NextResponse, type NextRequest } from "next/server";
import { createClient, createAdminClient } from "@/lib/supabase/server";

/**
 * Venta mensual vigente del cliente/sucursal para mostrar la evaluación al registrar una cabecera.
 * Requiere sesión. Usa el servicio porque los vendedores no leen la tabla de ventas; solo devuelve
 * el promedio mensual (en UYU) y el período, nunca otros datos.
 */
export async function GET(req: NextRequest) {
  const sb = await createClient();
  const { data: u } = await sb.auth.getUser();
  if (!u.user) return NextResponse.json({ error: "No autorizado" }, { status: 401 });
  const cliente = req.nextUrl.searchParams.get("cliente_id") ?? "";
  const sucursal = (req.nextUrl.searchParams.get("sucursal") ?? "").trim().toLowerCase();
  if (!/^[0-9a-f-]{36}$/i.test(cliente)) return NextResponse.json({ venta: null, periodo: null });

  const adm = createAdminClient();
  const { data: sucs } = await adm.from("sucursales").select("id,nombre").eq("cliente_id", cliente);
  const lista = sucs ?? [];
  if (lista.length === 0) return NextResponse.json({ venta: null, periodo: null });
  // Las ventas se cargan por cliente: si la sucursal escrita no tiene ventas propias, se usa la venta del cliente.
  const { data: filas } = await adm.from("ventas_sucursal").select("sucursal_id,venta_mensual_promedio,moneda,periodo")
    .in("sucursal_id", lista.map((s) => s.id)).is("marca_id", null).eq("moneda", "UYU").order("periodo", { ascending: false });
  const ultimas = new Map<string, { venta_mensual_promedio: number; periodo: string }>();
  for (const f of filas ?? []) if (!ultimas.has(f.sucursal_id)) ultimas.set(f.sucursal_id, f);
  const propia = lista.find((s) => s.nombre.trim().toLowerCase() === sucursal);
  const usar = propia && ultimas.has(propia.id) ? [ultimas.get(propia.id)!] : [...ultimas.values()];
  if (usar.length === 0) return NextResponse.json({ venta: null, periodo: null });
  const data = { venta_mensual_promedio: usar.reduce((a, f) => a + Number(f.venta_mensual_promedio), 0), periodo: usar.map((f) => f.periodo).sort().at(-1)! };
  return NextResponse.json({ venta: Number(data.venta_mensual_promedio), periodo: data.periodo });
}
