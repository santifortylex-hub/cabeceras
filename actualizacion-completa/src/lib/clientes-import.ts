/** Lectura de la planilla de clientes (se ejecuta en el navegador y se verifica con pruebas). */
export interface ClienteImport {
  nombre: string; razon_social: string | null; departamento: string | null; localidad: string | null;
  companias: string[]; marcas: string[]; distribuidores: string[];
  nombre_comercial?: string; compra_directa?: boolean;
}
export interface ResultadoLectura {
  clientes: ClienteImport[]; filasLeidas: number; filasVacias: number;
  incluyeComercial: boolean; incluyeDirecta: boolean; error?: string;
}

const norm = (v: unknown) =>
  String(v ?? "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/[_\s]+/g, " ").trim();
const txt = (v: unknown) => String(v ?? "").replace(/\s+/g, " ").trim();
const esSi = (v: unknown) => ["si", "s", "x", "1", "true", "verdadero", "directa", "directo", "yes"].includes(norm(v));
const SIN_DEFINIR = "Sin definir";
const ubic = (v: string) => (!v || /xxx/i.test(v) ? SIN_DEFINIR : v);
const partir = (v: unknown) => String(v ?? "").split(/[|;]/).map(txt).filter(Boolean);

export function leerClientes(filas: unknown[][]): ResultadoLectura {
  const vacio = { clientes: [], filasLeidas: 0, filasVacias: 0, incluyeComercial: false, incluyeDirecta: false };
  if (filas.length < 2) return { ...vacio, error: "El archivo no tiene filas de datos." };
  const cab = filas[0].map(norm);
  const col = (...alias: string[]) => cab.findIndex((h) => alias.includes(h));
  const iCli = col("cliente", "nombre", "nombre cliente", "nombre del cliente");
  const iRs = col("razon social", "rs");
  const iDep = col("departamento"), iLoc = col("localidad");
  const iCia = col("lineas de negocio", "linea de negocio", "lineas", "linea", "companias", "compania");
  const iMar = col("marcas", "marca");
  const iDis = col("distribuidores", "distribuidor");
  const iCom = col("nombre comercial", "comercial");
  const iDir = col("compra directa", "directa");
  if (iCli < 0) return { ...vacio, error: "Falta la columna «Cliente»." };

  const mapa = new Map<string, ClienteImport>();
  let vacias = 0;
  for (let r = 1; r < filas.length; r++) {
    const f = filas[r];
    const nombre = txt(f[iCli]);
    if (nombre.length < 1) { vacias++; continue; }
    const rs = iRs >= 0 ? txt(f[iRs]) : "";
    const loc = iLoc >= 0 ? ubic(txt(f[iLoc])) : "";
    const dep = iDep >= 0 ? ubic(txt(f[iDep])) : "";
    const clave = `${nombre.toLowerCase()}|${rs.toLowerCase()}|${loc.toLowerCase()}`;
    let c = mapa.get(clave);
    if (!c) {
      c = { nombre, razon_social: rs || null, departamento: dep || null, localidad: loc || null, companias: [], marcas: [], distribuidores: [] };
      mapa.set(clave, c);
    }
    const unir = (dest: string[], nuevos: string[]) => {
      for (const n of nuevos) if (!dest.some((d) => d.toLowerCase() === n.toLowerCase())) dest.push(n);
    };
    if (iCia >= 0) unir(c.companias, partir(f[iCia]));
    if (iMar >= 0) unir(c.marcas, partir(f[iMar]));
    if (iDis >= 0) unir(c.distribuidores, partir(f[iDis]));
    if (iCom >= 0) { const v = txt(f[iCom]); if (v) c.nombre_comercial = v; } // un dato vacío no borra el existente
    if (iDir >= 0) c.compra_directa = esSi(f[iDir]);
  }
  return { clientes: [...mapa.values()], filasLeidas: filas.length - 1, filasVacias: vacias, incluyeComercial: iCom >= 0, incluyeDirecta: iDir >= 0 };
}
