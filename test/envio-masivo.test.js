import test from "node:test";
import assert from "node:assert/strict";
import { correoMasivo, ejecutar, calcularSegmentos, asignar, vistaPrevia } from "../lib/envio-masivo.js";

process.env.ADMIN_SESSION_SECRET = "x".repeat(40);
process.env.RESEND_API_KEY = "re_test";

// Base en memoria con lo justo del cliente de Supabase que usa el módulo.
function fakeDb(tablas) {
  const ids = {};
  return {
    from(t) {
      const rows = (tablas[t] ??= []);
      let filtros = [], op = "select", payload = null, opts = {}, head = false, count = false, lim = Infinity, rng = null, ret = false;
      const q = {
        select(_c, o = {}) { if (op === "select") { head = !!o.head; count = !!o.count; } else ret = true; return q; },
        eq(k, v) { filtros.push(r => r[k] === v); return q; }, in(k, v) { filtros.push(r => v.includes(r[k])); return q; }, neq(k, v) { filtros.push(r => r[k] !== v); return q; }, gte(k, v) { filtros.push(r => r[k] >= v); return q; },
        order() { return q; }, limit(n) { lim = n; return q; }, range(a, b) { rng = [a, b]; return q; },
        insert(p) { op = "insert"; payload = p; return q; }, update(p) { op = "update"; payload = p; return q; },
        upsert(p, o) { op = "upsert"; payload = p; opts = o; return q; },
        single() { return q.then(r => ({ ...r, data: r.data?.[0] ?? null })); }, maybeSingle() { return q.single(); },
        then(res, rej) {
          let out;
          if (op === "insert") { const r = { id: (ids[t] = (ids[t] || 0) + 1), created_at: new Date().toISOString(), ...payload }; rows.push(r); out = { data: [r], error: null }; }
          else if (op === "update") { const m = rows.filter(r => filtros.every(f => f(r))); m.forEach(r => Object.assign(r, payload)); out = { data: m, error: null }; }
          else if (op === "upsert" && tablas.__fallaLog?.(t)) { out = { error: { code: "XX" } }; }
          else if (op === "upsert") { for (const p of payload) { const k = opts.onConflict.split(","); const ex = rows.find(r => k.every(c => r[c] === p[c])); ex ? Object.assign(ex, p) : rows.push({ id: (ids[t] = (ids[t] || 0) + 1), ...p }); } out = { error: null }; }
          else { let d = rows.filter(r => filtros.every(f => f(r))); if (rng) d = d.slice(rng[0], rng[1] + 1); d = d.slice(0, lim); out = head ? { count: d.length, error: null } : { data: d, count: count ? d.length : null, error: null }; }
          return Promise.resolve(out).then(res, rej);
        },
      };
      return q;
    },
  };
}

test("el correo escapa el mensaje y trae enlace de baja", () => {
  const c = correoMasivo("a@b.cl", "Hola", "<b>hola</b>\n\nchao");
  assert.ok(c.html.includes("&lt;b&gt;hola&lt;/b&gt;"));
  assert.ok(c.html.includes("/api/track?baja=a%40b.cl&t="));
  assert.ok(c.headers["List-Unsubscribe"].startsWith("<"));
});

const dias = n => new Date(Date.now() - n * 864e5).toISOString();
const C = { asunto: "Asunto ok", mensaje: "Mensaje suficientemente largo" };

