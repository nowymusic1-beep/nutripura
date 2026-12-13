import { firmarBaja } from "./carrito.js";

// Envío de correos desde /admin con Resend. Cada tipo de correo define a quién le llega (segmento)
// y un asunto y mensaje por defecto, editables antes de enviar.
// Cada envío queda en np_envios_masivos (uno por tipo) y cada destinatario en np_envios_masivos_log.
const SITE = (process.env.SITE_URL || "https://www.nutricionpura.cl").replace(/\/$/, "");
const EMAIL = /^[^\s@]{1,64}@[^\s@]{1,190}\.[a-z]{2,24}$/i;
const LOTE = 100;          // máximo de Resend por llamada a /emails/batch
const PAUSA_MS = 600;      // ~2 llamadas por segundo (límite por defecto de Resend)
const MAX_FILAS = 20000;
const DIA = 864e5;
const WSP = "+56 9 4842 7395";
const FIRMA = "\n\n¡Gracias!\nEquipo Nutrición Pura";

// Orden = prioridad: si alguien cae en varios tipos elegidos a la vez, recibe solo el primero.
export const TIPOS = [
  { id: "pago_pendiente", nombre: "Pagos pendientes", descripcion: "Iniciaron un pago en los últimos 7 días y no lo completaron.",
    asunto: "Tu pago en Nutrición Pura quedó pendiente",
    mensaje: `Hola,\n\nVimos que empezaste un pago en nutricionpura.cl pero no se completó. Si tuviste algún problema, puedes intentarlo de nuevo cuando quieras: tu descuento web sigue disponible.\n\nSi necesitas ayuda, escríbenos por WhatsApp al ${WSP}.${FIRMA}` },
  { id: "carrito_diario", nombre: "Carrito pendiente (últimas 24 h)", descripcion: "Agregaron productos al carrito en las últimas 24 horas y no compraron.",
    asunto: "Tu carrito sigue pendiente · tu 10 % te espera",
    mensaje: `Hola,\n\nDejaste productos en tu carrito de Nutrición Pura. Lo guardamos para ti, junto con tu 10 % de descuento por comprar en la web y envío gratis desde 2 unidades.\n\nTermina tu compra cuando quieras.${FIRMA}` },
  { id: "carrito_abandonado", nombre: "Carritos abandonados", descripcion: "Agregaron productos al carrito en los últimos 30 días y no compraron.",
    asunto: "Dejaste tu pedido a medias · tu 10 % te espera",
    mensaje: `Hola,\n\nVimos que dejaste productos de Nutrición Pura en tu carrito. Mantenemos tu 10 % de descuento por comprar en la web, los 2 libros digitales de regalo y el envío gratis desde 2 unidades.\n\nSi tienes dudas, escríbenos por WhatsApp al ${WSP}.${FIRMA}` },
  { id: "seguimiento", nombre: "Seguimiento de pedidos", descripcion: "Compraron en los últimos 14 días.",
    asunto: "Tu pedido de Nutrición Pura",
    mensaje: `Hola,\n\n¡Gracias por tu compra! Te escribimos para contarte que estamos pendientes de tu pedido. Si tienes cualquier duda sobre el despacho o necesitas cambiar algún dato, escríbenos por WhatsApp al ${WSP} y te ayudamos.${FIRMA}` },
  { id: "feedback", nombre: "Feedback semanal", descripcion: "Compraron hace entre 7 y 14 días: les pedimos su opinión.",
    asunto: "¿Cómo te ha ido con tu compra?",
    mensaje: `Hola,\n\nYa llevas unos días con tu pedido de Nutrición Pura y nos encantaría saber cómo te ha ido. ¿Qué te ha parecido? Basta con responder este correo con tu opinión: la leemos toda.${FIRMA}` },
  { id: "recuperar", nombre: "Recuperar clientes (+1 mes sin comprar)", descripcion: "Su última compra fue hace más de 30 días.",
    asunto: "Te extrañamos en Nutrición Pura",
    mensaje: `Hola,\n\nHace un tiempo que no te vemos por nutricionpura.cl. Si ya se te está acabando tu suplemento, recuerda que comprando en la web tienes 10 % de descuento y envío gratis desde 2 unidades.\n\nTe esperamos.${FIRMA}` },
  { id: "contactos", nombre: "Todos los contactos del descuento", descripcion: "Todos los que dejaron su correo en el popup o en el carrito.",
    asunto: "Tu 10 % de descuento en Nutrición Pura te está esperando",
    mensaje: `Hola,\n\nGracias por dejarnos tu correo en nutricionpura.cl. Te recordamos que tienes un 10 % de descuento por comprar en nuestra web, además de 2 libros digitales de regalo y envío gratis desde 2 unidades.\n\nEl descuento se aplica directo en el carrito con el botón «Aplicar 10% dcto.».${FIRMA}` },
];
const TIPO = Object.fromEntries(TIPOS.map(t => [t.id, t]));

