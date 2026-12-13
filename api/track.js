import { createClient } from "@supabase/supabase-js";
import { createHash } from "node:crypto";
import { adapt } from "../lib/vercel-adapter.js";
import { recordarCarritos, bajaValida } from "../lib/carrito.js";

const TIPOS = new Set([
  "pagina", "click", "click_mercadolibre", "click_whatsapp", "click_salida",
  "scroll", "ver_producto", "agregar_carrito", "iniciar_pago", "compra",
]);
const PLATAFORMAS = new Set([
  "meta", "tiktok", "google", "mercadolibre", "whatsapp", "instagram", "youtube", "email", "directo", "otro",
]);
const MAX_EVENTOS = 20;
const ORIGENES = /^https:\/\/((www\.)?nutricionpura\.cl|nutripura[a-z0-9-]*\.vercel\.app)$/;

const txt = (v, max) => (typeof v === "string" && v.trim() ? v.trim().slice(0, max) : null);
const num = v => (Number.isFinite(Number(v)) && v !== null && v !== "" ? Number(v) : null);

let db;
function cleanPage(v) {
  const raw = txt(v, 300);
  if (!raw) return raw;
  try {
    const u = new URL(raw, "https://x.cl");
    const prod = u.searchParams.get("producto");
    return u.pathname + (/^[a-z0-9-]{1,40}$/.test(prod || "") ? "?producto=" + prod : "");
  } catch { return txt(raw, 100); }
}
function client() {
  if (!process.env.SUPABASE_URL || !process.env.SUPABASE_SERVICE_ROLE_KEY) return null;
  db ??= createClient(process.env.SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE_KEY, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
  });
  return db;
}

export function normalizar(e) {
  if (!e || typeof e !== "object" || !TIPOS.has(e.tipo)) return null;
  const plataforma = PLATAFORMAS.has(e.plataforma) ? e.plataforma : e.plataforma ? "otro" : null;
  return {
    session_id: txt(e.session_id, 64),
    visitor_id: txt(e.visitor_id, 64),
    tipo: e.tipo,
    pagina: cleanPage(e.pagina),
    producto: txt(e.producto, 40),
    elemento: txt(e.elemento, 100),
    valor: num(e.valor),
    detalle: safeJson(e.detalle),
    referrer: txt(e.referrer, 300),
    origen: txt(e.origen, 80),
    medio: txt(e.medio, 80),
    plataforma,
    campana: txt(e.campana, 120),
    contenido: txt(e.contenido, 120),
    termino: txt(e.termino, 120),
    dispositivo: ["movil", "tablet", "escritorio"].includes(e.dispositivo) ? e.dispositivo : null,
  };
}

function safeJson(v) {
  if (!v || typeof v !== "object" || Array.isArray(v)) return null;
  const s = JSON.stringify(v);
  return s.length <= 1000 ? v : null;
}

function ipHash(req) {
  const raw = (req.get("x-vercel-forwarded-for") || req.get("x-forwarded-for") || req.get("x-real-ip") || "").split(",")[0].trim();
  if (!raw) return null;
  const dia = new Date().toISOString().slice(0, 10); // la sal cambia cada día: no se puede seguir a una persona entre días
  const sal = process.env.TRACK_SALT || process.env.ADMIN_SESSION_SECRET || "np";
  return createHash("sha256").update(sal + ":" + dia + ":" + raw).digest("hex").slice(0, 32);
}
const cab = (req, n, max) => {
  const v = req.get(n);
  if (!v) return null;
  try { return decodeURIComponent(v).slice(0, max); } catch { return String(v).slice(0, max); }
};

