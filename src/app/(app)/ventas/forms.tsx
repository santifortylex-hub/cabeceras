"use client";
import { useActionState, useRef, useState } from "react";
import Papa from "papaparse";
import { readSheet } from "read-excel-file/browser";
import { cargarVenta, guardarTipoCambio, iniciarImportacionVentas, importarLoteVentas, cerrarImportacionVentas } from "./actions";
import { leerVentas } from "@/lib/ventas-import";

const TAM_LOTE = 500;
import type { FormState } from "../cabeceras/actions";

function Msg({ s }: { s: FormState }) {
  if (!s) return null;
  return <div className={`rounded-md border px-3 py-2 text-sm ${s.error ? "border-red-200 bg-red-50 text-red-700" : "border-emerald-200 bg-emerald-50 text-emerald-700"}`}>{s.error ?? s.ok}</div>;
}

export function VentaForm({ sucursales, marcas }: { sucursales: { id: string; label: string }[]; marcas: { id: number; nombre: string }[] }) {
  const [s, action, pending] = useActionState<FormState, FormData>(cargarVenta, null);
  return (
    <form action={action} className="grid gap-3 md:grid-cols-2">
      <div className="md:col-span-2">
        <label className="label">Cliente / Sucursal *</label>
        <select name="sucursal_id" required defaultValue="" className="input">
          <option value="" disabled>Seleccione…</option>
          {sucursales.map((x) => <option key={x.id} value={x.id}>{x.label}</option>)}
        </select>
      </div>
      <div>
        <label className="label">Línea o marca (opcional)</label>
        <select name="marca_id" className="input" defaultValue="">
          <option value="">Toda la sucursal</option>
          {marcas.map((m) => <option key={m.id} value={m.id}>{m.nombre}</option>)}
        </select>
      </div>
      <div>
        <label className="label">Período de referencia *</label>
        <input type="month" name="periodo" required className="input" />
      </div>
      <div>
        <label className="label">Venta mensual promedio *</label>
        <input name="venta" inputMode="decimal" required className="input" />
      </div>
      <div>
        <label className="label">Moneda</label>
        <select name="moneda" className="input" defaultValue="UYU"><option>UYU</option><option>USD</option></select>
      </div>
      <div className="md:col-span-2"><Msg s={s} /></div>
      <div className="md:col-span-2"><button className="btn" disabled={pending}>Guardar venta</button></div>
    </form>
  );
}