const esc = s => String(s).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
const dormir = ms => new Promise(r => setTimeout(r, ms));
const norm = e => String(e || "").trim().toLowerCase();
export const emailValido = e => typeof e === "string" && e.length <= 254 && EMAIL.test(e);
const enlaceBaja = email => `${SITE}/api/track?baja=${encodeURIComponent(email)}&t=${firmarBaja(email)}`;
const falla = (status, error) => ({ status, body: { error } });

export function validarContenido(body) {
  const asunto = typeof body?.asunto === "string" ? body.asunto.trim() : "";
  const mensaje = typeof body?.mensaje === "string" ? body.mensaje.replace(/\r\n/g, "\n").trim() : "";
  if (asunto.length < 3 || asunto.length > 150) return { error: "El asunto debe tener entre 3 y 150 caracteres." };
  if (mensaje.length < 10 || mensaje.length > 5000) return { error: "El mensaje debe tener entre 10 y 5.000 caracteres." };
  return { asunto, mensaje };
}

// El mensaje es texto plano: se escapa y cada párrafo pasa a <p>.
export function correoMasivo(email, asunto, mensaje) {
  const parrafos = mensaje.split(/\n{2,}/).map(p => `<p style="margin:0 0 14px;line-height:1.5">${esc(p).replace(/\n/g, "<br>")}</p>`).join("");
  const baja = enlaceBaja(email);
  return {
    subject: asunto,
    html: `<div style="font-family:Arial,sans-serif;max-width:520px;margin:auto;color:#163e30">
<p style="font-size:13px;letter-spacing:.12em;font-weight:bold;margin:0 0 16px">NUTRICIÓN PURA</p>
${parrafos}
<p style="margin:24px 0"><a href="${SITE}/" style="background:#ffd23f;color:#111;padding:14px 24px;border-radius:999px;text-decoration:none;font-weight:bold">Ir a la tienda</a></p>
<hr style="border:none;border-top:1px solid #dde5df;margin:24px 0">
<p style="font-size:12px;color:#7a877f">Recibes este correo porque dejaste tu correo o compraste en nutricionpura.cl. <a href="${baja}" style="color:#7a877f">No quiero recibir más correos</a>.</p></div>`,
    text: `${mensaje}\n\nTienda: ${SITE}/\n\nPara no recibir más correos: ${baja}`,
    headers: { "List-Unsubscribe": `<${baja}>` },
  };
}

/* ---------- Segmentos ---------- */
async function todas(consulta) {
  const out = [];
  for (let desde = 0; desde < MAX_FILAS; desde += 1000) {
    const { data, error } = await consulta().range(desde, desde + 999);
    if (error) return { error };
    out.push(...(data || []));
    if (!data || data.length < 1000) break;
  }
  return { data: out };
}
const esPrueba = o => Array.isArray(o.items) && o.items.some(i => i?.id === "prueba");

