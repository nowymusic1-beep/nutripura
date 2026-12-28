// Cliente de la API v3 de Khipu (https://docs.khipu.com). La clave viaja solo desde el servidor.
const API = "https://payment-api.khipu.com/v3";
// Máximo por cobro que Khipu permite a la cuenta. Al 28 dic 2026 es $5.000; cuando Khipu lo suba, definir KHIPU_MAX_CLP en Vercel.
export const khipuMax = () => { const n = Number(process.env.KHIPU_MAX_CLP); return Number.isInteger(n) && n > 0 ? n : 5000; };
const PAYMENT_ID = /^[a-z0-9]{8,24}$/i;

// Los pedidos de Khipu viven en flow_orders junto al historial de Flow. Se distinguen por flow_order:
// "khipu:<payment_id>" en Khipu ("khipu" mientras se crea el cobro) y el número de Flow, o vacío, en los antiguos.
export const KHIPU_MARK = "khipu";
export const khipuRef = (paymentId) => `${KHIPU_MARK}:${paymentId}`;
export const isKhipuOrder = (flowOrder) => flowOrder === KHIPU_MARK || String(flowOrder ?? "").startsWith(`${KHIPU_MARK}:`);
export const providerOf = (row) => (isKhipuOrder(row?.flow_order) ? "Khipu" : "Flow");
export const paymentIdFrom = (flowOrder) => (isKhipuOrder(flowOrder) ? String(flowOrder).split(":")[1] || null : null);
export const validPaymentId = (id) => typeof id === "string" && PAYMENT_ID.test(id);

export async function khipuRequest(path, body, timeout = 15000) {
  const key = process.env.KHIPU_API_KEY;
  if (!key) throw new Error("Missing required environment variable: KHIPU_API_KEY");
  const response = await fetch(API + path, {
    method: body ? "POST" : "GET",
    headers: { "x-api-key": key, Accept: "application/json", ...(body ? { "Content-Type": "application/json" } : {}) },
    ...(body ? { body: JSON.stringify(body) } : {}),
    signal: AbortSignal.timeout(timeout),
  });
  const result = await response.json().catch(() => null);
  if (!response.ok || !result) {
    // Código, mensaje y campos rechazados: nunca la clave ni los datos del cliente (se ocultan correos y direcciones web).
    const clean = (text) => String(text ?? "").replace(/https?:\/\/\S+/g, "[url]").replace(/\S+@\S+/g, "[correo]").slice(0, 160);
    const fields = (Array.isArray(result?.errors) ? result.errors : []).slice(0, 5).map((e) => ({ field: clean(e?.field), message: clean(e?.message) }));
    // En texto plano: los registros de Vercel no despliegan objetos anidados.
    console.error("Khipu API request failed", JSON.stringify({ httpStatus: response.status, message: clean(result?.message), fields }));
    throw Object.assign(new Error("No fue posible comunicarse con Khipu."), { httpStatus: response.status, khipuFields: fields.map((e) => e.field) });
  }
  return result;
}

// Khipu separa el estado ("done") de su detalle: un cobro "done" puede haber sido rechazado o reversado.
export function mapKhipuStatus(status, detail) {
  if (detail === "reversed" || detail === "fully-refunded") return "refunded";
  if (detail === "rejected-by-payer" || detail === "marked-as-abuse") return "failed";
  if (status === "done" && ["normal", "marked-paid-by-receiver", "partially-refunded"].includes(detail)) return "paid";
  return "pending";
}

export function khipuPaymentMatches(payment, order) {
  return payment.payment_id === order.paymentId && payment.transaction_id === order.commerceOrder &&
    Number(payment.amount) === order.amount && payment.currency === "CLP";
}

export function khipuCheckoutUrl(value) {
  const url = new URL(value);
  if (url.protocol !== "https:" || !/(^|\.)khipu\.com$/.test(url.hostname)) throw new Error("Khipu devolvió una dirección de pago no válida.");
  return url.href;
}

// Comprueba la clave con una consulta de solo lectura (lista de bancos), sin crear cobros.
export async function pingKhipu() {
  if (!process.env.KHIPU_API_KEY) return { status: "off", detail: "Falta KHIPU_API_KEY en Production." };
  const start = Date.now();
  try {
    await khipuRequest("/banks", null, 6000);
    const ms = Date.now() - start;
    return { status: ms > 2500 ? "warn" : "ok", detail: "La API de Khipu responde y la clave es válida.", latencyMs: ms };
  } catch (error) {
    const rejected = [401, 403].includes(error.httpStatus);
    return { status: "down", detail: rejected ? "Khipu rechazó la clave (HTTP " + error.httpStatus + "); revisa KHIPU_API_KEY." : "No se pudo conectar con Khipu" + (error.httpStatus ? " (HTTP " + error.httpStatus + ")" : "") + ".", latencyMs: Date.now() - start };
  }
}
