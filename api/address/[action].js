import { addressAutocomplete, addressVerify } from "../../lib/address-handlers.js";
import { addressMap } from "../../lib/address-map.js";
import { adapt } from "../../lib/vercel-adapter.js";

// Una sola función para /api/address/{autocomplete,verify,map}: Vercel Hobby permite máximo 12 funciones.
const acciones = { autocomplete: addressAutocomplete, verify: addressVerify, map: addressMap };

export default adapt(async (req, res) => {
  const accion = new URL(req.originalUrl ?? req.url, "https://www.nutricionpura.cl").pathname.split("/").filter(Boolean).pop();
  const handler = Object.hasOwn(acciones, accion) ? acciones[accion] : null;
  if (!handler) return res.status(404).json({ error: "No encontrado" });
  return handler(req, res);
});
