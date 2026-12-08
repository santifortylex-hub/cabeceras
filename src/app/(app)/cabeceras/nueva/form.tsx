"use client";
import { useActionState, useEffect, useState } from "react";
import { evaluar } from "@/lib/rentabilidad";
import { crearCabecera, type FormState } from "../actions";
import ClientePicker from "./cliente-picker";
import type { ClienteResumen, Filtros } from "@/lib/clientes";

interface Props {
  filtros: Filtros;
  supervisores: { id: string; nombre: string }[];
  vendedores: { id: string; nombre: string }[] | null; // solo admin
  miSupervisor: string | null;
  lineas: string[];
  minimo: number; bueno: number;
}

export default function NuevaCabeceraForm({ filtros, supervisores, vendedores, miSupervisor, lineas, minimo, bueno }: Props) {
  const [state, action, pending] = useActionState<FormState, FormData>(crearCabecera, null);
  const [marca, setMarca] = useState("");
  const [sucursal, setSucursal] = useState("");
  const [sucursales, setSucursales] = useState<string[]>([]);
  const [clienteId, setClienteId] = useState("");
  const [inicio, setInicio] = useState(""), [fin, setFin] = useState(""), [costo, setCosto] = useState("");
  const [venta, setVenta] = useState<{ valor: number | null; periodo: string | null } | null>(null);

  // Venta mensual vigente del cliente/sucursal (último período cargado).
  useEffect(() => {
    if (!clienteId) { setVenta(null); return; }
    const t = setTimeout(async () => {
      try {
        const r = await fetch(`/api/cabeceras/evaluacion?cliente_id=${clienteId}&sucursal=${encodeURIComponent(sucursal)}`);
        const d = (await r.json()) as { venta: number | null; periodo: string | null };
        setVenta({ valor: d.venta, periodo: d.periodo });
      } catch { setVenta(null); }
    }, 300);
    return () => clearTimeout(t);
  }, [clienteId, sucursal]);

  const ev = evaluar({ costo: costo ? Number(costo) : null, venta: venta?.valor ?? null, minimo, bueno });
  const $ = (n: number | null) => (n == null ? "—" : `$ ${Math.round(n).toLocaleString("es-UY")}`);
  const tono = { barbaro: "border-emerald-300 bg-emerald-50 text-emerald-800", revisar: "border-amber-300 bg-amber-50 text-amber-800", no_rentable: "border-red-300 bg-red-50 text-red-800", sin_datos: "border-slate-200 bg-slate-50 text-slate-600" }[ev.veredicto];

  // Al elegir el cliente: sugiere la sucursal ya registrada o "Principal".
  async function alElegir(c: ClienteResumen | null) {
    setClienteId(c?.id ?? "");
    if (!c) { setSucursal(""); setSucursales([]); return; }
    try {
      const r = await fetch(`/api/clientes/sucursales?id=${c.id}`);
      const d = (await r.json()) as { sucursales: string[] };
      setSucursales(d.sucursales);
      setSucursal(d.sucursales.length === 1 ? d.sucursales[0] : d.sucursales.length === 0 ? "Principal" : "");
    } catch {
      setSucursal("Principal");
    }
  }

  return (
    <form action={action} className="space-y-6">
      {state?.error && <div className="rounded-md border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">{state.error}</div>}

      <section className="card grid gap-4 md:grid-cols-2">
        <h2 className="md:col-span-2 text-sm font-semibold text-slate-700">Cliente y ubicación</h2>
        <ClientePicker filtros={filtros} onChange={alElegir} />
        <div>
          <label className="label">Sucursal / identificación *</label>
          <input name="sucursal" list="lista-sucursales" required className="input" placeholder="Ej.: Principal" value={sucursal}
            onChange={(e) => setSucursal(e.target.value)} />
          <datalist id="lista-sucursales">{sucursales.map((x) => <option key={x} value={x} />)}</datalist>
        </div>
        <div className="md:col-span-2">
          <label className="label">Dirección o ubicación (opcional)</label>
          <input name="direccion" className="input" />
        </div>
      </section>

      <section className="card grid gap-4 md:grid-cols-2">
        <h2 className="md:col-span-2 text-sm font-semibold text-slate-700">Responsables</h2>
        {vendedores ? (
          <div>
            <label className="label">Usuario responsable *</label>
            <select name="vendedor_id" required className="input" defaultValue="">
              <option value="" disabled>Seleccione…</option>
              {vendedores.map((v) => <option key={v.id} value={v.id}>{v.nombre}</option>)}
            </select>
          </div>
        ) : (
          <div className="text-sm text-slate-500 self-end pb-2">El usuario responsable es usted.</div>
        )}
        <div>
          <label className="label">Supervisor responsable</label>
          <select name="supervisor_id" className="input" defaultValue={miSupervisor ?? ""}>
            <option value="">(el asignado al vendedor)</option>
            {supervisores.map((s) => <option key={s.id} value={s.id}>{s.nombre}</option>)}
          </select>
        </div>
      </section>

      <section className="card grid gap-4 md:grid-cols-2">
        <h2 className="md:col-span-2 text-sm font-semibold text-slate-700">Línea de negocio, vigencia e inversión</h2>
        <div>
          <label className="label">Línea de negocio de la cabecera *</label>
          <select name="marca" required className="input" value={marca} onChange={(e) => setMarca(e.target.value)}>
            <option value="" disabled>Seleccione…</option>
            {lineas.map((l) => <option key={l}>{l}</option>)}
            <option value="Mix">MIX (combinar varias líneas)</option>
          </select>
        </div>
        {marca === "Mix" && (
          <fieldset>
            <legend className="label">Líneas que combina el MIX * (mínimo 2, ej. Fortylex + Ades)</legend>
            <div className="flex flex-wrap gap-3 pt-1">
              {lineas.map((l) => (
                <label key={l} className="flex items-center gap-2 text-sm">
                  <input type="checkbox" name="marcas_mix" value={l} /> {l}
                </label>
              ))}
            </div>
          </fieldset>
        )}
        <div>
          <label className="label">Fecha de inicio *</label>
          <input type="date" name="fecha_inicio" required className="input" value={inicio} onChange={(e) => setInicio(e.target.value)} />
        </div>
        <div>
          <label className="label">Fecha de finalización *</label>
          <input type="date" name="fecha_fin" required className="input" value={fin} onChange={(e) => setFin(e.target.value)} />
        </div>
        <div>
          <label className="label">Costo MENSUAL de la cabecera en pesos uruguayos (UYU), SIN IMPUESTOS *</label>
          <input type="number" name="costo" required min="0.01" step="0.01" className="input" value={costo} onChange={(e) => setCosto(e.target.value)} />
          <p className="mt-1 text-xs font-medium text-brand-700">Ingrese lo que cuesta la cabecera POR MES, SIN IMPUESTOS (IVA no incluido), en pesos uruguayos.</p>
        </div>
        <div className="md:col-span-2">
          <div className={`rounded-md border p-4 ${tono}`} aria-live="polite">
            <div className="grid gap-3 text-sm md:grid-cols-3">
              <div><div className="label !mb-0">Inversión por mes (costo mensual)</div><div className="text-lg font-semibold">{$(ev.inversionMensual)}</div></div>
              <div><div className="label !mb-0">Venta por mes{venta?.periodo ? ` (${venta.periodo.slice(0, 7)})` : ""}</div><div className="text-lg font-semibold">{$(ev.ventaMensual)}</div></div>
              <div><div className="label !mb-0">Retorno mensual</div><div className="text-lg font-semibold">{ev.retorno == null ? "—" : `${ev.retorno.toLocaleString("es-UY")} %`}</div></div>
            </div>
            <p className="mt-2 text-sm font-medium">{ev.mensaje}</p>
            <p className="mt-1 text-xs opacity-75">El costo se carga por mes. Retorno = (venta por mes − costo mensual) ÷ costo mensual. No rentable si la venta es menor o igual a la inversión o el retorno es menor a {minimo} %; revisar de {minimo} % a {bueno} %; bárbaro por encima de {bueno} %.</p>
          </div>
        </div>
        <label className="md:col-span-2 flex items-start gap-2 text-sm">
          <input type="checkbox" name="dada_de_baja" className="mt-1" />
          <span><b>Se dio de baja.</b> La cabecera queda en estado «Dada de baja» y la fecha de baja es la fecha de finalización indicada arriba.</span>
        </label>
      </section>

      <section className="card grid gap-4">
        <h2 className="text-sm font-semibold text-slate-700">Complementarios</h2>
        <div>
          <label className="label">Fotografía del mueble</label>
          <input type="file" name="foto" accept="image/*" capture="environment" className="input" />
        </div>
        <div>
          <label className="label">Observaciones</label>
          <textarea name="observaciones" rows={3} className="input" />
        </div>
      </section>

      <div className="flex justify-end gap-3">
        <button className="btn" disabled={pending}>{pending ? "Guardando…" : "Registrar cabecera"}</button>
      </div>
    </form>
  );
}
