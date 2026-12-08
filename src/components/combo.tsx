"use client";
import { useEffect, useRef, useState } from "react";

const ALTO_FILA = 36, ALTO_LISTA = 288;

/** Lista con ventana: muestra miles de filas sin trabar el navegador (no limita la cantidad). */
export function ListaVirtual<T>({ items, fila, alto = ALTO_LISTA, altoFila = ALTO_FILA }: {
  items: T[]; fila: (x: T, i: number) => React.ReactNode; alto?: number; altoFila?: number;
}) {
  const [top, setTop] = useState(0);
  const caja = useRef<HTMLDivElement>(null);
  useEffect(() => { if (caja.current) caja.current.scrollTop = 0; setTop(0); }, [items]);
  const desde = Math.max(0, Math.floor(top / altoFila) - 5);
  const hasta = Math.min(items.length, Math.ceil((top + alto) / altoFila) + 5);
  return (
    <div ref={caja} onScroll={(e) => setTop(e.currentTarget.scrollTop)} style={{ maxHeight: alto }} className="overflow-y-auto">
      <div style={{ height: items.length * altoFila, position: "relative" }}>
        {items.slice(desde, hasta).map((x, k) => (
          <div key={desde + k} style={{ position: "absolute", top: (desde + k) * altoFila, height: altoFila, left: 0, right: 0 }}>{fila(x, desde + k)}</div>
        ))}
      </div>
    </div>
  );
}

/** Desplegable con búsqueda que muestra TODAS las opciones (no recorta la lista). */
export function Combo({ opciones, valor, onChange, placeholder, etiqueta }: {
  opciones: string[]; valor: string; onChange: (v: string) => void; placeholder: string; etiqueta: string;
}) {
  const [abierto, setAbierto] = useState(false);
  const [texto, setTexto] = useState("");
  const raiz = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const cerrar = (e: MouseEvent) => { if (!raiz.current?.contains(e.target as Node)) setAbierto(false); };
    document.addEventListener("mousedown", cerrar);
    return () => document.removeEventListener("mousedown", cerrar);
  }, []);
  const t = texto.trim().toLowerCase();
  const visibles = t ? opciones.filter((o) => o.toLowerCase().includes(t)) : opciones;
  const alto = Math.min(ALTO_LISTA, Math.max(1, visibles.length) * ALTO_FILA);
  return (
    <div ref={raiz} className="relative">
      <label className="label">{etiqueta}</label>
      <div className="relative">
        <input
          className="input pr-16" autoComplete="off" placeholder={placeholder}
          value={abierto ? texto : valor}
          onFocus={() => { setAbierto(true); setTexto(""); }}
          onChange={(e) => { setTexto(e.target.value); setAbierto(true); }}
          onKeyDown={(e) => { if (e.key === "Escape") setAbierto(false); }}
        />
        {valor && (
          <button type="button" aria-label={`Quitar ${etiqueta}`} onClick={() => { onChange(""); setTexto(""); }} className="absolute right-8 top-1/2 -translate-y-1/2 px-1 text-slate-400 hover:text-slate-700">×</button>
        )}
        <button type="button" tabIndex={-1} aria-label={`Desplegar ${etiqueta}`} onClick={() => { setAbierto((a) => !a); setTexto(""); }}
          className="absolute right-2 top-1/2 -translate-y-1/2 px-1 text-xs text-slate-500">▾</button>
      </div>
      {abierto && (
        <div className="absolute z-20 mt-1 w-full rounded-md border border-slate-200 bg-white shadow-lg">
          <div className="border-b border-slate-100 px-3 py-1 text-xs text-slate-400">{visibles.length.toLocaleString("es-UY")} opciones</div>
          {visibles.length === 0 ? <p className="px-3 py-2 text-sm text-slate-500">Sin coincidencias</p> : (
            <ListaVirtual alto={alto} items={visibles} fila={(o) => (
              <button type="button" onClick={() => { onChange(o); setAbierto(false); setTexto(""); }}
                className={`block h-full w-full truncate px-3 text-left text-sm hover:bg-brand-50 ${o === valor ? "bg-brand-50 font-medium" : ""}`} title={o}>{o}</button>
            )} />
          )}
        </div>
      )}
    </div>
  );
}
