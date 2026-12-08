/** PostgREST devuelve como máximo 1000 filas por consulta: recorre todas las páginas. */
export async function traerTodo<T>(
  pagina: (desde: number, hasta: number) => PromiseLike<{ data: unknown[] | null; error: { message: string } | null }>,
): Promise<T[]> {
  const salida: T[] = [];
  const tam = 1000;
  for (let desde = 0; ; desde += tam) {
    const { data, error } = await pagina(desde, desde + tam - 1);
    if (error) throw new Error(error.message);
    salida.push(...((data ?? []) as T[]));
    if (!data || data.length < tam) break;
  }
  return salida;
}
