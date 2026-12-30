import { createHash, createHmac, timingSafeEqual } from "node:crypto";
import { crearEtiqueta, numeroPedido, tieneDireccion } from "./etiqueta.js";

// Correo que se envía cuando Khipu (o Flow, en pedidos antiguos) confirma un pago y el pedido aún no tiene dirección de despacho.
// El enlace lleva el id del pedido firmado, así el cliente puede completar sus datos desde cualquier dispositivo.
const SITE = (process.env.SITE_URL || "https://www.nutricionpura.cl").replace(/\/$/, "");
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const secreto = () => process.env.ADMIN_SESSION_SECRET || "";
const firma = (id, uso = "envio") => createHmac("sha256", secreto()).update(uso + ":" + id).digest("hex").slice(0, 32);

export const refEnvio = id => `${id}.${firma(id)}`;
export const enlaceEnvio = id => `${SITE}/?envio=${refEnvio(id)}`;

// Enlace del comprobante: firma distinta a la de envío, porque solo permite ver el pedido y no cambiar la dirección.
// El "#" evita que la referencia quede en registros del servidor o en el historial de analítica.
export const refBoleta = id => secreto() ? `${id}.${firma(id, "boleta")}` : null;
export const idDesdeBoleta = ref => idDesdeRef(ref, "boleta");

// Etiqueta de despacho en PDF. Es un enlace directo (sin "#") para que el PDF abra en cualquier teléfono o correo.
export const refEtiqueta = id => secreto() ? `${id}.${firma(id, "etiqueta")}` : null;
export const enlaceEtiqueta = id => secreto() ? `${SITE}/api/pedidos/etiqueta?ref=${refEtiqueta(id)}` : null;
export const idDesdeEtiqueta = ref => idDesdeRef(ref, "etiqueta");

// Devuelve el id del pedido si la referencia es válida; si no, null.
export function idDesdeRef(ref, uso = "envio") {
  if (!secreto() || typeof ref !== "string" || ref.length > 80) return null;
  const [id, sig] = ref.split(".");
  if (!UUID.test(id || "") || typeof sig !== "string") return null;
  const a = Buffer.from(firma(id, uso)), b = Buffer.from(sig);
  return a.length === b.length && timingSafeEqual(a, b) ? id : null;
}

const NOMBRES = { berberina: "Berberina Nutre Pure", magnesio: "Magnesio Nutre Pure", prueba: "Producto de prueba" };
const clp = n => "$" + new Intl.NumberFormat("es-CL").format(n);
const esc = s => String(s).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);

export function correoEnvio(order) {
  const link = enlaceEnvio(order.id);
  const items = (order.items || []).map(i => `<tr><td style="padding:6px 0">${esc(NOMBRES[i.id] || i.id)}</td><td style="padding:6px 0;text-align:right">× ${Number(i.quantity) || 0}</td></tr>`).join("");
  return {
    subject: "¡Gracias por tu compra! Falta tu dirección de envío",
    html: `<div style="font-family:Arial,sans-serif;max-width:520px;margin:auto;color:#163e30">
<p style="font-size:13px;letter-spacing:.12em;font-weight:bold;margin:0 0 6px">NUTRICIÓN PURA</p>
<h2 style="margin:0 0 12px">Tu pago está confirmado ✓</h2>
<p>¡Gracias por tu compra! Para despachar tu pedido solo nos falta saber <b>dónde lo enviamos</b>. Toma menos de un minuto.</p>
<p style="margin:24px 0"><a href="${link}" style="background:#ffd23f;color:#111;padding:14px 24px;border-radius:999px;text-decoration:none;font-weight:bold">Completar mis datos de envío</a></p>
<table style="width:100%;border-collapse:collapse;font-size:14px;border-top:1px solid #dde5df;border-bottom:1px solid #dde5df;margin:8px 0 16px">${items}<tr><td style="padding:8px 0;font-weight:bold">Total pagado</td><td style="padding:8px 0;text-align:right;font-weight:bold">${clp(order.amount)}</td></tr></table>
<p style="font-size:13px;color:#5b6b62">Si el botón no funciona, copia este enlace en tu navegador:<br><a href="${link}" style="color:#163e30;word-break:break-all">${link}</a></p>
<p style="font-size:13px;color:#5b6b62">¿Dudas? Escríbenos por WhatsApp al +56 9 5715 3442.</p>
<hr style="border:none;border-top:1px solid #dde5df;margin:24px 0">
<p style="font-size:12px;color:#7a877f">Recibes este correo porque compraste en nutricionpura.cl. Pedido ${esc(order.id.slice(0, 8).toUpperCase())}.</p></div>`,
  };
}

