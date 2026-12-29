import assert from "node:assert/strict";
import { createHmac } from "node:crypto";
import test, { before, beforeEach, after } from "node:test";

Object.assign(process.env, {
  SUPABASE_URL: "https://db.test", SUPABASE_SERVICE_ROLE_KEY: "x",
  MP_ENABLED: "true", MP_ACCESS_TOKEN: "t", MP_WEBHOOK_SECRET: "s", ADMIN_SESSION_SECRET: "secreto-de-prueba-secreto-de-prueba", RESEND_API_KEY: "r",
});
const { default: webhook } = await import("../api/mercadopago/webhook.js");
const { verifyOrder } = await import("../lib/mercadopago-handlers.js");

const ID = "11111111-1111-4111-8111-111111111111";
const realFetch = globalThis.fetch;
let order, payments, emails;
const json = (data, status = 200) => new Response(JSON.stringify(data), { status, headers: { "Content-Type": "application/json" } });
// Filtros de PostgREST que usa el código, incluido "or", para que la prueba falle si un pago aprobado no actualiza el pedido.
const one = (expr, row) => {
  const [key, op, ...rest] = expr.split("."), value = rest.join(".");
  if (op === "is") return row[key] === null;
  if (op === "eq") return String(row[key]) === value;
  if (op === "in") return value.slice(1, -1).split(",").includes(row[key]);
  throw new Error("Filtro no simulado: " + expr);
};
before(() => {
  globalThis.fetch = async (input, init = {}) => {
    const url = new URL(input.url ?? input);
    if (url.hostname === "api.mercadopago.com") {
      if (url.pathname.endsWith("/search")) return json({ results: payments });
      return json(payments.find((p) => String(p.id) === url.pathname.split("/").pop()));
    }
    if (url.hostname === "api.resend.com") { emails.push(JSON.parse(init.body)); return json({ id: "1" }); }
    const match = [...url.searchParams].filter(([k]) => !["select", "columns"].includes(k))
      .every(([k, v]) => (k === "or" ? v.slice(1, -1).split(",").some((e) => one(e, order)) : one(k + "." + v, order)));
    if (init.method === "PATCH") { if (match) Object.assign(order, JSON.parse(init.body)); return json(match ? [{ id: order.id }] : []); }
    const single = new Headers(init.headers).get("accept")?.includes("vnd.pgrst.object");
    return json(single ? order : match ? [order] : []);
  };
});
after(() => { globalThis.fetch = realFetch; });
beforeEach(() => { order = { id: ID, amount: 23000, status: "pending", payment_id: null }; payments = []; emails = []; });

const payment = (id, status) => ({ id, status, external_reference: ID, currency_id: "CLP", transaction_amount: 23000, live_mode: true });
async function notify(id) {
  const ts = "1", v1 = createHmac("sha256", "s").update(`id:${id};request-id:r;ts:${ts};`).digest("hex");
  const out = { setHeader() {}, end(b) { this.body = b; } };
  await webhook({ method: "POST", url: `/api/mercadopago/webhook?type=payment&data.id=${id}`, body: {}, headers: { host: "www.nutricionpura.cl", "x-signature": `ts=${ts},v1=${v1}`, "x-request-id": "r" } }, out);
  assert.equal(out.statusCode, 200);
}

test("un pago aprobado después de un intento rechazado deja el pedido pagado", async () => {
  payments = [payment(1, "rejected"), payment(2, "approved")];
  await notify(1);
  assert.deepEqual([order.status, order.payment_id], ["failed", "1"]);
  await notify(2);
  assert.deepEqual([order.status, order.payment_id], ["paid", "2"]);
  await notify(1); // aviso atrasado del rechazo
  assert.deepEqual([order.status, order.payment_id], ["paid", "2"]);
});

test("verificar desde el panel recupera un pedido fallido que sí se pagó", async () => {
  Object.assign(order, { status: "failed", payment_id: "1" });
  payments = [payment(1, "rejected")];
  assert.equal(await verifyOrder(ID), "failed");
  payments.push(payment(2, "approved"));
  assert.equal(await verifyOrder(ID), "paid");
  assert.equal(await verifyOrder("no-es-un-id"), null);
});

test("Mercado Pago: la confirmación con etiqueta sale una sola vez, al quedar pagado", async () => {
  Object.assign(order, { email: "ana@correo.cl", created_at: "2026-12-28T12:00:00Z", items: [{ id: "berberina", name: "Berberina", quantity: 1 }], customer: { firstName: "Ana", lastName: "Pérez", phone: "+56912345678", region: "Valparaíso", comuna: "Putaendo", address: "Calle 1" } });
  payments = [payment(2, "approved")];
  await notify(2);
  await notify(2);
  assert.equal(emails.length, 1);
  assert.match(emails[0].attachments[0].filename, /^etiqueta-11111111\.pdf$/);
});
