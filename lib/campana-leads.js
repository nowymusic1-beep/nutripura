import { firmarBaja } from "./carrito.js";

// Correo para quienes dejaron su correo y celular a cambio del 10 % de descuento web.
// Por ahora solo se envía en modo prueba: el destino lo fija el servidor (nunca el navegador).
const SITE = () => (process.env.SITE_URL || "https://www.nutricionpura.cl").replace(/\/$/, "");
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function correoCampana(email, { prueba = false } = {}) {
  const baja = `${SITE()}/api/track?baja=${encodeURIComponent(email)}&t=${firmarBaja(email)}`;
  return {
    subject: (prueba ? "[PRUEBA] " : "") + "Tu 10 % de descuento en Nutrición Pura 🌿",
    baja,
    html: `<div style="font-family:Arial,sans-serif;max-width:520px;margin:auto;color:#163e30">
<p style="font-size:13px;letter-spacing:.12em;font-weight:bold;margin:0 0 6px">NUTRICIÓN PURA</p>
<h2 style="margin:0 0 12px">Tu 10 % de descuento te espera 🌿</h2>
<p>Gracias por registrarte en Nutrición Pura. Tu <b>10 % de descuento</b> sigue activo en nuestra web, y además te regalamos <b>2 libros digitales</b>.</p>
<p>🚚 <b>Envío gratis</b> desde 2 unidades. Despachamos a todo Chile.</p>
<p style="margin:24px 0"><a href="${SITE()}/" style="background:#163e30;color:#fff;padding:14px 22px;border-radius:999px;text-decoration:none;font-weight:bold">Comprar con mi 10 %</a></p>
<p style="font-size:13px;color:#5b6b62">Pagas de forma segura con Flow o Mercado Pago. Si tienes dudas, escríbenos por WhatsApp.</p>
<hr style="border:none;border-top:1px solid #dde5df;margin:24px 0">
<p style="font-size:12px;color:#7a877f">Recibes este correo porque dejaste tu correo en nutricionpura.cl para acceder al descuento. <a href="${baja}">No quiero recibir más correos</a>.</p></div>`,
  };
}

// Destino de la prueba: el correo de quien administra (si inició con Google) o el configurado en el servidor.
export function destinoPrueba(sesionUser) {
  const u = String(sesionUser || "").toLowerCase();
  const d = EMAIL.test(u) ? u : String(process.env.ADMIN_TEST_EMAIL || process.env.RESEND_REPLY_TO || "nowymusic2@gmail.com").trim().toLowerCase();
  return EMAIL.test(d) ? d : null;
}

export async function enviarPruebaCampana(sesionUser) {
  if (!process.env.RESEND_API_KEY || !process.env.ADMIN_SESSION_SECRET) return { ok: false, motivo: "Falta configurar RESEND_API_KEY en Vercel." };
  const to = destinoPrueba(sesionUser);
  if (!to) return { ok: false, motivo: "No hay un correo de prueba válido." };
  const { subject, html, baja } = correoCampana(to, { prueba: true });
  const r = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: { Authorization: "Bearer " + process.env.RESEND_API_KEY, "Content-Type": "application/json" },
    body: JSON.stringify({ from: process.env.RESEND_FROM || "Nutrición Pura <hola@nutricionpura.cl>", to: [to], subject, html, headers: { "List-Unsubscribe": `<${baja}>` } }),
    signal: AbortSignal.timeout(8000),
  });
  if (!r.ok) { console.error("Resend rejected the campaign test email", { httpStatus: r.status }); return { ok: false, motivo: "Resend rechazó el envío (" + r.status + ")." }; }
  return { ok: true, to };
}
