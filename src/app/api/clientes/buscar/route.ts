import { NextResponse, type NextRequest } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { CAMPOS_CLIENTE } from "@/lib/clientes";

const LIMITE = 40;

/** Búsqueda de clientes para "Nueva cabecera" (filtros + texto). Requiere sesión; RLS aplica igual. */
export async function GET(req: NextRequest) {
  const sb = await createClient();
  const { data: u } = await sb.auth.getUser();
  if (!u.user) return NextResponse.json({ error: "No autorizado" }, { status: 401 });

  const p = req.nextUrl.searchParams;
  const dep = p.get("dep")?.trim(), loc = p.get("loc")?.trim(), cia = p.get("cia")?.trim(), dist = p.get("dist")?.trim();
  const limpio = (k: string) => (p.get(k) ?? "").replace(/[%,()*\\:]/g, " ").replace(/\s+/g, " ").trim();
  const q = limpio("q"), cli = limpio("cli"), rs = limpio("rs"), com = limpio("com");

  let qb = sb.from("clientes").select(CAMPOS_CLIENTE).eq("activo", true).order("nombre").order("id").limit(LIMITE + 1);
  if (dep) qb = qb.eq("departamento", dep);
  if (loc) qb = qb.eq("localidad", loc);
  if (cia) qb = qb.contains("companias", [cia]);
  if (dist) qb = qb.contains("distribuidores", [dist]);
  if (q) qb = qb.or(`nombre.ilike.%${q}%,razon_social.ilike.%${q}%,nombre_comercial.ilike.%${q}%`);
  if (cli) qb = qb.ilike("nombre", `%${cli}%`);
  if (rs) qb = qb.ilike("razon_social", `%${rs}%`);
  if (com) qb = qb.ilike("nombre_comercial", `%${com}%`);

  const { data, error } = await qb;
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  const filas = data ?? [];
  return NextResponse.json({ clientes: filas.slice(0, LIMITE), hayMas: filas.length > LIMITE });
}
