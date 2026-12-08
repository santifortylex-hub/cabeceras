import { NextResponse, type NextRequest } from "next/server";
import { createClient } from "@/lib/supabase/server";

/** Sucursales ya registradas de un cliente (para sugerir el nombre en "Nueva cabecera"). */
export async function GET(req: NextRequest) {
  const sb = await createClient();
  const { data: u } = await sb.auth.getUser();
  if (!u.user) return NextResponse.json({ error: "No autorizado" }, { status: 401 });
  const id = req.nextUrl.searchParams.get("id") ?? "";
  if (!/^[0-9a-f-]{36}$/i.test(id)) return NextResponse.json({ sucursales: [] });
  const { data } = await sb.from("sucursales").select("nombre").eq("cliente_id", id).order("nombre");
  return NextResponse.json({ sucursales: (data ?? []).map((s: { nombre: string }) => s.nombre) });
}