// Lee una vez los datos y calcula los correos de cada tipo. Devuelve {segmentos:{tipo:[email]}, bajas:Set, avisos:[]}
export async function calcularSegmentos(db, ahora = Date.now()) {
  const avisos = [];
  const leadsR = await todas(() => db.from("np_leads").select("id,email,visitor_id,baja").order("id"));
  if (leadsR.error) throw Object.assign(new Error("No se pudieron leer los contactos (np_leads)."), { status: 503 });
  const bajas = new Set(), leads = [];
  for (const l of leadsR.data) { const e = norm(l.email); if (l.baja) bajas.add(e); else if (emailValido(e)) leads.push({ ...l, email: e }); }

  const desdeOrd = new Date(ahora - 400 * DIA).toISOString();
  const pedidos = [];
  for (const t of ["flow_orders", "mercadopago_orders"]) {
    const r = await todas(() => db.from(t).select("id,email,status,created_at,items").gte("created_at", desdeOrd).order("created_at", { ascending: false }));
    if (r.error) { avisos.push("No se pudieron leer los pedidos de " + t + "."); continue; }
    for (const o of r.data) if (!esPrueba(o) && emailValido(norm(o.email))) pedidos.push({ ...o, email: norm(o.email), t: Date.parse(o.created_at) });
  }
  const ultimaCompra = new Map(), ultimoPendiente = new Map();
  for (const o of pedidos) {
    if (o.status === "paid") ultimaCompra.set(o.email, Math.max(ultimaCompra.get(o.email) || 0, o.t));
    else if (["pending", "failed", "initiation_failed", "creating"].includes(o.status)) ultimoPendiente.set(o.email, Math.max(ultimoPendiente.get(o.email) || 0, o.t));
  }

  // Carritos: eventos del visitante del contacto en los últimos 30 días.
  const visitantes = new Map(leads.filter(l => l.visitor_id).map(l => [l.visitor_id, l.email]));
  const ultimoCarrito = new Map(), compraEvento = new Map();
  if (visitantes.size) {
    const r = await todas(() => db.from("np_eventos").select("visitor_id,tipo,created_at").in("tipo", ["agregar_carrito", "iniciar_pago", "compra"]).gte("created_at", new Date(ahora - 30 * DIA).toISOString()).order("created_at", { ascending: false }));
    if (r.error) avisos.push("No se pudieron leer los eventos del carrito.");
    else for (const ev of r.data) {
      const email = visitantes.get(ev.visitor_id); if (!email) continue;
      const t = Date.parse(ev.created_at), m = ev.tipo === "compra" ? compraEvento : ultimoCarrito;
      m.set(email, Math.max(m.get(email) || 0, t));
    }
  }
  const comproDespues = (email, t) => (ultimaCompra.get(email) || 0) >= t - 2 * 36e5 || (compraEvento.get(email) || 0) >= t;

  const s = Object.fromEntries(TIPOS.map(t => [t.id, new Set()]));
  for (const l of leads) s.contactos.add(l.email);
  for (const [email, t] of ultimoCarrito) {
    if (comproDespues(email, t)) continue;
    s.carrito_abandonado.add(email);
    if (ahora - t <= DIA) s.carrito_diario.add(email);
  }
  for (const [email, t] of ultimoPendiente) if (ahora - t <= 7 * DIA && (ultimaCompra.get(email) || 0) < t) s.pago_pendiente.add(email);
  for (const [email, t] of ultimaCompra) {
    const dias = (ahora - t) / DIA;
    if (dias <= 14) s.seguimiento.add(email);
    if (dias >= 7 && dias <= 14) s.feedback.add(email);
    if (dias > 30) s.recuperar.add(email);
  }
  const segmentos = Object.fromEntries(Object.entries(s).map(([k, v]) => [k, [...v].filter(e => !bajas.has(e))]));
  return { segmentos, bajas, avisos };
}

