/** Evaluación mensual de una cabecera (misma regla que la vista v_cabecera_rentabilidad). */
export type Veredicto = "sin_datos" | "no_rentable" | "revisar" | "barbaro";
export interface Evaluacion {
  inversionMensual: number | null; ventaMensual: number | null; retorno: number | null; veredicto: Veredicto; mensaje: string;
}
export const DIAS_MES = 30.4375;

export function mesesContrato(inicio: string, fin: string): number | null {
  const a = Date.parse(inicio), b = Date.parse(fin);
  if (!isFinite(a) || !isFinite(b) || b <= a) return null;
  return Math.max(1, (b - a) / 86400000 / DIAS_MES);
}

/** minimo = umbral_rentable (15 %), bueno = umbral_no_rentable (30 %). */
export function evaluar(p: { costo: number | null; inicio: string; fin: string; venta: number | null; minimo: number; bueno: number }): Evaluacion {
  const meses = mesesContrato(p.inicio, p.fin);
  const inv = p.costo && p.costo > 0 && meses ? p.costo / meses : null;
  const base = { inversionMensual: inv, ventaMensual: p.venta, retorno: null as number | null };
  if (inv == null) return { ...base, veredicto: "sin_datos", mensaje: "Complete costo y fechas para evaluar la inversión por mes." };
  if (p.venta == null) return { ...base, veredicto: "sin_datos", mensaje: "Este cliente todavía no tiene ventas cargadas: no se puede evaluar." };
  const retorno = Math.round(((p.venta - inv) / inv) * 10000) / 100;
  const r = { ...base, retorno };
  if (p.venta <= inv) return { ...r, veredicto: "no_rentable", mensaje: "NO RENTABLE: la venta mensual es menor o igual a la inversión mensual." };
  if (retorno < p.minimo) return { ...r, veredicto: "no_rentable", mensaje: `NO RENTABLE: el retorno (${retorno.toLocaleString("es-UY")} %) está por debajo del ${p.minimo} % mínimo.` };
  if (retorno <= p.bueno) return { ...r, veredicto: "revisar", mensaje: `REVISAR: el retorno (${retorno.toLocaleString("es-UY")} %) está entre ${p.minimo} % y ${p.bueno} %.` };
  return { ...r, veredicto: "barbaro", mensaje: `¡BÁRBARO! El retorno (${retorno.toLocaleString("es-UY")} %) supera el ${p.bueno} %.` };
}
