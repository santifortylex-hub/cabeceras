"use client";
import { useEffect, useMemo, useRef, useState } from "react";
import type { ClienteResumen, Filtros } from "@/lib/clientes";

const sel = "input";

import { Combo, ListaVirtual } from "@/components/combo";

const quitaTildes = (v: string) => v.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();

export default function ClientePicker({ filtros, onChange }: { filtros: Filtros; onChange: (c: ClienteResumen | null) => void }) {
  const [dep, setDep] = useState(""), [loc, setLoc] = useState(""), [cia, setCia] = useState(""), [dist, setDist] = useState("");
  const [cli, setCli] = useState(""), [rs, setRs] = useState(""), [com, setCom] = useState("");
  const [todos, setTodos] = useState<ClienteResumen[]>([]);
  const [cargando, setCargando] = useState(true);
  const [error, setError] = useState("");
  const [elegido, setElegido] = useState<ClienteResumen | null>(null);
  const validacion = useRef<HTMLInputElement>(null);
  // Campo oculto obligatorio: el formulario no se envía sin un cliente elegido de la lista.
  useEffect(() => { validacion.current?.setCustomValidity(elegido ? "" : "Elija un cliente de la lista"); }, [elegido]);

  // Carga todos los clientes (por páginas) una sola vez; los desplegables filtran en el navegador.
  useEffect(() => {
    let vivo = true;
    (async () => {
      try {
        const acumulado: ClienteResumen[] = [];
        for (let pagina = 0; ; pagina++) {
          const r = await fetch(`/api/clientes/todos?pagina=${pagina}`);
          if (!r.ok) throw new Error(r.status === 401 ? "La sesión venció. Vuelva a iniciar sesión." : "No se pudo cargar la lista de clientes.");
          const d = (await r.json()) as { clientes: ClienteResumen[]; fin: boolean };
          acumulado.push(...d.clientes);
          if (vivo) setTodos([...acumulado]);
          if (d.fin) break;
        }
      } catch (e) {
        if (vivo) setError((e as Error).message);
      } finally {
        if (vivo) setCargando(false);
      }
    })();
    return () => { vivo = false; };
  }, []);

  const localidades = useMemo(() => {
    if (dep) return filtros.departamentos.find((d) => d.nombre === dep)?.localidades ?? [];
    return [...new Set(filtros.departamentos.flatMap((d) => d.localidades))].sort((a, b) => a.localeCompare(b));
  }, [dep, filtros]);

  const coincide = (c: ClienteResumen, ignorar?: "cli" | "rs") =>
    (!dep || c.departamento === dep) && (!loc || c.localidad === loc) &&
    (!cia || c.companias.includes(cia)) && (!dist || c.distribuidores.includes(dist)) &&
    (ignorar === "cli" || !cli || c.nombre === cli) && (ignorar === "rs" || !rs || c.razon_social === rs) &&
    (!com.trim() || quitaTildes(c.nombre_comercial ?? "").includes(quitaTildes(com.trim())));

  // Cada desplegable ofrece los valores que siguen siendo posibles con los demás filtros (todos, sin recorte).
  const opcionesCli = useMemo(() => [...new Set(todos.filter((c) => coincide(c, "cli")).map((c) => c.nombre))],
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [todos, dep, loc, cia, dist, rs, com]);
  const opcionesRs = useMemo(() => [...new Set(todos.filter((c) => coincide(c, "rs")).map((c) => c.razon_social).filter((x): x is string => !!x))],
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [todos, dep, loc, cia, dist, cli, com]);
  const lista = useMemo(() => todos.filter((c) => coincide(c)),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [todos, dep, loc, cia, dist, cli, rs, com]);

  const hayFiltros = !!(dep || loc || cia || dist || cli || rs || com);
  const limpiar = () => { setDep(""); setLoc(""); setCia(""); setDist(""); setCli(""); setRs(""); setCom(""); };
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
          <div className="flex items-center justify-between gap-3">
            <div className="label !mb-0">Cliente * <span className="normal-case text-slate-400">(filtre con los desplegables y elija de la lista)</span></div>
            {hayFiltros && <button type="button" onClick={limpiar} className="text-xs font-medium text-brand-700 underline">Borrar filtros y selección</button>}
          </div>
          <div className="grid gap-3 md:grid-cols-4">
            <select className={sel} value={dep} onChange={(e) => { setDep(e.target.value); setLoc(""); }} aria-label="Departamento" title="Para borrar, elija la primera opción">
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
            <Combo etiqueta="Cliente" placeholder="Desplegar o escribir…" opciones={opcionesCli} valor={cli} onChange={setCli} />
            <Combo etiqueta="Razón social" placeholder="Desplegar o escribir…" opciones={opcionesRs} valor={rs} onChange={setRs} />
            <div>
              <label className="label">Nombre comercial</label>
              <div className="relative">
                <input className="input pr-8" value={com} onChange={(e) => setCom(e.target.value)} autoComplete="off" placeholder="Si no lo encuentra por los otros…" />
                {com && <button type="button" aria-label="Borrar nombre comercial" onClick={() => setCom("")} className="absolute right-2 top-1/2 -translate-y-1/2 px-1 text-slate-400 hover:text-slate-700">×</button>}
              </div>
            </div>
          </div>
          {error && <p className="text-xs text-red-600">{error}</p>}
          {!error && (
            <div className="rounded-md border border-slate-200 bg-white">
              <div className="border-b border-slate-100 px-3 py-1 text-xs text-slate-500">
                {cargando ? `Cargando clientes… (${todos.length.toLocaleString("es-UY")})` : `${lista.length.toLocaleString("es-UY")} clientes con estos filtros`}
              </div>
              {!cargando && lista.length === 0 ? (
                <p className="px-3 py-2 text-sm text-slate-500">No hay clientes con esos filtros. Si no figura, pida al administrador que lo cargue.</p>
              ) : (
                <ListaVirtual items={lista} altoFila={52} alto={312} fila={(c) => (
                  <button type="button" onClick={() => elegir(c)} className="block h-full w-full overflow-hidden border-b border-slate-100 px-3 py-1 text-left text-sm hover:bg-brand-50">
                    <span className="block truncate"><span className="font-medium">{c.nombre}</span>
                      <span className="text-slate-500">{c.razon_social && c.razon_social.toLowerCase() !== c.nombre.toLowerCase() ? ` — ${c.razon_social}` : ""}</span></span>
                    <span className="block truncate text-xs text-slate-400">{[c.localidad, c.departamento].filter(Boolean).join(", ")}{c.distribuidores.length ? ` · ${c.distribuidores.join(" / ")}` : ""}</span>
                  </button>
                )} />
              )}
            </div>
          )}
        </>
      )}
    </div>
  );
}