export async function track(req, res) {
  res.set("Cache-Control", "no-store");
  if (req.method === "GET") {
    const q = new URL(req.originalUrl || req.url, "https://x.cl").searchParams;
    if (q.get("vistas")) {
      const sb = client();
      if (!sb) return res.json({});
      res.set("Cache-Control", "public, s-maxage=120");
      const desde = new Date(Date.now() - 24 * 3600 * 1000).toISOString();
      const { data, error } = await sb.from("np_eventos").select("producto,visitor_id").eq("tipo", "ver_producto").gte("created_at", desde).limit(5000);
      if (error) return res.json({});
      const sets = {};
      for (const r of data || []) if (r.producto && r.visitor_id) (sets[r.producto] ??= new Set()).add(r.visitor_id);
      return res.json(Object.fromEntries(Object.entries(sets).map(([k, v]) => [k, v.size])));
    }
    if (q.get("baja")) {
      const email = q.get("baja").toLowerCase();
      const sb = client();
      if (!bajaValida(email, q.get("t")) || !sb) return res.status(400).send("Enlace inválido.");
      const { data: hechos } = await sb.from("np_leads").update({ baja: true }).eq("email", email).select("id");
      // Clientes que compraron sin dejar su correo en el popup: se guarda la baja igual.
      if (!hechos?.length) await sb.from("np_leads").insert({ email, telefono: "", pagina: "baja", baja: true });
      res.set("Content-Type", "text/html; charset=utf-8");
      return res.status(200).send("<p style=\"font-family:Arial;padding:24px\">Listo, no te enviaremos más correos.</p>");
    }
    if (q.get("cron")) {
      const clave = process.env.CRON_SECRET;
      if (!clave || req.get("authorization") !== "Bearer " + clave) return res.status(401).json({ error: "No autorizado" });
      const sb = client();
      if (!sb) return res.status(503).json({ error: "Sin base de datos" });
      return res.json(await recordarCarritos(sb));
    }
  }
  if (req.method !== "POST") return res.status(405).json({ error: "Método no permitido" });
  const origin = req.get("origin");
  if (origin && !ORIGENES.test(origin) && !/^http:\/\/localhost(:\d+)?$/.test(origin)) {
    return res.status(403).json({ error: "Origen no autorizado" });
  }
  let body = req.body;
  if (typeof body === "string") { try { body = JSON.parse(body); } catch { return res.status(400).json({ error: "JSON inválido" }); } }
  if (body?.lead) {
    const email = txt(body.lead.email, 120)?.toLowerCase();
    const digits = String(body.lead.phone || "").replace(/\D/g, "").replace(/^56/, "");
    // Desde el 12 dic 2026 el descuento pide solo correo; el celular es opcional.
    if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || (digits && !/^9\d{8}$/.test(digits))) return res.status(400).json({ error: "Datos inválidos" });
    const sb = client();
    if (!sb) return res.status(204).end();
    // Sin celular se guarda vacío y no se pisa el celular de un contacto que ya existe.
    const { error } = await sb.from("np_leads").upsert({ email, telefono: digits ? "+56" + digits : "", pagina: cleanPage(body.lead.pagina), session_id: txt(body.lead.session_id, 64), visitor_id: txt(body.lead.visitor_id, 64) }, { onConflict: "email", ignoreDuplicates: !digits });
    if (error) console.error("Lead upsert failed", { code: error.code });
    return res.status(204).end();
  }
  const lista = Array.isArray(body?.events) ? body.events.slice(0, MAX_EVENTOS) : [];
  const filas = lista.map(normalizar).filter(f => f && f.session_id);
  if (!filas.length) return res.status(400).json({ error: "Sin eventos válidos" });
  const supabase = client();
  if (!supabase) return res.status(204).end(); // sin base configurada: no falla la tienda
  const ua = txt(req.get("user-agent"), 300);
  const geo = { ip_hash: ipHash(req), pais: cab(req, "x-vercel-ip-country", 2), region: cab(req, "x-vercel-ip-country-region", 40), ciudad: cab(req, "x-vercel-ip-city", 80) };
  const { error } = await supabase.from("np_eventos").insert(filas.map(f => ({ ...f, user_agent: ua, ...geo })));
  if (error) { console.error("Track insert failed", { code: error.code }); return res.status(204).end(); }
  return res.status(204).end();
}

export default adapt(track);
