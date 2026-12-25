import { createFlowPayment, flowConfirmation, flowReturn, getPaymentStatus } from "../../lib/flow-handlers.js";
import { adapt } from "../../lib/vercel-adapter.js";

// Flow está oculto en el checkout (se reactiva con FLOW_ENABLED=true). Las demás rutas atienden los pedidos ya hechos con Flow.
const acciones = { create: createFlowPayment, status: getPaymentStatus, confirmation: flowConfirmation, return: flowReturn };

export default adapt(async (req, res) => {
  const accion = new URL(req.originalUrl ?? req.url, "https://www.nutricionpura.cl").pathname.split("/").filter(Boolean).pop();
  const handler = Object.hasOwn(acciones, accion) ? acciones[accion] : null;
  if (!handler) return res.status(404).json({ error: "No encontrado" });
  return handler(req, res);
});
