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
  const suc = lista.find((s) => s.nombre.trim().toLowerCase() === sucursal) ?? (lista.length === 1 && !sucursal ? lista[0] : undefined);
  if (!suc) return NextResponse.json({ venta: null, periodo: null });
  const { data } = await adm.from("ventas_sucursal").select("venta_mensual_promedio,moneda,periodo")
    .eq("sucursal_id", suc.id).is("marca_id", null).order("periodo", { ascending: false }).limit(1).maybeSingle();
  if (!data || data.moneda !== "UYU") return NextResponse.json({ venta: null, periodo: null });
  return NextResponse.json({ venta: Number(data.venta_mensual_promedio), periodo: data.periodo });
}
