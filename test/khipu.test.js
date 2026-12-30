import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import test, { before, beforeEach, after } from "node:test";

// Se simulan Supabase (PostgREST), Khipu, Flow y Resend para recorrer el pedido completo sin salir a internet.
Object.assign(process.env, {
  SUPABASE_URL: "https://db.test", SUPABASE_SERVICE_ROLE_KEY: "x", SITE_URL: "https://nutricionpura.cl",
  KHIPU_API_KEY: "clave-khipu", FLOW_API_KEY: "f", FLOW_SECRET_KEY: "s", RESEND_API_KEY: "r",
  ADMIN_SESSION_SECRET: "secreto-de-prueba-secreto-de-prueba",
});
const { default: khipu } = await import("../api/khipu/[action].js");
const { default: flow } = await import("../api/flow/[action].js");
const { default: pedidos } = await import("../api/pedidos/[action].js");
const { mapKhipuStatus, khipuCheckoutUrl, providerOf } = await import("../lib/khipu.js");
const { crearAcceso, correoDesdeAcceso } = await import("../lib/pedidos-handlers.js");
const { refBoleta, refEnvio, refEtiqueta } = await import("../lib/envio-correo.js");

const realFetch = globalThis.fetch;
const PRECIOS = [{ id: "berberina", price_clp: 24990 }, { id: "magnesio", price_clp: 14850 }];
let orders, emails, khipuPayments, khipuCalls, khipuDown, khipuInvalid;
const json = (data, status = 200) => new Response(JSON.stringify(data), { status, headers: { "Content-Type": "application/json" } });
const like = (pattern, value) => new RegExp("^" + pattern.replace(/\\_/g, "_").replace(/[.+]/g, "\\$&") + "$", "i").test(value);

function database(url, init) {
  const table = url.pathname.split("/").pop();
  if (table === "claim_flow_meta_purchase") return json([]);
  if (table === "storefront_prices") return json(PRECIOS);
  if (table !== "flow_orders") return json([]);
  const matches = (row) => [...url.searchParams].every(([key, raw]) => {
    if (["select", "order", "limit", "offset", "columns"].includes(key)) return true;
    const [op, ...rest] = raw.split("."), value = rest.join(".");
    if (op === "eq") return String(row[key]) === value;
    if (op === "ilike") return like(value, row[key]);
    if (op === "in") return value.slice(1, -1).split(",").includes(row[key]);
    throw new Error("Filtro no simulado: " + raw);
  });
  const single = new Headers(init.headers).get("accept")?.includes("vnd.pgrst.object");
  if (init.method === "POST") { orders.push({ created_at: "2026-12-25T12:00:00Z", ...JSON.parse(init.body) }); return new Response(null, { status: 201 }); }
  const rows = orders.filter(matches);
  if (init.method === "PATCH") rows.forEach((row) => Object.assign(row, JSON.parse(init.body)));
  return json(single ? rows[0] : rows);
}

before(() => {
  globalThis.fetch = async (input, init = {}) => {
    const url = new URL(typeof input === "string" ? input : input.url ?? input);
    if (url.hostname === "db.test") return database(url, init);
    if (url.hostname === "api.resend.com") { emails.push(JSON.parse(init.body)); return json({ id: "1" }); }
    if (url.pathname === "/api/payment/create") return json({ url: "https://www.flow.cl/app/web/pay.php", token: "tokflow", flowOrder: 77 });
    if (url.hostname === "www.flow.cl") return json({ commerceOrder: orders[0].commerce_order, amount: orders[0].amount, currency: "CLP", status: 2 });
    if (url.hostname === "payment-api.khipu.com") {
      khipuCalls.push({ path: url.pathname, key: init.headers["x-api-key"], body: init.body && JSON.parse(init.body) });
      if (khipuDown) return json({ status: 401, message: "Unauthorized" }, 401);
      if (khipuInvalid) return json({ status: 400, message: "Error de validación", errors: [khipuInvalid] }, 400);
      if (init.method === "POST") {
        const body = JSON.parse(init.body);
        khipuPayments.abcdef123456 = { payment_id: "abcdef123456", transaction_id: body.transaction_id, amount: body.amount.toFixed(4), currency: "CLP", status: "pending", status_detail: "pending" };
        return json({ payment_id: "abcdef123456", payment_url: "https://khipu.com/payment/info/abcdef123456" });
      }
      return json(khipuPayments[url.pathname.split("/").pop()] ?? {});
    }
    throw new Error("Llamada inesperada: " + url.href);
  };
});
after(() => { globalThis.fetch = realFetch; });
beforeEach(() => { orders = []; emails = []; khipuPayments = {}; khipuCalls = []; khipuDown = false; khipuInvalid = null; });

