// Cupones de descuento (tabla np_cupones). El % reemplaza al 10 % web y se aplica al total de productos tras los packs.
export const normalizarCupon = c => typeof c === "string" ? c.trim().toUpperCase() : "";
export const codigoValido = c => /^[A-Z0-9_-]{3,30}$/.test(c);
export const porcentajeValido = n => Number.isInteger(n) && n >= 1 && n <= 90;
export class CuponInvalido extends Error { constructor() { super("El cupón no es válido o ya no está activo."); } }
// Devuelve el % del cupón activo, null si no se pidió cupón, o lanza CuponInvalido.
export async function buscarCupon(db, codigo) {
  if (codigo == null || codigo === "") return null;
  const c = normalizarCupon(codigo);
  if (!codigoValido(c)) throw new CuponInvalido();
  const { data, error } = await db.from("np_cupones").select("codigo,porcentaje,activo").eq("codigo", c).maybeSingle();
  if (error || !data || !data.activo || !porcentajeValido(data.porcentaje)) throw new CuponInvalido();
  return { codigo: data.codigo, porcentaje: data.porcentaje };
}
