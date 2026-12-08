import { requirePerfil } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { DirectaBadge, Empty, PageHeader } from "@/components/ui";
import { ImportarClientesForm } from "./forms";

export default async function ClientesPage({ searchParams }: { searchParams: Promise<{ q?: string }> }) {
  await requirePerfil(["admin"]);
  const { q } = await searchParams;
  const sb = await createClient();
  const { count } = await sb.from("clientes").select("id", { count: "exact", head: true });
  let consulta = sb.from("clientes").select("id,nombre,razon_social,departamento,localidad,distribuidores,nombre_comercial,compra_directa").order("nombre").order("id").limit(200);
  const t = q?.trim().replace(/[%,()]/g, " ");
  if (t) consulta = consulta.or(`nombre.ilike.%${t}%,razon_social.ilike.%${t}%,nombre_comercial.ilike.%${t}%`);
  const { data } = await consulta;
  const filas = (data ?? []) as { id: string; nombre: string; razon_social: string | null; departamento: string | null; localidad: string | null; distribuidores: string[]; nombre_comercial: string | null; compra_directa: boolean }[];

  return (
    <div className="space-y-6">
      <PageHeader title="Clientes" subtitle={`${count ?? 0} clientes cargados. Al registrar una cabecera solo se puede elegir entre estos clientes.`} />
      <section className="card max-w-2xl">
        <h2 className="mb-3 text-sm font-semibold text-slate-700">Cargar o actualizar clientes desde Excel</h2>
        <ImportarClientesForm />
        <div className="mt-4 space-y-1 text-xs text-slate-500">
          <p>Archivo <code>.xlsx</code> o <code>.csv</code> con encabezados en la primera fila. Un cliente se identifica por <b>Cliente + Razón social + Localidad</b>.</p>
          <p><b>Cliente</b> (obligatoria) · Razón social · Departamento · Localidad · Líneas de negocio · Marcas · Distribuidores · Nombre comercial · Compra directa (Sí/No). Las demás son opcionales.</p>
          <p>Líneas de negocio, marcas y distribuidores pueden ir varios en una celda, separados con <code>|</code>, o en varias filas del mismo cliente.</p>
          <p>Si el cliente ya existe se actualiza; un dato vacío no borra el existente y los clientes que no figuren en el archivo se mantienen. Los archivos grandes se cargan de a 500 clientes: es normal que tarde unos minutos.</p>
          <p><a className="font-medium text-brand-600 underline" href="/plantilla-clientes.xlsx" download>Descargar plantilla de Excel</a></p>
        </div>
      </section>
      <section>
        <form className="mb-3 flex max-w-md gap-2">
          <input name="q" defaultValue={q} placeholder="Buscar cliente o nombre comercial…" className="input" />
          <button className="btn-ghost">Buscar</button>
        </form>
        {filas.length === 0 ? <Empty>No hay clientes para mostrar. Cargue su Excel con el formulario de arriba.</Empty> : (
          <div className="overflow-x-auto rounded-lg border border-slate-200 bg-white">
            <table className="min-w-full divide-y divide-slate-200">
              <thead className="bg-slate-50"><tr>{["Cliente", "Razón social", "Ubicación", "Distribuidor", "Nombre comercial", "Compra directa"].map((h) => <th key={h} className="th">{h}</th>)}</tr></thead>
              <tbody className="divide-y divide-slate-100">
                {filas.map((c) => (
                  <tr key={c.id}>
                    <td className="td font-medium">{c.nombre}</td>
                    <td className="td">{c.razon_social ?? "—"}</td>
                    <td className="td">{[c.localidad, c.departamento].filter(Boolean).join(", ") || "—"}</td>
                    <td className="td">{c.distribuidores.join(" · ") || "—"}</td>
                    <td className="td">{c.nombre_comercial ?? "—"}</td>
                    <td className="td">{c.compra_directa ? <DirectaBadge directa /> : "No"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            {(count ?? 0) > 200 && <p className="px-3 py-2 text-xs text-slate-400">Se muestran 200. Use el buscador para encontrar otros.</p>}
          </div>
        )}
      </section>
    </div>
  );
}