test("segmentos: bajas, duplicados, carritos, pagos pendientes y clientes", async () => {
  const db = fakeDb({
    np_leads: [{ id: 1, email: "A@b.cl", baja: false, visitor_id: "v1" }, { id: 2, email: "a@b.cl", baja: false }, { id: 3, email: "x@y.cl", baja: true }, { id: 4, email: "malo", baja: false }, { id: 5, email: "c@d.cl", baja: false, visitor_id: "v5" }, { id: 6, email: "e@f.cl", baja: false, visitor_id: "v6" }],
    np_eventos: [{ visitor_id: "v1", tipo: "agregar_carrito", created_at: dias(0.5) }, { visitor_id: "v5", tipo: "agregar_carrito", created_at: dias(5) }, { visitor_id: "v6", tipo: "agregar_carrito", created_at: dias(3) }],
    flow_orders: [
      { id: "1", email: "e@f.cl", status: "paid", created_at: dias(2.9), items: [] },
      { id: "2", email: "viejo@x.cl", status: "paid", created_at: dias(60), items: [] },
      { id: "3", email: "semana@x.cl", status: "paid", created_at: dias(10), items: [] },
      { id: "4", email: "pend@x.cl", status: "pending", created_at: dias(1), items: [] },
      { id: "5", email: "X@y.cl", status: "paid", created_at: dias(3), items: [] },
      { id: "6", email: "test@x.cl", status: "paid", created_at: dias(1), items: [{ id: "prueba" }] },
    ],
    mercadopago_orders: [],
  });
  const { segmentos: s } = await calcularSegmentos(db);
  assert.deepEqual(s.contactos.sort(), ["a@b.cl", "c@d.cl", "e@f.cl"]);
  assert.deepEqual(s.carrito_abandonado.sort(), ["a@b.cl", "c@d.cl"]);
  assert.deepEqual(s.carrito_diario, ["a@b.cl"]);
  assert.deepEqual(s.pago_pendiente, ["pend@x.cl"]);
  assert.deepEqual(s.seguimiento.sort(), ["e@f.cl", "semana@x.cl"]);
  assert.deepEqual(s.feedback, ["semana@x.cl"]);
  assert.deepEqual(s.recuperar, ["viejo@x.cl"]);
  const a = asignar(s, ["contactos", "carrito_diario"]);
  assert.deepEqual(a.carrito_diario, ["a@b.cl"]);
  assert.ok(!a.contactos.includes("a@b.cl"));
});

test("envía en lotes, registra el log, exige confirmar y cuenta las veces", async () => {
  const leads = Array.from({ length: 150 }, (_, i) => ({ id: i + 1, email: `p${i}@x.cl`, baja: false }));
  const db = fakeDb({ np_leads: leads, np_eventos: [], flow_orders: [], mercadopago_orders: [], np_envios_masivos: [], np_envios_masivos_log: [] });
  const llamadas = [];
  globalThis.fetch = async (url, init) => { const b = JSON.parse(init.body); llamadas.push({ url, n: b.length, key: init.headers["Idempotency-Key"] }); return new Response(JSON.stringify({ data: b.map((_, i) => ({ id: "id" + i })) }), { status: 200 }); };
  const mal = await ejecutar(db, { tipos: [{ id: "contactos", ...C }], confirmar: 10 }, "ramonadmin");
  assert.equal(mal.status, 409);
  assert.equal(llamadas.length, 0);
  const ok = await ejecutar(db, { tipos: [{ id: "contactos", ...C }], confirmar: 150 }, "ramonadmin");
  assert.equal(ok.status, 200);
  const e = ok.body.envios[0];
  assert.deepEqual([e.enviados, e.fallidos, e.estado], [150, 0, "completado"]);
  assert.deepEqual(llamadas.map(l => l.n), [100, 50]);
  assert.ok(llamadas.every(l => l.url.endsWith("/emails/batch")));
  assert.equal(new Set(llamadas.map(l => l.key)).size, 2);
  const v = await vistaPrevia(db, ["contactos"]);
  assert.equal(v.total, 150);
  assert.equal(v.personas[0].veces, 1);
});

test("si se acaba la cuota de Resend marca el resto como fallido y se puede reintentar", async () => {
  const leads = Array.from({ length: 120 }, (_, i) => ({ id: i + 1, email: `q${i}@x.cl`, baja: false }));
  const db = fakeDb({ np_leads: leads, np_eventos: [], flow_orders: [], mercadopago_orders: [], np_envios_masivos: [], np_envios_masivos_log: [] });
  let n = 0;
  globalThis.fetch = async (_u, init) => { const b = JSON.parse(init.body); n++; return n === 1 ? new Response(JSON.stringify({ data: b.map(() => ({ id: "x" })) })) : new Response(JSON.stringify({ name: "daily_quota_exceeded", message: "You have reached your daily email sending quota." }), { status: 429 }); };
  const r = (await ejecutar(db, { tipos: [{ id: "contactos", ...C }], confirmar: 120 }, "a")).body.envios[0];
  assert.deepEqual([r.enviados, r.fallidos, r.estado], [100, 20, "parcial"]);
  assert.equal(n, 2);
  globalThis.fetch = async (_u, init) => { const b = JSON.parse(init.body); return new Response(JSON.stringify({ data: b.map(() => ({ id: "y" })) })); };
  const re = (await ejecutar(db, { reintentar: r.id }, "a")).body.envios[0];
  assert.deepEqual([re.enviados, re.fallidos, re.estado], [120, 0, "completado"]);
});