// Reparte a cada persona en el primer tipo elegido (orden de TIPOS) para no mandarle dos correos.
export function asignar(segmentos, elegidos) {
  const usados = new Set(), out = {};
  for (const t of TIPOS) {
    if (!elegidos.includes(t.id)) continue;
    out[t.id] = (segmentos[t.id] || []).filter(e => !usados.has(e) && usados.add(e));
  }
  return out;
}

// Veces que a cada correo le hemos escrito (envíos exitosos del log).
async function historialPorCorreo(db) {
  const r = await todas(() => db.from("np_envios_masivos_log").select("email,envio_id,updated_at").eq("estado", "enviado").order("id"));
  const m = new Map();
  for (const x of r.data || []) { const v = m.get(x.email) || { veces: 0, ultimo: null, envios: [] }; v.veces++; if (!v.ultimo || x.updated_at > v.ultimo) v.ultimo = x.updated_at; v.envios.push(x.envio_id); m.set(x.email, v); }
  return m;
}

/* ---------- Resend ---------- */
async function llamarResend(correos, clave) {
  for (let intento = 0; intento < 3; intento++) {
    let r, j = {};
    try {
      r = await fetch("https://api.resend.com/emails/batch", {
        method: "POST",
        headers: { Authorization: "Bearer " + process.env.RESEND_API_KEY, "Content-Type": "application/json", "Idempotency-Key": clave },
        body: JSON.stringify(correos),
        signal: AbortSignal.timeout(20000),
      });
      j = await r.json().catch(() => ({}));
    } catch { if (intento < 2) { await dormir(1500); continue; } return { ok: false, error: "No se pudo conectar con Resend." }; }
    if (r.ok) return { ok: true, ids: (j.data || []).map(d => d.id) };
    const msg = String(j.message || j.name || "HTTP " + r.status).slice(0, 300);
    const cuota = r.status === 429 && /quota/i.test(String(j.name || "") + msg);
    if (r.status === 429 && !cuota && intento < 2) { await dormir(1500 * (intento + 1)); continue; }
    if (r.status >= 500 && intento < 2) { await dormir(1500); continue; }
    return { ok: false, cuota, error: (cuota ? "Límite de envíos de Resend alcanzado: " : "Resend respondió " + r.status + ": ") + msg };
  }
}

// Antes de enviar, cada destinatario queda en el log como "pendiente": si la función se corta,
// los que no alcanzaron a salir siguen ahí y se pueden reintentar.
async function guardarLog(db, filas) {
  for (let i = 0; i < filas.length; i += 500) {
    let { error } = await db.from("np_envios_masivos_log").upsert(filas.slice(i, i + 500), { onConflict: "envio_id,email" });
    if (error) { await dormir(500); ({ error } = await db.from("np_envios_masivos_log").upsert(filas.slice(i, i + 500), { onConflict: "envio_id,email" })); }
    if (error) return false;
  }
  return true;
}

// Envía en lotes y anota cada resultado. Se detiene si se acaba la cuota de Resend, si no se puede
// guardar el log o si se acerca el límite de tiempo de la función (el resto queda pendiente).
async function enviarLista(db, envio, lista, prefijoClave, estado) {
  const from = process.env.RESEND_FROM || "Nutrición Pura <hola@nutricionpura.cl>";
  const reply_to = process.env.RESEND_REPLY_TO || "nowymusic2@gmail.com";
  for (let i = 0; i < lista.length; i += LOTE) {
    if (estado.cortado) return;
    if (Date.now() - estado.inicio > estado.presupuestoMs) { estado.cortado = "Se alcanzó el tiempo máximo de un envío; quedan pendientes para reintentar."; return; }
    const lote = lista.slice(i, i + LOTE);
    if (estado.llamadas++) await dormir(PAUSA_MS);
    const res = await llamarResend(lote.map(to => ({ from, to: [to], reply_to, ...correoMasivo(to, envio.asunto, envio.mensaje) })), `${prefijoClave}-${i / LOTE}`);
    if (!res.ok && res.cuota) estado.cortado = res.error;
    const ahora = new Date().toISOString();
    const ok = await guardarLog(db, lote.map((email, k) => res.ok
      ? { envio_id: envio.id, email, estado: "enviado", resend_id: res.ids[k] || null, error: null, updated_at: ahora }
      : { envio_id: envio.id, email, estado: res.cuota ? "pendiente" : "fallido", resend_id: null, error: res.error, updated_at: ahora }));
    if (!ok) { estado.cortado = "No se pudo guardar el log en Supabase; el envío se detuvo."; estado.errorLog = true; return; }
  }
}