export async function enviarCorreoEnvio(order) {
  if (!process.env.RESEND_API_KEY || !secreto()) return false;
  const { subject, html } = correoEnvio(order);
  const r = await fetch("https://api.resend.com/emails", {
    method: "POST",
    // La clave evita duplicados si la pasarela confirma el pago dos veces (Resend la recuerda 24 h).
    headers: { Authorization: "Bearer " + process.env.RESEND_API_KEY, "Content-Type": "application/json", "Idempotency-Key": "envio-" + order.id },
    body: JSON.stringify({ from: process.env.RESEND_FROM || "Nutrición Pura <hola@nutricionpura.cl>", to: [order.email], reply_to: process.env.RESEND_REPLY_TO || "nowymusic2@gmail.com", subject, html }),
    signal: AbortSignal.timeout(8000),
  });
  if (!r.ok) console.error("Resend rejected the shipping email", { httpStatus: r.status });
  return r.ok;
}

// Confirmación del pedido: sale cuando ya hay pago y dirección, con la etiqueta adjunta y un botón que la abre.
export function correoConfirmacion(order) {
  const link = enlaceEtiqueta(order.id), c = order.customer, numero = numeroPedido(order.id);
  const items = (order.items || []).map(i => `<tr><td style="padding:6px 0">${esc(i.name || NOMBRES[i.id] || i.id)}</td><td style="padding:6px 0;text-align:right">× ${Number(i.quantity) || 0}</td></tr>`).join("");
  return {
    subject: `Pedido ${numero} confirmado`,
    html: `<div style="font-family:Arial,sans-serif;max-width:520px;margin:auto;color:#163e30">
<p style="font-size:13px;letter-spacing:.12em;font-weight:bold;margin:0 0 6px">NUTRICIÓN PURA</p>
<h2 style="margin:0 0 12px">Pedido ${numero} confirmado ✓</h2>
<p>El pago y la dirección están listos. La etiqueta de despacho va adjunta en PDF y también se abre desde este botón:</p>
<p style="margin:24px 0"><a href="${link}" target="_blank" rel="noopener" style="background:#ffd23f;color:#111;padding:14px 24px;border-radius:999px;text-decoration:none;font-weight:bold">Ver etiqueta de despacho</a></p>
<table style="width:100%;border-collapse:collapse;font-size:14px;border-top:1px solid #dde5df;border-bottom:1px solid #dde5df;margin:8px 0 16px">${items}<tr><td style="padding:8px 0;font-weight:bold">Total pagado</td><td style="padding:8px 0;text-align:right;font-weight:bold">${clp(order.amount)}</td></tr></table>
<p style="font-size:14px"><b>Enviamos a:</b> ${esc([c.firstName, c.lastName].filter(Boolean).join(" "))}${c.rut ? `<br>RUT ${esc(c.rut)}` : ""}<br>${esc([c.address, c.unit, c.comuna, c.region].filter(Boolean).join(", "))}</p>
<p style="font-size:13px;color:#5b6b62">¿Hay algo que corregir? Escríbenos por WhatsApp al +56 9 5715 3442.</p>
<hr style="border:none;border-top:1px solid #dde5df;margin:24px 0">
<p style="font-size:12px;color:#7a877f">Recibes este correo porque compraste en nutricionpura.cl.</p></div>`,
  };
}

// Va al cliente, con copia oculta a la tienda. Nunca lanza un error: un correo fallido no debe afectar al pago ni a la dirección.
export async function enviarConfirmacion(order) {
  if (!process.env.RESEND_API_KEY || !secreto() || !tieneDireccion(order)) return false;
  const tienda = process.env.PEDIDOS_EMAIL || process.env.RESEND_REPLY_TO || "nowymusic2@gmail.com";
  try {
    const { subject, html } = correoConfirmacion(order);
    const body = JSON.stringify({
      from: process.env.RESEND_FROM || "Nutrición Pura <hola@nutricionpura.cl>", to: [order.email], bcc: [tienda],
      reply_to: process.env.RESEND_REPLY_TO || "nowymusic2@gmail.com", subject, html,
      attachments: [{ filename: `etiqueta-${numeroPedido(order.id)}.pdf`, content: Buffer.from(await crearEtiqueta(order)).toString("base64") }],
    });
    // La clave incluye el contenido: un aviso repetido no duplica el correo, pero una dirección corregida sí envía la etiqueta nueva.
    const clave = `confirmacion-${order.id}-${createHash("sha256").update(body).digest("hex").slice(0, 16)}`;
    for (let intento = 0; intento < 2; intento++) {
      try {
        const r = await fetch("https://api.resend.com/emails", {
          method: "POST",
          headers: { Authorization: "Bearer " + process.env.RESEND_API_KEY, "Content-Type": "application/json", "Idempotency-Key": clave },
          body, signal: AbortSignal.timeout(8000),
        });
        if (r.ok) return true;
        console.error("Resend rejected the confirmation email", { httpStatus: r.status });
      } catch { console.error("Confirmation email request failed", { intento }); }
    }
  } catch (error) { console.error("Confirmation email could not be built", { message: error.message }); }
  return false;
}