async function call(handler, path, body, method = "POST") {
  const out = { headers: {}, setHeader(k, v) { this.headers[k.toLowerCase()] = v; }, end(b) { this.body = b; } };
  await handler({ method, url: path, body, headers: { origin: "https://www.nutricionpura.cl", host: "www.nutricionpura.cl" } }, out);
  let data; try { data = JSON.parse(out.body); } catch { data = out.body; }
  return { status: out.statusCode, data };
}
const buy = () => call(khipu, "/api/khipu/create", { email: "ana_p@correo.cl", items: [{ id: "berberina", quantity: 1 }], expectedTotal: 24491 });
const customer = { firstName: "Ana", lastName: "Pérez", rut: "12345678-5", phone: "912345678", region: "Metropolitana de Santiago", comuna: "Ñuñoa", address: "Irarrázaval 1234", unit: "", notes: "" };

test("los estados de Khipu solo cuentan como pagado cuando el cobro está conciliado", () => {
  assert.equal(mapKhipuStatus("done", "normal"), "paid");
  assert.equal(mapKhipuStatus("done", "marked-paid-by-receiver"), "paid");
  assert.equal(mapKhipuStatus("verifying", "pending"), "pending");
  assert.equal(mapKhipuStatus("pending", "pending"), "pending");
  assert.equal(mapKhipuStatus("done", "rejected-by-payer"), "failed");
  assert.equal(mapKhipuStatus("done", "marked-as-abuse"), "failed");
  assert.equal(mapKhipuStatus("done", "reversed"), "refunded");
  assert.equal(mapKhipuStatus("done", "algo-nuevo"), "pending");
});

test("solo se redirige a direcciones https de Khipu", () => {
  assert.equal(khipuCheckoutUrl("https://khipu.com/payment/info/a"), "https://khipu.com/payment/info/a");
  for (const url of ["http://khipu.com/a", "https://khipu.com.malo.cl/a", "https://malokhipu.com/a"]) assert.throws(() => khipuCheckoutUrl(url));
});

test("los pedidos antiguos siguen figurando como Flow", () => {
  assert.equal(providerOf({ flow_order: "khipu:abc" }), "Khipu");
  assert.equal(providerOf({ flow_order: "khipu" }), "Khipu");
  assert.equal(providerOf({ flow_order: "123456" }), "Flow");
  assert.equal(providerOf({ flow_order: null }), "Flow");
});