async function cerrar(db, id, nota) {
  const cuenta = e => db.from("np_envios_masivos_log").select("id", { count: "exact", head: true }).eq("envio_id", id).in("estado", e);
  const [ok, mal] = await Promise.all([cuenta(["enviado"]), cuenta(["fallido", "pendiente"])]);
  const enviados = ok.count || 0, fallidos = mal.count || 0;
  const estado = fallidos === 0 ? "completado" : enviados === 0 ? "fallido" : "parcial";
  let error = nota || null;
  if (!error && fallidos) { const { data: ult } = await db.from("np_envios_masivos_log").select("error").eq("envio_id", id).in("estado", ["fallido", "pendiente"]).order("updated_at", { ascending: false }).limit(1); error = ult?.[0]?.error || "Quedaron correos pendientes."; }
  await db.from("np_envios_masivos").update({ enviados, fallidos, estado, error, terminado_at: new Date().toISOString() }).eq("id", id);
  return { id, enviados, fallidos, estado, aviso: nota || null };
}

// Envío retirado antes de mandar nada: sus destinatarios no quedan para reintentar.
async function cancelar(db, id, nota) {
  await db.from("np_envios_masivos_log").update({ estado: "cancelado", error: nota }).eq("envio_id", id);
  await db.from("np_envios_masivos").update({ estado: "cancelado", enviados: 0, fallidos: 0, error: nota, terminado_at: new Date().toISOString() }).eq("id", id);
}

// Candado: solo puede haber un envío "enviando" a la vez. Tras crear o tomar el envío propio se revisa
// si hay otro activo; si lo hay, el más nuevo se retira sin enviar nada.
const VENTANA_MS = 15 * 60000;
async function otroEnCurso(db, propio) {
  const { data } = await db.from("np_envios_masivos").select("id,created_at,terminado_at").eq("estado", "enviando").limit(50);
  const vivo = r => Date.parse(r.terminado_at || r.created_at) > Date.now() - VENTANA_MS; // terminado_at = última vez que se tomó
  return (data || []).some(r => r.id !== propio && vivo(r) && (propio == null || r.id < propio || r.terminado_at));
}

export async function tablasListas(db) {
  const [a, b] = await Promise.all([
    db.from("np_envios_masivos").select("id,tipo", { head: true, count: "exact" }).limit(1),
    db.from("np_envios_masivos_log").select("id", { head: true, count: "exact" }).limit(1),
  ]);
  return !a.error && !b.error;
}