export function ImportForm() {
  const archivo = useRef<HTMLInputElement>(null);
  const hoy = new Date();
  const anterior = new Date(hoy.getFullYear(), hoy.getMonth() - 1, 1);
  const [mes, setMes] = useState(`${anterior.getFullYear()}-${String(anterior.getMonth() + 1).padStart(2, "0")}`);
  const [estado, setEstado] = useState<{ tipo: "ok" | "error" | "info"; texto: string; detalle?: string[] } | null>(null);
  const [progreso, setProgreso] = useState<{ hechos: number; total: number } | null>(null);
  const [ocupado, setOcupado] = useState(false);

  async function importar(e: React.FormEvent) {
    e.preventDefault();
    const f = archivo.current?.files?.[0];
    if (!f || !mes) return;
    setOcupado(true); setProgreso(null); setEstado({ tipo: "info", texto: "Leyendo el archivo…" });
    try {
      const nombre = f.name.toLowerCase();
      let filas: unknown[][];
      if (nombre.endsWith(".csv")) filas = Papa.parse<string[]>(await f.text(), { skipEmptyLines: true }).data;
      else if (nombre.endsWith(".xlsx")) filas = (await readSheet(f)) as unknown[][];
      else throw new Error("Formato no soportado. Use .xlsx o .csv");
      const r = leerVentas(filas);
      if (r.error) throw new Error(r.error);
      if (r.ventas.length === 0) throw new Error("No se encontró ninguna venta en el archivo.");
      if (r.ventas.length > 60000) throw new Error("El archivo tiene demasiadas filas. Divídalo en partes.");

      const ini = await iniciarImportacionVentas(f.name);
      if (!ini.id) throw new Error(ini.error ?? "No se pudo iniciar la importación");
      setProgreso({ hechos: 0, total: r.ventas.length });
      let ok = 0, noEnc = 0, varias = 0;
      const muestras: string[] = [];
      for (let i = 0; i < r.ventas.length; i += TAM_LOTE) {
        const res = await importarLoteVentas({ importacion_id: ini.id, periodo: `${mes}-01`, filas: r.ventas.slice(i, i + TAM_LOTE) });
        if (res.error) throw new Error(`${res.error} (se cargaron ${ok} ventas antes del error; puede repetir la carga sin duplicar).`);
        ok += res.ok; noEnc += res.noEncontrados; varias += res.variasSucursales;
        for (const m of res.muestras) if (muestras.length < 30) muestras.push(m);
        setProgreso({ hechos: Math.min(i + TAM_LOTE, r.ventas.length), total: r.ventas.length });
      }
      await cerrarImportacionVentas(ini.id, ok, muestras, noEnc + varias);
      const avisos = [
        r.negativos ? `${r.negativos} negativos cargados como 0` : "", r.ceros ? `${r.ceros} con promedio 0` : "",
        r.duplicadas ? `${r.duplicadas} filas repetidas (quedó la última)` : "", r.invalidas ? `${r.invalidas} sin monto válido (omitidas)` : "",
        noEnc ? `${noEnc} clientes no encontrados` : "", varias ? `${varias} clientes con varias sucursales (cargar a mano)` : "",
      ].filter(Boolean);
      setEstado({ tipo: noEnc || varias ? "info" : "ok", texto: `Carga completa del período ${mes}: ${ok.toLocaleString("es-UY")} ventas cargadas o actualizadas de ${r.filasLeidas.toLocaleString("es-UY")} filas.${avisos.length ? " Avisos: " + avisos.join("; ") + "." : ""}`, detalle: muestras });
      if (archivo.current) archivo.current.value = "";
    } catch (err) {
      setEstado({ tipo: "error", texto: (err as Error).message });
    } finally {
      setOcupado(false);
    }
  }

  return (
    <form onSubmit={importar} className="space-y-3">
      <div className="grid gap-3 md:grid-cols-3">
        <div>
          <label className="label">Mes al que corresponde el archivo *</label>
          <input type="month" value={mes} onChange={(e) => setMes(e.target.value)} required disabled={ocupado} className="input" />
        </div>
        <div className="md:col-span-2">
          <label className="label">Archivo (.xlsx o .csv) *</label>
          <input ref={archivo} type="file" accept=".xlsx,.csv" required disabled={ocupado} className="input" />
        </div>
      </div>
      <p className="text-xs text-slate-500">
        Columnas: <code>Cliente</code>, <code>Razón social</code>, <code>Localidad</code> y <code>Promedio de venta mensual ($)</code>, en pesos sin impuestos.
        Cada mes cargue el acumulado del año hasta ese mes: el sistema usa siempre el último período. Repetir una carga del mismo mes la actualiza, no duplica.
        Los clientes sin sucursal reciben una sucursal «Principal» automáticamente. <a className="underline" href="/plantilla-ventas.xlsx">Descargar plantilla</a>.
      </p>
      {progreso && (
        <div>
          <div className="h-2 w-full overflow-hidden rounded bg-slate-100"><div className="h-2 bg-brand-600 transition-all" style={{ width: `${(progreso.hechos / progreso.total) * 100}%` }} /></div>
          <p className="mt-1 text-xs text-slate-500">{progreso.hechos.toLocaleString("es-UY")} de {progreso.total.toLocaleString("es-UY")} filas</p>
        </div>
      )}
      {estado && (
        <div className={`rounded-md border px-3 py-2 text-sm ${estado.tipo === "error" ? "border-red-200 bg-red-50 text-red-700" : estado.tipo === "ok" ? "border-green-200 bg-green-50 text-green-800" : "border-slate-200 bg-slate-50 text-slate-700"}`}>
          {estado.texto}
          {estado.detalle && estado.detalle.length > 0 && <ul className="mt-1 list-disc pl-5 text-xs">{estado.detalle.map((d, i) => <li key={i}>{d}</li>)}</ul>}
        </div>
      )}
      <button className="btn" disabled={ocupado}>{ocupado ? "Importando… no cierre esta ventana" : "Importar ventas"}</button>
    </form>
  );
}

export function TipoCambioForm() {
  const [s, action, pending] = useActionState<FormState, FormData>(guardarTipoCambio, null);
  return (
    <form action={action} className="space-y-3">
      <div className="grid grid-cols-2 gap-3">
        <div><label className="label">Fecha</label><input type="date" name="fecha" required defaultValue={new Date().toISOString().slice(0, 10)} className="input" /></div>
        <div><label className="label">1 USD en UYU</label><input name="usd_uyu" inputMode="decimal" required className="input" /></div>
      </div>
      <Msg s={s} />
      <button className="btn-ghost" disabled={pending}>Guardar cotización</button>
    </form>
  );
}
