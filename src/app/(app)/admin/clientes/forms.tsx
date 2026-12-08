"use client";
import { useRef, useState } from "react";
import Papa from "papaparse";
import { readSheet } from "read-excel-file/browser";
import { importarLoteClientes } from "./actions";
import { leerClientes } from "@/lib/clientes-import";

const TAM_LOTE = 500;

export function ImportarClientesForm() {
  const archivo = useRef<HTMLInputElement>(null);
  const [estado, setEstado] = useState<{ tipo: "ok" | "error" | "info"; texto: string } | null>(null);
  const [progreso, setProgreso] = useState<{ hechos: number; total: number } | null>(null);
  const [ocupado, setOcupado] = useState(false);

  async function importar(e: React.FormEvent) {
    e.preventDefault();
    const f = archivo.current?.files?.[0];
    if (!f) return;
    setOcupado(true); setProgreso(null); setEstado({ tipo: "info", texto: "Leyendo el archivo…" });
    try {
      const nombre = f.name.toLowerCase();
      let filas: unknown[][];
      if (nombre.endsWith(".csv")) filas = Papa.parse<string[]>(await f.text(), { skipEmptyLines: true }).data;
      else if (nombre.endsWith(".xlsx")) filas = (await readSheet(f)) as unknown[][];
      else throw new Error("Formato no soportado. Use .xlsx o .csv");

      const r = leerClientes(filas);
      if (r.error) throw new Error(r.error);
      if (r.clientes.length === 0) throw new Error("No se encontró ningún cliente en el archivo.");
      if (r.clientes.length > 60000) throw new Error("El archivo tiene demasiados clientes. Divídalo en partes.");

      setProgreso({ hechos: 0, total: r.clientes.length });
      let hechos = 0;
      for (let i = 0; i < r.clientes.length; i += TAM_LOTE) {
        const lote = r.clientes.slice(i, i + TAM_LOTE);
        const res = await importarLoteClientes({ filas: lote, ultimo: i + TAM_LOTE >= r.clientes.length });
        if (res.error) throw new Error(`${res.error} (se cargaron ${hechos} clientes antes del error; puede repetir la carga sin duplicar).`);
        hechos += res.ok;
        setProgreso({ hechos, total: r.clientes.length });
      }
      setEstado({ tipo: "ok", texto: `Carga completa: ${hechos.toLocaleString("es-UY")} clientes cargados o actualizados (${r.filasLeidas.toLocaleString("es-UY")} filas leídas${r.filasVacias ? `, ${r.filasVacias} vacías omitidas` : ""}).` });
      if (archivo.current) archivo.current.value = "";
    } catch (err) {
      setEstado({ tipo: "error", texto: (err as Error).message });
    } finally {
      setOcupado(false);
    }
  }

  return (
    <form onSubmit={importar} className="space-y-3">
      <input ref={archivo} type="file" accept=".xlsx,.csv" required disabled={ocupado} className="input" />
      {progreso && (
        <div>
          <div className="h-2 w-full overflow-hidden rounded bg-slate-100"><div className="h-2 bg-brand-600 transition-all" style={{ width: `${(progreso.hechos / progreso.total) * 100}%` }} /></div>
          <p className="mt-1 text-xs text-slate-500">{progreso.hechos.toLocaleString("es-UY")} de {progreso.total.toLocaleString("es-UY")} clientes</p>
        </div>
      )}
      {estado && (
        <div className={`rounded-md border px-3 py-2 text-sm ${estado.tipo === "error" ? "border-red-200 bg-red-50 text-red-700" : estado.tipo === "ok" ? "border-green-200 bg-green-50 text-green-800" : "border-slate-200 bg-slate-50 text-slate-600"}`}>{estado.texto}</div>
      )}
      <button className="btn" disabled={ocupado}>{ocupado ? "Importando… no cierre esta ventana" : "Importar clientes"}</button>
    </form>
  );
}