test("compra con Khipu: cobro, aviso, dirección, comprobante y consulta por correo", async () => {
  const created = await buy();
  assert.equal(created.status, 200);
  assert.equal(created.data.checkoutUrl, "https://khipu.com/payment/info/abcdef123456");
  const [{ body, key }] = khipuCalls;
  assert.equal(key, "clave-khipu");
  assert.equal(body.amount, orders[0].amount);
  assert.equal(body.notify_url, "https://www.nutricionpura.cl/api/khipu/webhook");
  const token = new URL(body.return_url).searchParams.get("token");
  assert.equal(orders[0].flow_token_hash, createHash("sha256").update(token).digest("hex"));
  assert.equal(orders[0].status, "pending");

  // Un aviso sin pago real no marca nada como pagado.
  assert.equal((await call(khipu, "/api/khipu/webhook", { payment_id: "abcdef123456" })).status, 200);
  assert.equal(orders[0].status, "pending");
  Object.assign(khipuPayments.abcdef123456, { status: "done", status_detail: "normal" });
  await call(khipu, "/api/khipu/webhook", { payment_id: "abcdef123456" });
  assert.equal(orders[0].status, "paid");
  assert.match(emails[0].subject, /dirección de envío/);

  const paid = await call(khipu, "/api/khipu/status", { token });
  assert.equal(paid.data.status, "paid");
  assert.equal(paid.data.shippingPending, true);
  const saved = await call(khipu, "/api/khipu/status", { token, customer });
  assert.equal(saved.data.receipt, paid.data.receipt);

  const receipt = await call(pedidos, "/api/pedidos/boleta", { ref: saved.data.receipt });
  assert.equal(receipt.status, 200);
  assert.equal(receipt.data.medio, "Khipu");
  assert.equal(receipt.data.cliente, "Ana Pérez");
  assert.equal(receipt.data.rut, "12.345.678-5");
  assert.equal(receipt.data.subtotal - receipt.data.descuento + receipt.data.despacho, receipt.data.total);

  emails = [];
  assert.deepEqual((await call(pedidos, "/api/pedidos/acceso", { email: "ANA_P@correo.cl " })).data, { ok: true });
  assert.deepEqual(emails[0].to, ["ana_p@correo.cl"]);
  const acceso = emails[0].html.match(/#acceso=([^"]+)"/)[1];
  const list = await call(pedidos, "/api/pedidos/lista", { acceso });
  assert.equal(list.data.pedidos.length, 1);
  assert.equal(list.data.pedidos[0].direccion, "Irarrázaval 1234, Ñuñoa, Metropolitana de Santiago");
});

test("un monto distinto en Khipu no confirma el pedido", async () => {
  await buy();
  Object.assign(khipuPayments.abcdef123456, { status: "done", status_detail: "normal", amount: "1.0000" });
  assert.equal((await call(khipu, "/api/khipu/webhook", { payment_id: "abcdef123456" })).status, 502);
  assert.equal(orders[0].status, "pending");
});

test("si Khipu rechaza la clave, el pedido queda como inicio fallido", async () => {
  khipuDown = true;
  assert.equal((await buy()).status, 502);
  assert.equal(orders[0].status, "initiation_failed");
});

test("Flow se puede volver a mostrar con FLOW_ENABLED=true", async (t) => {
  assert.deepEqual((await call(flow, "/api/flow/create", null, "GET")).data, { enabled: false });
  process.env.FLOW_ENABLED = "true";
  t.after(() => delete process.env.FLOW_ENABLED);
  assert.deepEqual((await call(flow, "/api/flow/create", null, "GET")).data, { enabled: true });
  const created = await call(flow, "/api/flow/create", { email: "ana@correo.cl", items: [{ id: "berberina", quantity: 1 }], expectedTotal: 24491 });
  assert.equal(created.data.checkoutUrl, "https://www.flow.cl/app/web/pay.php?token=tokflow");
  assert.equal(orders[0].flow_order, 77);
  assert.equal(providerOf(orders[0]), "Flow");
  assert.equal(khipuCalls.length, 0);
});

test("un pedido antiguo de Flow todavía se confirma con Flow", async () => {
  orders.push({ id: "3f0c8a52-1111-4222-8333-944455556666", commerce_order: "c1", email: "a@b.cl", items: [{ id: "berberina", quantity: 1 }], subtotal: 24990, discount: 0, amount: 26990, currency: "CLP", status: "pending", flow_order: "998877", flow_token_hash: createHash("sha256").update("tokflow").digest("hex") });
  assert.equal((await call(flow, "/api/flow/confirmation", { token: "tokflow" })).status, 200);
  assert.equal(orders[0].status, "paid");
  assert.equal(khipuCalls.length, 0);
});

test("la consulta no revela si un correo tiene compras ni acepta enlaces alterados", async () => {
  assert.deepEqual((await call(pedidos, "/api/pedidos/acceso", { email: "nadie@correo.cl" })).data, { ok: true });
  assert.equal(emails.length, 0);
  assert.equal((await call(pedidos, "/api/pedidos/acceso", { email: "a*@correo.cl" })).status, 400);
  const acceso = crearAcceso("ana@correo.cl");
  assert.equal(correoDesdeAcceso(acceso), "ana@correo.cl");
  assert.equal(correoDesdeAcceso(acceso, Date.now() + 26 * 36e5), null);
  const otro = Buffer.from(JSON.stringify({ e: "otra@correo.cl", x: Date.now() * 2 })).toString("base64url");
  assert.equal(correoDesdeAcceso(otro + "." + acceso.split(".")[1]), null);
  assert.equal((await call(pedidos, "/api/pedidos/lista", { acceso: "x.y" })).status, 401);
});

test("el enlace del comprobante no sirve para cambiar la dirección, ni al revés", async () => {
  const id = "3f0c8a52-1111-4222-8333-944455556666";
  assert.equal((await call(khipu, "/api/khipu/status", { envio: refBoleta(id), customer })).status, 404);
  assert.equal((await call(pedidos, "/api/pedidos/boleta", { ref: refEnvio(id) })).status, 404);
});

test("si Khipu rechaza los datos, se registra el campo sin datos del cliente y se explica al comprador", async () => {
  const logs = [], realError = console.error;
  console.error = (...args) => logs.push(args.join(" "));
  try {
    khipuInvalid = { field: "amount", message: "excede el máximo para ana_p@correo.cl" };
    const amount = await buy();
    assert.equal(amount.status, 400);
    assert.match(amount.data.error, /otro medio de pago/);
    assert.equal(orders[0].status, "initiation_failed");
    khipuInvalid = { field: "payer_email", message: "no válido" };
    assert.match((await buy()).data.error, /correo electrónico/);
  } finally { console.error = realError; }
  assert.match(logs.join("\n"), /"field":"amount","message":"excede el máximo/);
  assert.doesNotMatch(logs.join("\n"), /ana_p@/);
});

test("la tienda informa el máximo por cobro de Khipu, 5.000 si no se configura", async () => {
  assert.deepEqual((await call(khipu, "/api/khipu/create", undefined, "GET")).data, { max: 5000 });
  process.env.KHIPU_MAX_CLP = "100000";
  try { assert.deepEqual((await call(khipu, "/api/khipu/create", undefined, "GET")).data, { max: 100000 }); }
  finally { delete process.env.KHIPU_MAX_CLP; }
});

test("al completar la dirección sale la confirmación con botón y PDF, y el enlace abre la etiqueta", async () => {
  await buy();
  Object.assign(khipuPayments.abcdef123456, { status: "done", status_detail: "normal" });
  await call(khipu, "/api/khipu/webhook", { payment_id: "abcdef123456" });
  const ruta = "/api/pedidos/etiqueta?ref=" + refEtiqueta(orders[0].id);
  assert.equal((await call(pedidos, ruta, undefined, "GET")).status, 409); // aún sin dirección
  await call(khipu, "/api/khipu/status", { envio: refEnvio(orders[0].id), customer });
  const mail = emails.at(-1);
  assert.match(mail.subject, /confirmado/);
  assert.deepEqual([mail.to, mail.bcc], [["ana_p@correo.cl"], ["nowymusic2@gmail.com"]]);
  assert.ok(mail.html.includes(ruta));
  const pdf = await call(pedidos, ruta, undefined, "GET");
  assert.equal(pdf.status, 200);
  assert.ok(Buffer.from(mail.attachments[0].content, "base64").equals(pdf.data));
  assert.equal((await call(pedidos, "/api/pedidos/etiqueta?ref=" + refEnvio(orders[0].id), undefined, "GET")).status, 404);
  const enviados = emails.length;
  await call(khipu, "/api/khipu/webhook", { payment_id: "abcdef123456" }); // aviso repetido
  assert.equal(emails.length, enviados);
});
