export interface ClienteResumen {
  id: string; nombre: string; razon_social: string | null; departamento: string | null; localidad: string | null;
  nombre_comercial: string | null; compra_directa: boolean; companias: string[]; marcas: string[]; distribuidores: string[];
}
export const CAMPOS_CLIENTE = "id,nombre,razon_social,departamento,localidad,nombre_comercial,compra_directa,companias,marcas,distribuidores";

export interface Filtros {
  departamentos: { nombre: string; localidades: string[] }[];
  companias: string[];
  distribuidores: string[];
}

/** Nombre completo para listas: "CLIENTE — Razón social (Localidad)". */
export function etiquetaCliente(c: Pick<ClienteResumen, "nombre" | "razon_social" | "localidad">): string {
  const rs = c.razon_social && c.razon_social.trim().toLowerCase() !== c.nombre.trim().toLowerCase() ? ` — ${c.razon_social}` : "";
  return `${c.nombre}${rs}${c.localidad ? ` (${c.localidad})` : ""}`;
}
