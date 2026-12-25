import { createHmac, timingSafeEqual } from "node:crypto";

const SITE = (process.env.SITE_URL || "https://www.nutricionpura.cl").replace(/\/$/, "");
const HORAS_MIN = 3;   // espera antes de escribir
const HORAS_MAX = 72;  // después de esto ya no se envía
const LOTE = 50;
const PAGINAS = 10;

const secreto = () => process.env.ADMIN_SESSION_SECRET || "";
export const firmarBaja = email => createHmac("sha256", secreto()).update("baja:" + email).digest("hex").slice(0, 32);
export function bajaValida(email, firma) {
  if (!secreto() || typeof firma !== "string") return false;
  const a = Buffer.from(firmarBaja(email)), b = Buffer.from(firma);
  return a.length === b.length && timingSafeEqual(a, b);
}

export function correoHtml(email) {
  const baja = `${SITE}/api/track?baja=${encodeURIComponent(email)}&t=${firmarBaja(email)}`;
  return {
    subject: "Dejaste tu pedido a medias · tu 10 % te espera",
    html: `<div style="font-family:Arial,sans-serif;max-width:520px;margin:auto;color:#163e30">
<h2 style="margin:0 0 12px">Tu carrito sigue esperándote</h2>
<p>Hola, vimos que dejaste productos de Nutrición Pura en tu carrito. Mantenemos tu <b>10 % de descuento</b> por comprar en nuestra web y los 2 libros digitales de regalo.</p>
<p style="margin:24px 0"><a href="${SITE}/" style="background:#163e30;color:#fff;padding:14px 22px;border-radius:999px;text-decoration:none;font-weight:bold">Terminar mi compra</a></p>
<p style="font-size:13px;color:#5b6b62">Pagas de forma segura con Khipu o Mercado Pago. Si tienes dudas, escríbenos por WhatsApp.</p>
<hr style="border:none;border-top:1px solid #dde5df;margin:24px 0">
<p style="font-size:12px;color:#7a877f">Recibes este correo porque dejaste tu correo en nutricionpura.cl para acceder al descuento. <a href="${baja}">No quiero recibir más correos</a>.</p></div>`,
  };
}

async function enviar(email, clave) {
  const { subject, html } = correoHtml(email);
  const r = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: { Authorization: "Bearer " + process.env.RESEND_API_KEY, "Content-Type": "application/json", "Idempotency-Key": clave },
    body: JSON.stringify({ from: process.env.RESEND_FROM || "Nutrición Pura <hola@nutricionpura.cl>", to: [email], subject, html, headers: { "List-Unsubscribe": `<${SITE}/api/track?baja=${encodeURIComponent(email)}&t=${firmarBaja(email)}>` } }),
  });
  return r.ok;
}

export async function recordarCarritos(db) {
  if (!process.env.RESEND_API_KEY || !secreto()) return { enviados: 0, motivo: "sin configuración" };
  const ahora = Date.now();
  const desde = new Date(ahora - HORAS_MAX * 36e5).toISOString(), hasta = new Date(ahora - HORAS_MIN * 36e5).toISOString();
  let enviados = 0, omitidos = 0, ultimo = 0;
  for (let pagina = 0; pagina < PAGINAS; pagina++) {
    const { data: leads, error } = await db.from("np_leads").select("id,email,visitor_id,created_at")
      .is("recordatorio_enviado_at", null).eq("baja", false).gte("created_at", desde).lte("created_at", hasta)
      .gt("id", ultimo).order("id").limit(LOTE);
    if (error) return { enviados, omitidos, motivo: "falta la migración de recordatorios" };
    if (!leads?.length) break;
    for (const lead of leads) {
      ultimo = lead.id;
      const ini = new Date(new Date(lead.created_at).getTime() - 2 * 36e5).toISOString();
      let carrito = false, compro = false;
      if (lead.visitor_id) {
        const { data: ev } = await db.from("np_eventos").select("tipo").eq("visitor_id", lead.visitor_id).gte("created_at", ini).in("tipo", ["agregar_carrito", "iniciar_pago", "compra"]);
        carrito = (ev || []).some(e => e.tipo !== "compra");
        compro = (ev || []).some(e => e.tipo === "compra");
      }
      if (!compro) {
        for (const t of ["flow_orders", "mercadopago_orders"]) {
          const { data: o } = await db.from(t).select("id").ilike("email", lead.email).eq("status", "paid").gte("created_at", ini).limit(1);
          if (o?.length) { compro = true; break; }
        }
      }
      if (!compro && !carrito) continue; // solo miró: no se le escribe
      // Reserva atómica: solo una ejecución puede quedarse con este contacto.
      const { data: reservado } = await db.from("np_leads").update({ recordatorio_enviado_at: new Date().toISOString() })
        .eq("id", lead.id).is("recordatorio_enviado_at", null).select("id");
      if (!reservado?.length) continue;
      if (compro) { omitidos++; continue; }
      if (await enviar(lead.email, "carrito-" + lead.id)) enviados++;
      else await db.from("np_leads").update({ recordatorio_enviado_at: null }).eq("id", lead.id); // reintento en la próxima ejecución
    }
  }
  return { enviados, omitidos };
}