test("sin tablas de log no envía", async () => {
  const db = fakeDb({ np_leads: [] });
  db.from = (orig => t => (t.startsWith("np_envios") ? { select: () => ({ limit: async () => ({ error: { code: "42P01" } }) }) } : orig(t)))(db.from);
  globalThis.fetch = async () => assert.fail("no debe llamar a Resend");
  const r = await ejecutar(db, { tipos: [{ id: "contactos", ...C }], confirmar: 1 }, "a");
  assert.equal(r.status, 503);
});

const base = n => ({ np_leads: Array.from({ length: n }, (_, i) => ({ id: i + 1, email: `z${i}@x.cl`, baja: false })), np_eventos: [], flow_orders: [], mercadopago_orders: [], np_envios_masivos: [], np_envios_masivos_log: [] });
const okFetch = () => { let n = 0; globalThis.fetch = async (_u, init) => { n++; const b = JSON.parse(init.body); return new Response(JSON.stringify({ data: b.map(() => ({ id: "k" })) })); }; return () => n; };

test("si se acaba el tiempo, lo no enviado queda pendiente y se reintenta", async () => {
  const t = base(250), db = fakeDb(t), llamadas = okFetch();
  process.env.ENVIO_MASIVO_MAX_MS = "-1";
  const r = (await ejecutar(db, { tipos: [{ id: "contactos", ...C }], confirmar: 250 }, "a")).body.envios[0];
  delete process.env.ENVIO_MASIVO_MAX_MS;
  assert.equal(llamadas(), 0);
  assert.deepEqual([r.enviados, r.fallidos, r.estado], [0, 250, "fallido"]);
  assert.equal(t.np_envios_masivos_log.filter(x => x.estado === "pendiente").length, 250);
  const re = (await ejecutar(db, { reintentar: r.id }, "a")).body.envios[0];
  assert.deepEqual([re.enviados, re.fallidos, re.estado], [250, 0, "completado"]);
});

test("si no se puede guardar el log no se envía nada", async () => {
  const t = base(10), db = fakeDb(t), llamadas = okFetch();
  t.__fallaLog = x => x === "np_envios_masivos_log";
  const r = await ejecutar(db, { tipos: [{ id: "contactos", ...C }], confirmar: 10 }, "a");
  assert.equal(r.status, 503);
  assert.equal(llamadas(), 0);
  assert.equal(t.np_envios_masivos[0].estado, "cancelado");
});

test("no envía si hay otro envío en curso", async () => {
  const t = base(10), db = fakeDb(t), llamadas = okFetch();
  t.np_envios_masivos.push({ id: 99, created_at: new Date().toISOString(), estado: "enviando" });
  const r = await ejecutar(db, { tipos: [{ id: "contactos", ...C }], confirmar: 10 }, "a");
  assert.equal(r.status, 409);
  assert.equal(llamadas(), 0);
  assert.equal(t.np_envios_masivos.length, 1);
});

test("dos envíos simultáneos: el más nuevo se retira", async () => {
  const t = base(10), db = fakeDb(t), llamadas = okFetch();
  // Simula que otra petición creó su envío justo antes (id menor) sin que el primer chequeo lo viera.
  const orig = db.from; let primera = true;
  db.from = tabla => { const q = orig(tabla); const sel = q.select; q.select = (c, o) => { if (tabla === "np_envios_masivos" && c === "id,created_at,terminado_at" && primera) { primera = false; return { eq: () => ({ limit: async () => ({ data: [] }) }) }; } return sel(c, o); }; return q; };
  t.np_envios_masivos.push({ id: 0, created_at: new Date().toISOString(), estado: "enviando", asunto: "x", mensaje: "y" });
  const r = await ejecutar(db, { tipos: [{ id: "contactos", ...C }], confirmar: 10 }, "a");
  assert.equal(r.status, 409);
  assert.equal(llamadas(), 0);
  assert.equal(t.np_envios_masivos.find(x => x.id !== 0).estado, "cancelado");
  assert.ok(t.np_envios_masivos_log.every(x => x.estado === "cancelado"));
});