/* ---------- Acciones del admin ---------- */
// Resumen para la sección: tipos con su cantidad y el historial de envíos.
export async function resumen(db) {
  const listo = await tablasListas(db);
  let seg = null, error = null;
  try { seg = await calcularSegmentos(db); } catch (e) { error = e.message; }
  const tipos = TIPOS.map(t => ({ id: t.id, nombre: t.nombre, descripcion: t.descripcion, asunto: t.asunto, mensaje: t.mensaje, cantidad: seg ? seg.segmentos[t.id].length : null }));
  let historial = [];
  if (listo) {
    // Envíos que quedaron "enviando" porque la función se cortó: se cierran y quedan para reintentar.
    const { data: colgados } = await db.from("np_envios_masivos").select("id,created_at,terminado_at").eq("estado", "enviando").limit(50);
    for (const r of colgados || []) if (Date.parse(r.terminado_at || r.created_at) < Date.now() - VENTANA_MS) await cerrar(db, r.id, "El envío se interrumpió; reintenta los pendientes.");
 const { data } = await db.from("np_envios_masivos").select("id,created_at,admin,tipo,asunto,prueba,destinatarios,enviados,fallidos,estado,error").order("created_at", { ascending: false }).limit(100); historial = (data || []).map(h => ({ ...h, tipo_nombre: TIPO[h.tipo]?.nombre || h.tipo })); }
  return { listo, resend: !!process.env.RESEND_API_KEY, tipos, historial, avisos: seg?.avisos || [], error, bajas: seg ? seg.bajas.size : null };
}

// Lista de personas para los tipos elegidos, con cuántas veces se les ha escrito.
export async function vistaPrevia(db, elegidos) {
  const { segmentos } = await calcularSegmentos(db);
  const asignados = asignar(segmentos, elegidos);
  const hist = (await tablasListas(db)) ? await historialPorCorreo(db) : new Map();
  const personas = [];
  for (const [tipo, lista] of Object.entries(asignados)) for (const email of lista) {
    const h = hist.get(email) || { veces: 0, ultimo: null };
    const tambien = elegidos.filter(t => t !== tipo && segmentos[t]?.includes(email)).map(t => TIPO[t].nombre);
    personas.push({ email, tipo, tipo_nombre: TIPO[tipo].nombre, veces: h.veces, ultimo: h.ultimo, tambien });
  }
  return { porTipo: Object.fromEntries(Object.entries(asignados).map(([k, v]) => [k, v.length])), total: personas.length, personas };
}

export async function detalle(db, id) {
  const { data, error } = await db.from("np_envios_masivos_log").select("email,estado,error,resend_id,updated_at").eq("envio_id", id).order("estado").order("email").limit(MAX_FILAS);
  return error ? null : data || [];
}

const tiposValidos = v => Array.isArray(v) && v.length > 0 && v.length <= TIPOS.length && v.every(t => Object.hasOwn(TIPO, t));

