import { accesoPedidos, boleta, etiqueta, listaPedidos } from "../../lib/pedidos-handlers.js";
import { adapt } from "../../lib/vercel-adapter.js";

// Consulta de pedidos para clientes: /api/pedidos/{acceso,lista,boleta,etiqueta}.
const acciones = { acceso: accesoPedidos, lista: listaPedidos, boleta, etiqueta };

export default adapt(async (req, res) => {
  const accion = new URL(req.originalUrl ?? req.url, "https://www.nutricionpura.cl").pathname.split("/").filter(Boolean).pop();
  const handler = Object.hasOwn(acciones, accion) ? acciones[accion] : null;
  if (!handler) return res.status(404).json({ error: "No encontrado" });
  return handler(req, res);
});
