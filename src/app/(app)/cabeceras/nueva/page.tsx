import { requirePerfil } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { PageHeader } from "@/components/ui";
import { MARCAS_SIMPLES } from "@/lib/types";
import NuevaCabeceraForm from "./form";
import type { Filtros } from "@/lib/clientes";

export default async function NuevaCabeceraPage() {
  const perfil = await requirePerfil();
  const supabase = await createClient();
  const [{ data: filtrosData }, { data: umb }, { data: sups }, { data: vends }] = await Promise.all([
    supabase.rpc("fn_filtros_clientes"),
    supabase.rpc("fn_umbral", { p_marca: null }),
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
        minimo={Number((umb as { rentable: number }[] | null)?.[0]?.rentable ?? 15)} bueno={Number((umb as { no_rentable: number }[] | null)?.[0]?.no_rentable ?? 30)}
      />
    </div>
  );
}