// body: {tipos:[{id,asunto,mensaje}], confirmar:N} | {prueba:"correo", tipos:[{id,asunto,mensaje}]} | {reintentar:id}
export async function ejecutar(db, body, admin) {
  if (!process.env.RESEND_API_KEY) return falla(503, "Falta RESEND_API_KEY en Vercel.");
  if (!process.env.ADMIN_SESSION_SECRET) return falla(503, "Falta ADMIN_SESSION_SECRET (se usa para el enlace de baja).");
  if (!(await tablasListas(db))) return falla(503, "Falta crear las tablas del log de correos en Supabase (migración 20261213_np_envios_masivos.sql).");
  if (await otroEnCurso(db, null)) return falla(409, "Ya hay un envío en curso. Espera a que termine.");
  const estado = { llamadas: 0, cortado: null, inicio: Date.now(), presupuestoMs: Number(process.env.ENVIO_MASIVO_MAX_MS) || 40000 };

  if (body?.reintentar !== undefined) {
    const id = Number(body.reintentar);
    if (!Number.isInteger(id) || id <= 0) return falla(400, "Envío inválido.");
    const { data: env } = await db.from("np_envios_masivos").select("id,asunto,mensaje,prueba").eq("id", id).maybeSingle();
    if (!env) return falla(404, "No se encontró ese envío.");
    // Se toma el envío de forma atómica: solo una petición pasa de "no enviando" a "enviando".
    const { data: tomado } = await db.from("np_envios_masivos").update({ estado: "enviando", terminado_at: new Date().toISOString() }).eq("id", id).neq("estado", "enviando").select("id");
    if (!tomado?.length) return falla(409, "Ese envío ya se está procesando.");
    if (await otroEnCurso(db, id)) { await cerrar(db, id, "Se canceló el reintento: había otro envío en curso."); return falla(409, "Ya hay un envío en curso. Espera a que termine."); }
    const { data: pend } = await db.from("np_envios_masivos_log").select("email").eq("envio_id", id).in("estado", ["fallido", "pendiente"]).limit(MAX_FILAS);
    const { bajas } = await calcularSegmentos(db);
    const lista = (pend || []).map(p => p.email).filter(e => !bajas.has(e));
    if (!lista.length) { await cerrar(db, id); return falla(400, "No hay destinatarios pendientes para reintentar."); }
    await enviarLista(db, env, lista, `masivo-${id}-r${Date.now()}`, estado);
    return { status: 200, body: { envios: [await cerrar(db, id, estado.cortado)] } };
  }

  const pedidos = Array.isArray(body?.tipos) ? body.tipos : [];
  if (!tiposValidos(pedidos.map(t => t?.id)) || new Set(pedidos.map(t => t.id)).size !== pedidos.length) return falla(400, "Elige al menos un tipo de correo válido.");
  const contenidos = [];
  for (const t of pedidos) { const c = validarContenido(t); if (c.error) return falla(400, TIPO[t.id].nombre + ": " + c.error); contenidos.push({ id: t.id, ...c }); }

  let asignados, prueba = false;
  if (body?.prueba !== undefined) {
    const e = norm(body.prueba);
    if (!emailValido(e)) return falla(400, "Correo de prueba inválido.");
    asignados = Object.fromEntries(contenidos.map(c => [c.id, [e]])); prueba = true;
  } else {
    const { segmentos } = await calcularSegmentos(db);
    asignados = asignar(segmentos, contenidos.map(c => c.id));
    const total = Object.values(asignados).reduce((n, l) => n + l.length, 0);
    if (!total) return falla(400, "No hay destinatarios para los tipos elegidos.");
    if (Number(body?.confirmar) !== total) return falla(409, `La lista cambió: ahora son ${total} correos. Revisa y confirma de nuevo.`);
  }
  // Se registran todos los envíos y sus destinatarios como pendientes antes de mandar nada.
  const envios = [], creados = [];
  for (const c of contenidos) {
    const lista = asignados[c.id] || [];
    if (!lista.length) continue;
    const { data: env, error } = await db.from("np_envios_masivos").insert({ admin: String(admin || "").slice(0, 120), tipo: c.id, asunto: c.asunto, mensaje: c.mensaje, prueba, destinatarios: lista.length, estado: "enviando" }).select("id,asunto,mensaje").single();
    if (error || !env) { for (const x of creados) await cancelar(db, x.env.id, "No se pudo registrar el envío."); return falla(503, "No se pudo registrar el envío en Supabase."); }
    creados.push({ env, lista, tipo: c.id });
    if (!(await guardarLog(db, lista.map(email => ({ envio_id: env.id, email, estado: "pendiente", error: null, updated_at: new Date().toISOString() }))))) {
      for (const x of creados) await cancelar(db, x.env.id, "No se pudo guardar el log en Supabase; no se envió nada.");
      return falla(503, "No se pudo guardar el log en Supabase; no se envió nada.");
    }
  }
  if (await otroEnCurso(db, creados[0]?.env.id)) {
    for (const x of creados) await cancelar(db, x.env.id, "Cancelado: había otro envío en curso.");
    return falla(409, "Ya hay un envío en curso. Espera a que termine.");
  }
  for (const x of creados) {
    await enviarLista(db, x.env, x.lista, `masivo-${x.env.id}`, estado);
    envios.push({ tipo: x.tipo, ...(await cerrar(db, x.env.id, estado.cortado)) });
  }
  return { status: 200, body: { envios } };
}

export const tiposDesdeQuery = q => { const v = String(q || "").split(",").filter(Boolean); return tiposValidos(v) ? v : null; };
