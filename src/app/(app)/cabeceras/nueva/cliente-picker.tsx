"use client";
import { useEffect, useMemo, useRef, useState } from "react";
import type { ClienteResumen, Filtros } from "@/lib/clientes";

const sel = "input";

import { Combo, ListaVirtual } from "@/components/combo";

const quitaTildes = (v: string) => v.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();

export default function ClientePicker({ filtros, onChange }: { filtros: Filtros; onChange: (c: ClienteResumen | null) => void }) {
  const [cia, setCia] = useState(""), [dist, setDist] = useState("");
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

  const coincide = (c: ClienteResumen, ignorar?: "cli" | "rs") =>
    (!cia || c.companias.includes(cia)) && (!dist || c.distribuidores.includes(dist)) &&
    (ignorar === "cli" || !cli || c.nombre === cli) && (ignorar === "rs" || !rs || c.razon_social === rs) &&
    (!com.trim() || quitaTildes(c.nombre_comercial ?? "").includes(quitaTildes(com.trim())));

  // Cada desplegable ofrece los valores que siguen siendo posibles con los demás filtros (todos, sin recorte).
  const opcionesCli = useMemo(() => [...new Set(todos.filter((c) => coincide(c, "cli")).map((c) => c.nombre))],
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [todos, cia, dist, rs, com]);
  const opcionesRs = useMemo(() => [...new Set(todos.filter((c) => coincide(c, "rs")).map((c) => c.razon_social).filter((x): x is string => !!x))],
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [todos, cia, dist, cli, com]);
  const lista = useMemo(() => todos.filter((c) => coincide(c)),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [todos, cia, dist, cli, rs, com]);

  // Distribuidor y línea de negocio se limitan entre sí: solo se ofrecen las combinaciones que existen.
  const opcionesCia = useMemo(() => {
    if (!dist || todos.length === 0) return filtros.companias;
    return [...new Set(todos.filter((c) => c.distribuidores.includes(dist)).flatMap((c) => c.companias))].sort((a, b) => a.localeCompare(b));
  }, [todos, dist, filtros]);
  const opcionesDist = useMemo(() => {
    if (!cia || todos.length === 0) return filtros.distribuidores;
    return [...new Set(todos.filter((c) => c.companias.includes(cia)).flatMap((c) => c.distribuidores))].sort((a, b) => a.localeCompare(b));
  }, [todos, cia, filtros]);
  const habilitado = !!(dist || cia);
  // Departamento y localidad son solo información: se completan cuando los clientes posibles coinciden.
  const unico = (f: (c: ClienteResumen) => string | null) => { const v = new Set(lista.map(f)); return v.size === 1 ? ([...v][0] ?? "") : ""; };
  const infoDep = habilitado ? unico((c) => c.departamento) : "", infoLoc = habilitado ? unico((c) => c.localidad) : "";
  const hayFiltros = !!(cia || dist || cli || rs || com);
  const limpiar = () => { setCia(""); setDist(""); setCli(""); setRs(""); setCom(""); };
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
            <div className="label !mb-0">Cliente * <span className="normal-case text-slate-400">(elija distribuidor o línea; luego cliente o razón social)</span></div>
            {hayFiltros && <button type="button" onClick={limpiar} className="text-xs font-medium text-brand-700 underline">Borrar filtros y selección</button>}
          </div>
          <div className="grid gap-3 md:grid-cols-2">
            <div>
              <label className="label">1) Distribuidor</label>
              <select className={sel} value={dist} onChange={(e) => { setDist(e.target.value); setCli(""); setRs(""); if (cia && e.target.value && !todos.some((c) => c.distribuidores.includes(e.target.value) && c.companias.includes(cia))) setCia(""); }} aria-label="Distribuidor">
                <option value="">Elija un distribuidor…</option>
                {opcionesDist.map((d) => <option key={d} value={d}>{d}</option>)}
              </select>
            </div>
            <div>
              <label className="label">o 1) Línea de negocio</label>
              <select className={sel} value={cia} onChange={(e) => { setCia(e.target.value); setCli(""); setRs(""); if (dist && e.target.value && !todos.some((c) => c.companias.includes(e.target.value) && c.distribuidores.includes(dist))) setDist(""); }} aria-label="Línea de negocio">
                <option value="">Elija una línea de negocio…</option>
                {opcionesCia.map((c) => <option key={c} value={c}>{c}</option>)}
              </select>
            </div>
          </div>
          {!habilitado && <p className="text-xs text-amber-700">Elija un distribuidor o una línea de negocio para habilitar los clientes y razones sociales posibles.</p>}
          <div className={`grid gap-3 md:grid-cols-3 ${habilitado ? "" : "pointer-events-none opacity-50"}`}>
            <Combo etiqueta="2) Cliente" placeholder={habilitado ? "Desplegar o escribir…" : "Primero elija distribuidor o línea"} opciones={opcionesCli} valor={cli} onChange={setCli} />
            <Combo etiqueta="2) Razón social" placeholder={habilitado ? "Desplegar o escribir…" : "Primero elija distribuidor o línea"} opciones={opcionesRs} valor={rs} onChange={setRs} />
            <div>
              <label className="label">Nombre comercial</label>
              <div className="relative">
                <input className="input pr-8" value={com} disabled={!habilitado} onChange={(e) => setCom(e.target.value)} autoComplete="off" placeholder="Si no lo encuentra por los otros…" />
                {com && <button type="button" aria-label="Borrar nombre comercial" onClick={() => setCom("")} className="absolute right-2 top-1/2 -translate-y-1/2 px-1 text-slate-400 hover:text-slate-700">×</button>}
              </div>
            </div>
          </div>
          <div className="grid gap-3 md:grid-cols-2">
            <div><label className="label">Departamento (informativo)</label><input className="input bg-slate-50" readOnly tabIndex={-1} value={infoDep} placeholder="Se completa al elegir el cliente" /></div>
            <div><label className="label">Localidad (informativo)</label><input className="input bg-slate-50" readOnly tabIndex={-1} value={infoLoc} placeholder="Se completa al elegir el cliente" /></div>
          </div>
          {error && <p className="text-xs text-red-600">{error}</p>}
          {!error && (
            <div className="rounded-md border border-slate-200 bg-white">
              <div className="border-b border-slate-100 px-3 py-1 text-xs text-slate-500">
                {!habilitado ? "Elija un distribuidor o una línea de negocio para ver los clientes." : cargando ? `Cargando clientes… (${todos.length.toLocaleString("es-UY")})` : `${lista.length.toLocaleString("es-UY")} clientes con estos filtros`}
              </div>
              {habilitado && !cargando && lista.length === 0 ? (
                <p className="px-3 py-2 text-sm text-slate-500">No hay clientes con esos filtros. Si no figura, pida al administrador que lo cargue.</p>
              ) : (
                <ListaVirtual items={habilitado ? lista : []} altoFila={52} alto={312} fila={(c) => (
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
