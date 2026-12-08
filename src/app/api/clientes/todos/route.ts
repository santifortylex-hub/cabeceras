import { NextResponse, type NextRequest } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { CAMPOS_CLIENTE } from "@/lib/clientes";

const TAM_PAGINA = 3000; // 3 consultas de 1000; mantiene cada respuesta liviana (< 4,5 MB de Vercel)

/** Todos los clientes activos, en páginas, para los desplegables de "Nueva cabecera". Requiere sesión. */
export async function GET(req: NextRequest) {
  const sb = await createClient();
  const { data: u } = await sb.auth.getUser();
  if (!u.user) return NextResponse.json({ error: "No autorizado" }, { status: 401 });
  const pagina = Math.max(0, Number(req.nextUrl.searchParams.get("pagina")) || 0);
  const salida: unknown[] = [];
  for (let i = 0; i < TAM_PAGINA; i += 1000) {
    const desde = pagina * TAM_PAGINA + i;
    const { data, error } = await sb.from("clientes").select(CAMPOS_CLIENTE).eq("activo", true)
      .order("nombre").order("id").range(desde, desde + 999);
    if (error) return NextResponse.json({ error: error.message }, { status: 500 });
    salida.push(...(data ?? []));
    if (!data || data.length < 1000) return NextResponse.json({ clientes: salida, fin: true });
  }
  return NextResponse.json({ clientes: salida, fin: false });
}
