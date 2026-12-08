"use client";
import { useEffect, useMemo, useRef, useState } from "react";
import type { ClienteResumen, Filtros } from "@/lib/clientes";

const sel = "input";

export default function ClientePicker({ filtros, onChange }: { filtros: Filtros; onChange: (c: ClienteResumen | null) => void }) {
  const [dep, setDep] = useState(""), [loc, setLoc] = useState(""), [cia, setCia] = useState(""), [dist, setDist] = useState("");
  const [cli, setCli] = useState(""), [rs, setRs] = useState(""), [com, setCom] = useState("");
  const [lista, setLista] = useState<ClienteResumen[]>([]);
  const [hayMas, setHayMas] = useState(false);
  const [cargando, setCargando] = useState(false);
  const [error, setError] = useState("");
  const [elegido, setElegido] = useState<ClienteResumen | null>(null);
  const reqId = useRef(0);
  const validacion = useRef<HTMLInputElement>(null);
  // Campo oculto obligatorio: el formulario no se envía sin un cliente elegido de la lista.
  useEffect(() => { validacion.current?.setCustomValidity(elegido ? "" : "Elija un cliente de la lista"); }, [elegido]);

  const localidades = useMemo(() => {
    if (dep) return filtros.departamentos.find((d) => d.nombre === dep)?.localidades ?? [];
    return [...new Set(filtros.departamentos.flatMap((d) => d.localidades))].sort((a, b) => a.localeCompare(b));
  }, [dep, filtros]);

  const hayCriterio = !!(dep || loc || cia || dist || cli.trim().length >= 2 || rs.trim().length >= 2 || com.trim().length >= 2);

  useEffect(() => {
    if (!hayCriterio) { setLista([]); setHayMas(false); return; }
    const id = ++reqId.current;
    const t = setTimeout(async () => {
      setCargando(true); setError("");
      try {
        const sp = new URLSearchParams({ cli, rs, com, dep, loc, cia, dist });
        const r = await fetch(`/api/clientes/buscar?${sp}`);
        if (!r.ok) throw new Error(r.status === 401 ? "La sesión venció. Vuelva a iniciar sesión." : "No se pudo buscar clientes.");
        const d = (await r.json()) as { clientes: ClienteResumen[]; hayMas: boolean };
        if (id === reqId.current) { setLista(d.clientes); setHayMas(d.hayMas); }
      } catch (e) {
        if (id === reqId.current) setError((e as Error).message);
      } finally {
        if (id === reqId.current) setCargando(false);
      }
    }, 250);
    return () => clearTimeout(t);
  }, [cli, rs, com, dep, loc, cia, dist, hayCriterio]);

  const opcionesCli = useMemo(() => [...new Set(lista.map((c) => c.nombre))], [lista]);
  const opcionesRs = useMemo(() => [...new Set(lista.map((c) => c.razon_social).filter((x): x is string => !!x))], [lista]);
  const elegir = (c: ClienteResumen | null) => { setElegido(c); onChange(c); };

  return (
    <div className="space-y-3 md:col-span-2">
      <input ref={validacion} name="cliente_id" required tabIndex={-1} aria-hidden className="sr-only" value={elegido?.id ?? ""} onChange={() => {}} />
      {elegido ? (
        <div className="rounded-md border border-brand-200 bg-brand-50 p-4">
          <div className="flex items-start justify-between gap-3">
            <div>
              <div className="label !mb-0">Cliente *</div>
              <div className="text-base font-semibold text-slate-900">{elegido.nombre}</div>
              {elegido.razon_social && elegido.razon_social.toLowerCase() !== elegido.nombre.toLowerCase() && (
                <div className="text-sm text-slate-600">Razón social: {elegido.razon_social}</div>
              )}
            </div>
            <button type="button" className="btn-ghost shrink-0" onClick={() => elegir(null)}>Cambiar</button>
          </div>
          <dl className="mt-3 grid gap-x-6 gap-y-2 text-sm md:grid-cols-2">
            <div><dt className="label !mb-0">Ubicación</dt><dd>{[elegido.localidad, elegido.departamento].filter(Boolean).join(", ") || "—"}</dd></div>
            <div><dt className="label !mb-0">Nombre comercial (opcional)</dt><dd>{elegido.nombre_comercial ?? "—"}</dd></div>
            <div><dt className="label !mb-0">Distribuidor</dt><dd>{elegido.distribuidores.join(" · ") || "—"}</dd></div>
            <div><dt className="label !mb-0">Líneas de negocio</dt><dd>{elegido.companias.join(" · ") || "—"}</dd></div>
            <div className="md:col-span-2"><dt className="label !mb-0">Marcas</dt><dd>{elegido.marcas.join(" · ") || "—"}</dd></div>
            <div><dt className="label !mb-0">Compra directa</dt><dd className="font-medium">{elegido.compra_directa ? "Sí" : "No"}</dd></div>
          </dl>
        </div>
      ) : (
        <>
          <div className="label !mb-0">Buscar cliente * <span className="normal-case text-slate-400">(use los filtros y los campos de búsqueda, y elija de la lista)</span></div>
          <div className="grid gap-3 md:grid-cols-4">
            <select className={sel} value={dep} onChange={(e) => { setDep(e.target.value); setLoc(""); }} aria-label="Departamento">
              <option value="">Departamento</option>
              {filtros.departamentos.map((d) => <option key={d.nombre} value={d.nombre}>{d.nombre}</option>)}
            </select>
            <select className={sel} value={loc} onChange={(e) => setLoc(e.target.value)} aria-label="Localidad">
              <option value="">Localidad</option>
              {localidades.map((l) => <option key={l} value={l}>{l}</option>)}
            </select>
            <select className={sel} value={cia} onChange={(e) => setCia(e.target.value)} aria-label="Línea de negocio">
              <option value="">Línea de negocio</option>
              {filtros.companias.map((c) => <option key={c} value={c}>{c}</option>)}
            </select>
            <select className={sel} value={dist} onChange={(e) => setDist(e.target.value)} aria-label="Distribuidor">
              <option value="">Distribuidor</option>
              {filtros.distribuidores.map((d) => <option key={d} value={d}>{d}</option>)}
            </select>
          </div>
          <div className="grid gap-3 md:grid-cols-3">
            <div>
              <label className="label">Cliente</label>
              <input className="input" list="opc-cliente" value={cli} onChange={(e) => setCli(e.target.value)} autoComplete="off" placeholder="Desplegar o escribir…" />
              <datalist id="opc-cliente">{opcionesCli.map((n) => <option key={n} value={n} />)}</datalist>
            </div>
            <div>
              <label className="label">Razón social</label>
              <input className="input" list="opc-rs" value={rs} onChange={(e) => setRs(e.target.value)} autoComplete="off" placeholder="Desplegar o escribir…" />
              <datalist id="opc-rs">{opcionesRs.map((n) => <option key={n} value={n} />)}</datalist>
            </div>
            <div>
              <label className="label">Nombre comercial</label>
              <input className="input" value={com} onChange={(e) => setCom(e.target.value)} autoComplete="off" placeholder="Si no lo encuentra por los otros…" />
            </div>
          </div>
          {!hayCriterio && <p className="text-xs text-slate-500">Elija un filtro o escriba al menos 2 letras en Cliente, Razón social o Nombre comercial.</p>}
          {error && <p className="text-xs text-red-600">{error}</p>}
          {hayCriterio && !error && (
            <div className="max-h-72 overflow-y-auto rounded-md border border-slate-200 bg-white">
              {cargando && lista.length === 0 && <p className="px-3 py-2 text-sm text-slate-500">Buscando…</p>}
              {!cargando && lista.length === 0 && <p className="px-3 py-2 text-sm text-slate-500">No hay clientes con esos filtros. Si no figura, pida al administrador que lo cargue.</p>}
              <ul className="divide-y divide-slate-100">
                {lista.map((c) => (
                  <li key={c.id}>
                    <button type="button" onClick={() => elegir(c)} className="block w-full px-3 py-2 text-left text-sm hover:bg-brand-50">
                      <span className="font-medium">{c.nombre}</span>
                      <span className="text-slate-500">{c.razon_social && c.razon_social.toLowerCase() !== c.nombre.toLowerCase() ? ` — ${c.razon_social}` : ""}</span>
                      <span className="block text-xs text-slate-400">{[c.localidad, c.departamento].filter(Boolean).join(", ")}{c.distribuidores.length ? ` · ${c.distribuidores.join(" / ")}` : ""}</span>
                    </button>
                  </li>
                ))}
              </ul>
              {hayMas && <p className="border-t border-slate-100 px-3 py-2 text-xs text-slate-400">Hay más resultados: agregue filtros o más letras para acotar.</p>}
            </div>
          )}
        </>
      )}
    </div>
  );
}
