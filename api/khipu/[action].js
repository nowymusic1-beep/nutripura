import { createKhipuPayment, getPaymentStatus, khipuHealth, khipuWebhook } from "../../lib/flow-handlers.js";
import { adapt } from "../../lib/vercel-adapter.js";

// Una sola función para /api/khipu/{create,status,webhook,estado}: Vercel Hobby permite máximo 12 funciones.
const acciones = { create: createKhipuPayment, status: getPaymentStatus, webhook: khipuWebhook, estado: khipuHealth };

export default adapt(async (req, res) => {
  const accion = new URL(req.originalUrl ?? req.url, "https://www.nutricionpura.cl").pathname.split("/").filter(Boolean).pop();
  const handler = Object.hasOwn(acciones, accion) ? acciones[accion] : null;
  if (!handler) return res.status(404).json({ error: "No encontrado" });
  return handler(req, res);
});
