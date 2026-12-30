import { createHash, createHmac, timingSafeEqual } from "node:crypto";
import { getSupabase, setCors } from "./flow-handlers.js";
import { enlaceEnvio, idDesdeBoleta, idDesdeEtiqueta, refBoleta } from "./envio-correo.js";
import { crearEtiqueta, numeroPedido, tieneDireccion } from "./etiqueta.js";
import { providerOf } from "./khipu.js";

// Consulta de pedidos para clientes. Escribir un correo no basta para ver sus compras (cualquiera podría hacerlo):
// se envía a ese correo un enlace firmado, válido entre 24 y 25 horas, y solo ese enlace muestra los pedidos.
const SITE = "https://www.nutricionpura.cl";
const HORA = 36e5;
const VENTANA = 10 * 60_000; // un solo correo por dirección cada 10 minutos
const TABLAS = ["flow_orders", "mercadopago_orders"];
const VISIBLES = ["paid", "pending", "refunded"];
const secreto = () => process.env.ADMIN_SESSION_SECRET || "";
const firmar = (texto) => createHmac("sha256", secreto()).update("pedidos:" + texto).digest("base64url");
const normalizar = (email) => (typeof email === "string" ? email.trim().toLowerCase() : "");
const esCorreo = (email) => email.length <= 254 && /^[^\s@*%\\]+@[^\s@*%\\]+\.[^\s@*%\\]+$/.test(email);

export function crearAcceso(email, ahora = Date.now()) {
  const datos = Buffer.from(JSON.stringify({ e: normalizar(email), x: Math.ceil(ahora / HORA) * HORA + 24 * HORA })).toString("base64url");
  return `${datos}.${firmar(datos)}`;
}

export function correoDesdeAcceso(acceso, ahora = Date.now()) {
  if (!secreto() || typeof acceso !== "string" || acceso.length > 700) return null;
  const [datos, firma] = acceso.split(".");
  if (!datos || !firma) return null;
  const a = Buffer.from(firmar(datos)), b = Buffer.from(firma);
  if (a.length !== b.length || !timingSafeEqual(a, b)) return null;
  try {
    const { e, x } = JSON.parse(Buffer.from(datos, "base64url").toString());
    return Number(x) > ahora && esCorreo(e) ? e : null;
  } catch {
    return null;
  }
}

const proveedor = (tabla, fila) => (tabla === "flow_orders" ? providerOf(fila) : "Mercado Pago");

async function pedidosDe(email) {
  const patron = email.replace(/_/g, "\\_");
  const grupos = await Promise.all(TABLAS.map(async (tabla) => {
    const { data, error } = await getSupabase().from(tabla).select("*").ilike("email", patron)
      .in("status", VISIBLES).order("created_at", { ascending: false }).limit(100);
    if (error) throw new Error("Could not read orders: " + error.code);
    // ilike es una búsqueda por patrón: se confirma que el correo sea exactamente el mismo.
    return data.filter((fila) => normalizar(fila.email) === email).map((fila) => ({ ...fila, tabla }));
  }));
  return grupos.flat().sort((a, b) => String(b.created_at).localeCompare(String(a.created_at)));
}

export function vistaPedido(fila) {
  const cliente = fila.customer;
  const productos = (Array.isArray(fila.items) ? fila.items : []).map(({ id, name, quantity, unitPrice }) => ({ id, name, quantity, unitPrice }));
  return {
    numero: String(fila.id).slice(0, 8).toUpperCase(),
    fecha: fila.created_at,
    estado: fila.status,
    medio: proveedor(fila.tabla, fila),
    productos,
    subtotal: fila.subtotal,
    descuento: fila.discount,
    despacho: fila.shipping ?? fila.amount - fila.subtotal + fila.discount,
    total: fila.amount,
    direccion: cliente?.address ? [cliente.address, cliente.unit, cliente.comuna, cliente.region].filter(Boolean).join(", ") : null,
  };
}

function preparar(req, res) {
  if (!setCors(req, res)) return false;
  res.set("Cache-Control", "private, no-store");
  if (req.method !== "POST") {
    res.set("Allow", "POST, OPTIONS").status(405).json({ error: "Método no permitido." });
    return false;
  }
  if (!secreto()) {
    res.status(503).json({ error: "La consulta de pedidos no está disponible en este momento." });
    return false;
  }
  return true;
}

export function correoAcceso(email, ahora = Date.now()) {
  const link = `${SITE}/pedidos#acceso=${crearAcceso(email, ahora)}`;
  return {
    subject: "Tus pedidos en Nutrición Pura",
    html: `<div style="font-family:Arial,sans-serif;max-width:520px;margin:auto;color:#163e30">
<p style="font-size:13px;letter-spacing:.12em;font-weight:bold;margin:0 0 6px">NUTRICIÓN PURA</p>
<h2 style="margin:0 0 12px">Consulta tus pedidos</h2>
<p>Pediste ver las compras hechas con este correo. El enlace funciona durante 24 horas.</p>
<p style="margin:24px 0"><a href="${link}" style="background:#ffd23f;color:#111;padding:14px 24px;border-radius:999px;text-decoration:none;font-weight:bold">Ver mis pedidos</a></p>
<p style="font-size:13px;color:#5b6b62">Si el botón no funciona, copia este enlace en tu navegador:<br><a href="${link}" style="color:#163e30;word-break:break-all">${link}</a></p>
<p style="font-size:12px;color:#7a877f">Si no lo pediste tú, ignora este mensaje: nadie puede ver tus pedidos sin este enlace. No lo compartas.</p></div>`,
  };
}

