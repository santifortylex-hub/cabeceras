import { requirePerfil } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { PageHeader } from "@/components/ui";
import { MARCAS_SIMPLES } from "@/lib/types";
import NuevaCabeceraForm from "./form";
import type { Filtros } from "@/lib/clientes";

export default async function NuevaCabeceraPage() {
  const perfil = await requirePerfil();
  const supabase = await createClient();
  const [{ data: filtrosData }, { data: sups }, { data: vends }] = await Promise.all([
    supabase.rpc("fn_filtros_clientes"),
    supabase.from("perfiles").select("id,nombre").eq("rol", "supervisor").eq("activo", true).order("nombre"),
    perfil.rol === "admin"
      ? supabase.from("perfiles").select("id,nombre").eq("activo", true).order("nombre")
      : Promise.resolve({ data: null }),
  ]);
  const filtros: Filtros = (filtrosData as Filtros | null) ?? { departamentos: [], companias: [], distribuidores: [] };
  return (
    <div className="mx-auto max-w-3xl">
      <PageHeader title="Nueva cabecera" subtitle="La cabecera queda pendiente de aprobación del supervisor o administrador." />
      <NuevaCabeceraForm
        filtros={filtros} supervisores={sups ?? []} vendedores={vends}
        miSupervisor={perfil.supervisor_id} lineas={MARCAS_SIMPLES}
      />
    </div>
  );
}
