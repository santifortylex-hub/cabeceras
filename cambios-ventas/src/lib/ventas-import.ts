/** Lectura de la planilla mensual de ventas (se ejecuta en el navegador y se verifica con pruebas). */
export interface VentaImport { nombre: string; razon_social: string | null; localidad: string | null; venta: number }
export interface ResultadoVentas {
  ventas: VentaImport[]; filasLeidas: number; filasVacias: number; invalidas: number;
  negativos: number; ceros: number; duplicadas: number; error?: string;
}
const norm = (v: unknown) => String(v ?? "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
const txt = (v: unknown) => String(v ?? "").replace(/\s+/g, " ").trim();
const ubic = (v: string) => (!v || /xxx/i.test(v) ? "Sin definir" : v);

function numero(v: unknown): number | null {
  if (typeof v === "number") return isFinite(v) ? v : null;
  let s = String(v ?? "").trim().replace(/[^\d.,-]/g, "");
  if (!s || s === "-") return null;
  if (s.includes(",") && s.includes(".")) s = s.lastIndexOf(",") > s.lastIndexOf(".") ? s.replace(/\./g, "").replace(",", ".") : s.replace(/,/g, "");
  else if (s.includes(",")) s = s.replace(",", ".");
  const n = Number(s);
  return isFinite(n) ? n : null;
}

export function leerVentas(filas: unknown[][]): ResultadoVentas {
  const base = { ventas: [], filasLeidas: 0, filasVacias: 0, invalidas: 0, negativos: 0, ceros: 0, duplicadas: 0 };
  if (filas.length < 2) return { ...base, error: "El archivo no tiene filas de datos." };
  const cab = filas[0].map(norm);
  const iCli = cab.findIndex((h) => ["cliente", "nombre", "nombre cliente"].includes(h));
  const iRs = cab.findIndex((h) => ["razon social", "rs"].includes(h));
  const iLoc = cab.findIndex((h) => h === "localidad");
  const iVen = cab.findIndex((h) => h.startsWith("promedio de venta mensual") || h.startsWith("venta mensual promedio") || h === "promedio" || h === "venta mensual" || h === "venta");
  if (iCli < 0) return { ...base, error: "Falta la columna «Cliente»." };
  if (iVen < 0) return { ...base, error: "Falta la columna del promedio mensual («Promedio de venta mensual»)." };

  const mapa = new Map<string, VentaImport>();
  let vacias = 0, invalidas = 0, negativos = 0, ceros = 0, dup = 0;
  for (let r = 1; r < filas.length; r++) {
    const f = filas[r];
    const nombre = txt(f[iCli]);
    if (!nombre) { vacias++; continue; }
    const v = numero(f[iVen]);
    if (v == null) { invalidas++; continue; }
    const rs = iRs >= 0 ? txt(f[iRs]) : "";
    const loc = iLoc >= 0 ? ubic(txt(f[iLoc])) : "";
    let venta = v;
    if (venta < 0) { negativos++; venta = 0; }
    if (venta === 0) ceros++;
    const clave = `${nombre.toLowerCase()}|${rs.toLowerCase()}|${loc.toLowerCase()}`;
    if (mapa.has(clave)) dup++;
    mapa.set(clave, { nombre, razon_social: rs || null, localidad: loc || null, venta: Math.round(venta * 100) / 100 });
  }
  return { ventas: [...mapa.values()], filasLeidas: filas.length - 1, filasVacias: vacias, invalidas, negativos, ceros, duplicadas: dup };
}