export async function accesoPedidos(req, res) {
  if (!preparar(req, res)) return;
  const email = normalizar(req.body?.email);
  if (!esCorreo(email)) {
    res.status(400).json({ error: "Ingresa un correo electrónico válido." });
    return;
  }
  if (!process.env.RESEND_API_KEY) {
    res.status(503).json({ error: "La consulta de pedidos no está disponible en este momento." });
    return;
  }
  try {
    if ((await pedidosDe(email)).length) {
      const ventana = Math.floor(Date.now() / VENTANA);
      const huella = createHash("sha256").update(email).digest("hex").slice(0, 40);
      const { subject, html } = correoAcceso(email, ventana * VENTANA);
      const r = await fetch("https://api.resend.com/emails", {
        method: "POST",
        // Misma clave y mismo contenido dentro de la ventana: Resend no repite el envío aunque se pida muchas veces.
        headers: { Authorization: "Bearer " + process.env.RESEND_API_KEY, "Content-Type": "application/json", "Idempotency-Key": `pedidos-${huella}-${ventana}` },
        body: JSON.stringify({ from: process.env.RESEND_FROM || "Nutrición Pura <hola@nutricionpura.cl>", to: [email], reply_to: process.env.RESEND_REPLY_TO || "nowymusic2@gmail.com", subject, html }),
        signal: AbortSignal.timeout(8000),
      });
      // Se registra, pero no se informa al visitante: revelaría que ese correo sí tiene compras.
      if (!r.ok) console.error("Resend rejected the orders email", { httpStatus: r.status });
    }
    // La respuesta es la misma haya o no pedidos, para no revelar quién compró.
    res.status(200).json({ ok: true });
  } catch (error) {
    console.error("Orders access email failed", { message: error.message });
    res.status(502).json({ error: "No pudimos enviar el enlace. Inténtalo nuevamente." });
  }
}

export async function listaPedidos(req, res) {
  if (!preparar(req, res)) return;
  const email = correoDesdeAcceso(req.body?.acceso);
  if (!email) {
    res.status(401).json({ error: "El enlace venció o no es válido. Pide uno nuevo con tu correo." });
    return;
  }
  try {
    const pedidos = (await pedidosDe(email)).map((fila) => ({
      ...vistaPedido(fila),
      boleta: fila.status === "paid" ? refBoleta(fila.id) : null,
      // Solo los pedidos de flow_orders (Khipu y Flow) piden la dirección después del pago.
      completarEnvio: fila.status === "paid" && fila.tabla === "flow_orders" && !fila.customer?.address ? enlaceEnvio(fila.id) : null,
    }));
    res.status(200).json({ email, pedidos });
  } catch (error) {
    console.error("Orders list failed", { message: error.message });
    res.status(502).json({ error: "No pudimos cargar tus pedidos. Inténtalo nuevamente." });
  }
}

export async function boleta(req, res) {
  if (!preparar(req, res)) return;
  const id = idDesdeBoleta(req.body?.ref);
  if (!id) {
    res.status(404).json({ error: "El enlace del comprobante no es válido." });
    return;
  }
  try {
    for (const tabla of TABLAS) {
      const { data, error } = await getSupabase().from(tabla).select("*").eq("id", id).maybeSingle();
      if (error) throw new Error("Could not read order: " + error.code);
      if (!data) continue;
      if (data.status !== "paid") {
        res.status(409).json({ error: "Este pedido no tiene un pago confirmado." });
        return;
      }
      const cliente = data.customer;
      res.status(200).json({
        ...vistaPedido({ ...data, tabla }),
        cliente: cliente?.firstName ? `${cliente.firstName} ${cliente.lastName ?? ""}`.trim() : null,
        rut: cliente?.rut ?? null,
        email: data.email,
      });
      return;
    }
    res.status(404).json({ error: "No encontramos el pedido." });
  } catch (error) {
    console.error("Receipt failed", { message: error.message });
    res.status(502).json({ error: "No pudimos cargar el comprobante. Inténtalo nuevamente." });
  }
}

// Etiqueta de despacho: GET /api/pedidos/etiqueta?ref=<id>.<firma>. Se abre en una pestaña, así que los errores van como texto.
export async function etiqueta(req, res) {
  res.set("Cache-Control", "private, no-store");
  res.set("X-Robots-Tag", "noindex");
  res.set("Referrer-Policy", "no-referrer");
  const aviso = (status, texto) => { res.set("Content-Type", "text/plain; charset=utf-8"); res.status(status).send(texto); };
  if (req.method !== "GET") return aviso(405, "Método no permitido.");
  const id = idDesdeEtiqueta(new URL(req.originalUrl ?? req.url, SITE).searchParams.get("ref"));
  if (!id) return aviso(404, "El enlace de la etiqueta no es válido.");
  try {
    for (const tabla of TABLAS) {
      const { data, error } = await getSupabase().from(tabla).select("*").eq("id", id).maybeSingle();
      if (error) throw new Error("Could not read order: " + error.code);
      if (!data) continue;
      if (data.status !== "paid") return aviso(409, "Este pedido no tiene un pago confirmado.");
      if (!tieneDireccion(data)) return aviso(409, "El cliente aún no completa su dirección de envío.");
      const pdf = Buffer.from(await crearEtiqueta(data));
      res.set("Content-Type", "application/pdf");
      res.set("Content-Disposition", `inline; filename="etiqueta-${numeroPedido(id)}.pdf"`);
      res.status(200).end(pdf);
      return;
    }
    return aviso(404, "No encontramos el pedido.");
  } catch (error) {
    console.error("Shipping label failed", { message: error.message });
    return aviso(502, "No pudimos crear la etiqueta. Inténtalo nuevamente.");
  }
}
