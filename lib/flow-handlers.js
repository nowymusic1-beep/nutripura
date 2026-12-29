import {readPrices,confirmTotal,PriceChanged} from "./storefront-prices.js";
import { createHash, randomBytes, randomUUID } from "node:crypto";
import { createClient } from "@supabase/supabase-js";
import {
  CustomerError,
  calculateOrder,
  firstNameFromFlowOptional,
  flowOptionalData,
  mapFlowStatus,
  signFlowParams,
  validateCustomer,
} from "./flow-utils.js";
import { createMetaEvent } from "./meta-utils.js";
import { enviarConfirmacion, enviarCorreoEnvio, idDesdeRef, refBoleta } from "./envio-correo.js";
import { buscarCupon, CuponInvalido } from "./cupones.js";
import {
  KHIPU_MARK, isKhipuOrder, khipuCheckoutUrl, khipuPaymentMatches, khipuMax, khipuRef, khipuRequest,
  mapKhipuStatus, paymentIdFrom, pingKhipu, validPaymentId,
} from "./khipu.js";

// Los cobros nuevos se crean en Khipu. Flow está oculto, no eliminado: con FLOW_ENABLED=true en Vercel vuelve a ofrecerse
// en el checkout. Sus confirmaciones y consultas siguen activas siempre, para los pedidos que ya se hicieron con él.
// Ambos comparten la tabla flow_orders, así que el historial se conserva tal cual.
const flowEnabled = () => process.env.FLOW_ENABLED === "true";
// Flow responds with code 1620 when it rejects the payer's email ("The userEmail: ... is not valid").
const FLOW_INVALID_EMAIL = 1620;

const flowApiBase = "https://www.flow.cl/api";
// PostgREST / Postgres codes for a column that does not exist.
const MISSING_COLUMN_CODES = new Set(["PGRST204", "42703"]);
const metaPixelId = "1089358126319120";
const metaGraphApiVersion = "v27.0";
const siteUrl = new URL(process.env.SITE_URL || "http://localhost:3000").origin;
// Validate configuration within request handlers, so missing credentials return a useful 503 instead of failing module initialization.
const allowedOrigins = new Set([
  ...[
    "https://nutricionpura.cl",
    "https://www.nutricionpura.cl",
    "http://localhost:3000",
    "http://127.0.0.1:3000",
    "http://localhost:5173",
    "http://127.0.0.1:5173",
    siteUrl,
    ...(process.env.ALLOWED_ORIGINS || "").split(",").map((origin) => origin.trim()),
  ].filter(Boolean),
]);

let supabase;
const memoryOrders = new Map();
let warnedMockSupabase = false;

function requiredEnv(name) {
  const value = process.env[name];
  if (!value) throw new Error(`Missing required environment variable: ${name}`);
  return value;
}

function createMemorySupabase() {
  if (!warnedMockSupabase) {
    warnedMockSupabase = true;
    console.warn("[AI Studio] Supabase not configured — using in-memory order store");
  }
  return {
    from(table) {
      if (table !== "flow_orders") {
        throw new Error(`Unsupported mock table: ${table}`);
      }
      return {
        async insert(row) {
          const now = new Date().toISOString();
          const stored = {
            meta_purchase_claimed_at: null,
            meta_purchase_sent_at: null,
            created_at: now,
            updated_at: now,
            ...row,
          };
          memoryOrders.set(stored.id, stored);
          return { error: null };
        },
        select() {
          return {
            eq(field, value) {
              return {
                async maybeSingle() {
                  for (const row of memoryOrders.values()) {
                    if (row[field] === value) {
                      return { data: { ...row }, error: null };
                    }
                  }
                  return { data: null, error: null };
                },
              };
            },
          };
        },
        update(patch) {
          return {
            eq(field, value) {
              let updated = null;
              for (const [id, row] of memoryOrders.entries()) {
                if (row[field] === value) {
                  updated = { ...row, ...patch };
                  memoryOrders.set(id, updated);
                  break;
                }
              }
              const result = Promise.resolve({ error: null });
              result.select = () => ({
                async single() {
                  return updated
                    ? { data: { ...updated }, error: null }
                    : { data: null, error: { code: "PGRST116" } };
                },
              });
              return result;
            },
          };
        },
      };
    },
    async rpc(fnName, params) {
      if (fnName !== "claim_flow_meta_purchase") {
        return { data: null, error: { code: "MOCK_UNSUPPORTED" } };
      }
      const row = memoryOrders.get(params?.p_order_id);
      if (!row || !row.marketing_consent || row.meta_purchase_sent_at) {
        return { data: [], error: null };
      }
      const now = Date.now();
      const claimedAt = row.meta_purchase_claimed_at
        ? Date.parse(row.meta_purchase_claimed_at)
        : 0;
      if (claimedAt && now - claimedAt < 60_000) {
        return { data: [], error: null };
      }
      const updated = { ...row, meta_purchase_claimed_at: new Date(now).toISOString() };
      memoryOrders.set(updated.id, updated);
      return { data: [{ ...updated }], error: null };
    },
  };
}

export function getSupabase() {
  if (!process.env.SUPABASE_URL || !process.env.SUPABASE_SERVICE_ROLE_KEY) {
    return createMemorySupabase();
  }
  supabase ??= createClient(
    requiredEnv("SUPABASE_URL"),
    requiredEnv("SUPABASE_SERVICE_ROLE_KEY"),
    { auth: { autoRefreshToken: false, persistSession: false } },
  );
  return supabase;
}

function checkDatabaseError(error, operation) {
  if (!error) return;
  console.error(`Supabase ${operation} failed`, { code: error.code });
  throw new Error(`Could not ${operation} payment order.`);
}

function fromDatabase(row) {
  return {
    id: row.id,
    commerceOrder: row.commerce_order,
    email: row.email,
    items: row.items,
    subtotal: row.subtotal,
    discount: row.discount,
    amount: row.amount,
    currency: row.currency,
    status: row.status,
    marketingConsent: row.marketing_consent,
    metaEventId: row.meta_event_id,
    metaEventSourceUrl: row.meta_event_source_url,
    metaFbp: row.meta_fbp,
    metaFbc: row.meta_fbc,
    metaUserAgent: row.meta_user_agent,
    customer: row.customer ?? null,
    createdAt: row.created_at,
    khipu: isKhipuOrder(row.flow_order),
    paymentId: paymentIdFrom(row.flow_order),
  };
}

// Todo pedido pide dirección; el producto de prueba también, para poder probar el flujo completo.
function needsShipping(order) {
  return Array.isArray(order.items) && order.items.length > 0;
}

function paymentSummary(order, firstName = null) {
  return {
    status: order.status,
    orderId: order.id,
    firstName: order.customer?.firstName || firstName,
    shippingPending: needsShipping(order) && !order.customer?.address,
    // Solo quien tiene el token del pago o el enlace firmado lo recibe; sirve para no rellenar datos de otra persona.
    email: order.email,
    eventId: order.metaEventId,
    amount: order.amount,
    currency: order.currency,
    items: order.items.map(({ id, quantity }) => ({ id, quantity })),
    ...(order.status === "paid" ? { receipt: refBoleta(order.id) } : {}),
  };
}

export function isAllowedOrigin(origin, req) {
  if (allowedOrigins.has(origin)) return true;
  const host = req.get("x-forwarded-host") || req.get("host");
  if (!host) return false;
  try {
    return new URL(origin).host === host;
  } catch {
    return false;
  }
}

export function setCors(req, res) {
  const origin = req.get("origin");
  if (origin && !isAllowedOrigin(origin, req)) {
    res.status(403).json({ error: "Origen no autorizado." });
    return false;
  }
  if (origin) {
    res.set("Access-Control-Allow-Origin", origin);
    res.set("Vary", "Origin");
  }
  if (req.method === "OPTIONS") {
    res.set("Access-Control-Allow-Methods", "POST, OPTIONS");
    res.set("Access-Control-Allow-Headers", "Content-Type");
    res.status(204).send("");
    return false;
  }
  return true;
}

// Flow pide POST para crear pagos y GET para consultarlos (/payment/getStatus).
async function postToFlow(path, params, method = "POST") {
  const body = new URLSearchParams(params);
  body.set("s", signFlowParams(params, requiredEnv("FLOW_SECRET_KEY")));
  const response =
    method === "GET"
      ? await fetch(`${flowApiBase}${path}?${body}`, { signal: AbortSignal.timeout(15000) })
      : await fetch(`${flowApiBase}${path}`, {
          method: "POST",
          headers: { "Content-Type": "application/x-www-form-urlencoded" },
          body,
          signal: AbortSignal.timeout(15000),
        });
  const result = await response.json();
  if (!response.ok || result?.code) {
    console.error("Flow API request failed", {
      path,
      httpStatus: response.status,
      flowCode: result?.code,
    });
    const error = new Error("No fue posible comunicarse con Flow.");
    error.flowCode = Number(result?.code) || null;
    throw error;
  }
  return result;
}

async function sendMetaEvent(eventName, order) {
  if (!order.marketingConsent) return false;
  const endpoint = new URL(
    `https://graph.facebook.com/${metaGraphApiVersion}/${metaPixelId}/events`,
  );
  endpoint.searchParams.set("access_token", requiredEnv("META_CAPI_ACCESS_TOKEN"));
  const response = await fetch(endpoint, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ data: [createMetaEvent(eventName, order)] }),
    signal: AbortSignal.timeout(5000),
  });
  const result = await response.json();
  if (!response.ok || result?.error || result?.events_received !== 1) {
    console.error("Meta Conversions API rejected an event", {
      eventName,
      httpStatus: response.status,
      code: result?.error?.code,
    });
    return false;
  }
  return true;
}

async function sendMetaEventSafely(eventName, order) {
  try {
    return await sendMetaEvent(eventName, order);
  } catch {
    console.error("Meta Conversions API request failed", { eventName });
    return false;
  }
}

async function sendMetaPurchaseOnce(orderId) {
  const { data, error } = await getSupabase().rpc("claim_flow_meta_purchase", {
    p_order_id: orderId,
  });
  checkDatabaseError(error, "claim Meta purchase event for");
  const claimed = Array.isArray(data) ? data[0] : data;
  if (!claimed) return;

  const sent = await sendMetaEventSafely("Purchase", fromDatabase(claimed));
  const { error: updateError } = await getSupabase()
    .from("flow_orders")
    .update({
      meta_purchase_claimed_at: null,
      ...(sent ? { meta_purchase_sent_at: new Date().toISOString() } : {}),
    })
    .eq("id", orderId);
  checkDatabaseError(updateError, "release Meta purchase event claim for");
}

function getMetaCookie(value) {
  return typeof value === "string" && value.startsWith("fb.") && value.length <= 200
    ? value
    : null;
}

function tokenHash(token) {
  return createHash("sha256").update(token).digest("hex");
}

function getRequestToken(req) {
  if (typeof req.body?.token === "string") return req.body.token;
  if (typeof req.body === "string") {
    return new URLSearchParams(req.body).get("token");
  }
  return new URL(req.originalUrl, siteUrl).searchParams.get("token");
}

async function verifyFlowPayment(token, order) {
  const result = await postToFlow(
    "/payment/getStatus",
    { apiKey: requiredEnv("FLOW_API_KEY"), token },
    "GET",
  );
  if (
    String(result.commerceOrder) !== order.commerceOrder ||
    Number(result.amount) !== order.amount ||
    result.currency !== "CLP"
  ) {
    console.error("Flow payment details did not match the stored order", {
      orderId: order.commerceOrder,
    });
    throw new Error("Los datos del pago no coinciden con el pedido.");
  }
  return { status: mapFlowStatus(Number(result.status)), firstName: firstNameFromFlowOptional(result.optional) };
}

async function verifyKhipuPayment(order) {
  if (!validPaymentId(order.paymentId)) throw new Error("El pedido no tiene un cobro de Khipu asociado.");
  const payment = await khipuRequest(`/payments/${order.paymentId}`);
  if (!khipuPaymentMatches(payment, order)) {
    console.error("Khipu payment details did not match the stored order", { orderId: order.id });
    throw new Error("Los datos del pago no coinciden con el pedido.");
  }
  return { status: mapKhipuStatus(payment.status, payment.status_detail), firstName: null };
}

async function lookupOrder(token) {
  const { data, error } = await getSupabase()
    .from("flow_orders")
    .select("*")
    .eq("flow_token_hash", tokenHash(token))
    .maybeSingle();
  checkDatabaseError(error, "look up");
  return data ? { order: fromDatabase(data) } : null;
}

async function updatePaymentStatus(token, found) {
  const { status, firstName } = found.order.khipu ? await verifyKhipuPayment(found.order) : await verifyFlowPayment(token, found.order);
  const { data, error } = await getSupabase()
    .from("flow_orders")
    .update({ status, updated_at: new Date().toISOString() })
    .eq("id", found.order.id)
    .select("*")
    .single();
  checkDatabaseError(error, "update");
  if (status === "paid") await sendMetaPurchaseOnce(found.order.id);
  const order = fromDatabase(data);
  const summary = paymentSummary(order, firstName);
  // Se intenta en cada confirmación o consulta mientras falte la dirección: si un envío falla, el siguiente
  // aviso de la pasarela lo reintenta. La Idempotency-Key por pedido evita correos repetidos.
  if (status === "paid" && summary.shippingPending) await sendShippingEmailSafely(order);
  // La dirección ya estaba guardada antes de confirmarse el pago.
  else if (status === "paid" && found.order.status !== "paid") await enviarConfirmacion(order);
  return summary;
}

async function sendShippingEmailSafely(order) {
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      if (await enviarCorreoEnvio(order)) return true;
    } catch {
      console.error("Shipping email request failed", { attempt });
    }
  }
  return false;
}

async function lookupOrderById(id) {
  const { data, error } = await getSupabase().from("flow_orders").select("*").eq("id", id).maybeSingle();
  checkDatabaseError(error, "look up");
  return data ? { order: fromDatabase(data) } : null;
}

// Los avisos de Khipu no siguen redirecciones: el dominio sin www redirige, así que siempre se usa www.
const canonicalOrigin = (origin) => origin.replace(/^https:\/\/nutricionpura\.cl$/, "https://www.nutricionpura.cl");

// Cada pasarela crea el cobro y devuelve la dirección de pago, su referencia (flow_order) y el token con que vuelve el cliente.
async function startKhipu({ order, publicOrigin }) {
  // Identifica al comprador cuando vuelve de Khipu; en la base solo se guarda su hash.
  const token = randomBytes(32).toString("hex");
  const payment = await khipuRequest("/payments", {
    amount: order.amount,
    currency: "CLP",
    subject: "Tu compra en Nutrición Pura",
    transaction_id: order.commerceOrder,
    payer_email: order.email,
    return_url: `${publicOrigin}/?khipu=return&token=${token}`,
    cancel_url: `${publicOrigin}/?khipu=cancel`,
    notify_url: `${publicOrigin}/api/khipu/webhook`,
    notify_api_version: "3.0",
  });
  if (!validPaymentId(payment.payment_id)) throw new Error("Khipu devolvió una respuesta de pago incompleta.");
  return { checkoutUrl: khipuCheckoutUrl(payment.payment_url), reference: khipuRef(payment.payment_id), token };
}

async function startFlow({ order, publicOrigin, customer }) {
  const payment = await postToFlow("/payment/create", {
    apiKey: requiredEnv("FLOW_API_KEY"),
    commerceOrder: order.commerceOrder,
    subject: (customer ? `Hola ${customer.firstName}, tu compra en Nutrición Pura` : "Tu compra en Nutrición Pura").slice(0, 100),
    currency: "CLP",
    amount: String(order.amount),
    email: order.email,
    urlReturn: process.env.FLOW_RETURN_URL || `${publicOrigin}/api/flow/return`,
    urlConfirmation: process.env.FLOW_CONFIRMATION_URL || `${publicOrigin}/api/flow/confirmation`,
    ...(customer ? { optional: flowOptionalData(customer) } : {}),
  });
  if (typeof payment?.url !== "string" || typeof payment.token !== "string") {
    throw new Error("Flow devolvió una respuesta de pago incompleta.");
  }
  const checkoutUrl = new URL(payment.url);
  checkoutUrl.searchParams.set("token", payment.token);
  return { checkoutUrl: checkoutUrl.toString(), reference: payment.flowOrder ?? null, token: payment.token };
}

export const createKhipuPayment = (req, res) => req.method === "GET" ? res.status(200).json({ max: khipuMax() }) : createPayment(req, res, { name: "Khipu", mark: KHIPU_MARK, env: ["KHIPU_API_KEY"], start: startKhipu });

export function createFlowPayment(req, res) {
  if (req.method === "GET") return res.status(200).json({ enabled: flowEnabled() });
  if (flowEnabled()) return createPayment(req, res, { name: "Flow", mark: null, env: ["FLOW_API_KEY", "FLOW_SECRET_KEY"], start: startFlow });
  // Páginas abiertas antes del cambio a Khipu: se les pide recargar en vez de cobrar por Flow.
  if (setCors(req, res)) res.status(410).json({ error: "Actualizamos el medio de pago. Recarga la página para continuar con tu compra." });
}

async function createPayment(req, res, gateway) {
  if (!setCors(req, res)) return;
  if (req.method !== "POST") {
    res.set("Allow", "POST, OPTIONS").status(405).json({ error: "Método no permitido." });
    return;
  }
  try {
    const missing = ["SUPABASE_URL", "SUPABASE_SERVICE_ROLE_KEY", ...gateway.env, "SITE_URL"].filter(name => !process.env[name]);
    if (missing.length) {
      console.error("Payment configuration incomplete", { gateway: gateway.name, missing });
      res.status(503).json({ error: "El sistema de pagos está temporalmente no disponible. Estamos revisando la configuración." });
      return;
    }
    const email = typeof req.body?.email === "string" ? req.body.email.trim() : "";
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 254) {
      res.status(400).json({ error: "Ingresa un correo electrónico válido." });
      return;
    }
    // Los datos de despacho se piden después del pago; si vienen en el checkout, se validan y guardan.
    let customer = null;
    try {
      if (req.body?.customer != null) customer = validateCustomer(req.body.customer);
    } catch (error) {
      if (!(error instanceof CustomerError)) throw error;
      res.status(400).json({ error: error.message, field: error.field });
      return;
    }
    const {prices,editable,promotions}=await readPrices(getSupabase());
    let coupon = null;
    try { coupon = await buscarCupon(getSupabase(), req.body?.coupon); }
    catch (e) { if (e instanceof CuponInvalido) return res.status(400).json({ error: e.message, code: "COUPON_INVALID" }); throw e; }
    let cart;
    try {
      cart = calculateOrder(req.body?.items, {
        testProductEnabled: process.env.TEST_PRODUCT_ENABLED === "1", prices,promotions, webDiscount: req.body?.webDiscount !== false, couponPercent: coupon?.porcentaje,
      });
      confirmTotal(cart,req.body?.expectedTotal,editable);
    } catch (e) {
      if(e instanceof PriceChanged)return res.status(409).json({error:e.message,code:"PRICE_CHANGED",prices});
      res.status(400).json({ error: "El carrito no es válido." });
      return;
    }
    const orderId = randomUUID();
    const commerceOrder = orderId;
    const marketingConsent = req.body?.marketingConsent === true;
    const eventId =
      typeof req.body?.eventId === "string" &&
      /^[a-zA-Z0-9._:-]{1,100}$/.test(req.body.eventId)
        ? req.body.eventId
        : randomUUID();
    const origin = req.get("origin");
    const requestOrigin = origin && isAllowedOrigin(origin, req) ? origin : siteUrl;
    const publicOrigin = canonicalOrigin(requestOrigin);
    const order = {
      id: orderId,
      commerceOrder,
      email,
      items: cart.items,
      subtotal: cart.subtotal,
      discount: cart.discount,
      amount: cart.amount,
      currency: "CLP",
      status: "creating",
      marketingConsent,
      metaEventId: eventId,
      metaEventSourceUrl:
        marketingConsent && origin && isAllowedOrigin(origin, req) ? `${origin}/` : `${siteUrl}/`,
      metaFbp: marketingConsent ? getMetaCookie(req.body?.fbp) : null,
      metaFbc: marketingConsent ? getMetaCookie(req.body?.fbc) : null,
      metaUserAgent: marketingConsent ? req.get("user-agent")?.slice(0, 1000) ?? null : null,
    };
    const orderRow = {
      id: orderId,
      commerce_order: commerceOrder,
      email,
      items: cart.items,
      subtotal: cart.subtotal,
      discount: cart.discount,
      shipping: cart.shipping,
      amount: cart.amount,
      currency: "CLP",
      status: "creating",
      flow_order: gateway.mark,
      marketing_consent: marketingConsent,
      meta_event_id: eventId,
      meta_event_source_url: order.metaEventSourceUrl,
      meta_fbp: order.metaFbp,
      meta_fbc: order.metaFbc,
      meta_user_agent: order.metaUserAgent,
    };
    // Cupón usado (para medir ventas por cupón en el admin). Si la columna aún no existe, se guarda sin él.
    let { error: insertError } = await getSupabase()
      .from("flow_orders")
      .insert({ ...orderRow, customer, coupon: coupon?.codigo ?? null });
    if (insertError && MISSING_COLUMN_CODES.has(insertError.code)) {
      console.warn("flow_orders.coupon column missing; run the 20261213 migration");
      ({ error: insertError } = await getSupabase().from("flow_orders").insert({ ...orderRow, customer }));
    }
    if (insertError && MISSING_COLUMN_CODES.has(insertError.code)) {
      // La columna "customer" aún no existe: se guarda el pedido sin ella.
      console.warn("flow_orders.customer column missing; run the 20261122 migration");
      ({ error: insertError } = await getSupabase().from("flow_orders").insert(orderRow));
    }
    checkDatabaseError(insertError, "create");

    let payment;
    try {
      payment = await gateway.start({ order, publicOrigin, customer });
    } catch (error) {
      const { error: updateError } = await getSupabase()
        .from("flow_orders")
        .update({ status: "initiation_failed", updated_at: new Date().toISOString() })
        .eq("id", orderId);
      checkDatabaseError(updateError, "mark failed");
      throw error;
    }

    const { error: updateError } = await getSupabase()
      .from("flow_orders")
      .update({
        flow_order: payment.reference,
        flow_token_hash: tokenHash(payment.token),
        status: "pending",
        updated_at: new Date().toISOString(),
      })
      .eq("id", orderId);
    checkDatabaseError(updateError, "save payment details for");

    await sendMetaEventSafely("InitiateCheckout", order);
    res.status(200).json({ checkoutUrl: payment.checkoutUrl });
  } catch (error) {
    console.error("Could not create payment", { gateway: gateway.name, message: error.message, httpStatus: error.httpStatus ?? null, flowCode: error.flowCode ?? null });
    if (error.flowCode === FLOW_INVALID_EMAIL) {
      res.status(400).json({
        error:
          "Flow no aceptó este correo electrónico. Revisa que esté bien escrito y que sea un correo real que uses, o prueba con otro.",
      });
      return;
    }
    // 400 de Khipu: rechazó los datos del cobro, así que reintentar igual no sirve.
    if (gateway.mark === KHIPU_MARK && error.httpStatus === 400) {
      res.status(400).json({ error: error.khipuFields?.includes("payer_email")
        ? "Khipu no aceptó este correo electrónico. Revisa que esté bien escrito o prueba con otro."
        : "Khipu no aceptó este cobro. No se te cobró nada. Elige otro medio de pago, si está disponible, o escríbenos." });
      return;
    }
    res.status(502).json({ error: "No pudimos iniciar el pago. Inténtalo nuevamente." });
  }
}

// Aviso de Khipu. El contenido no se da por cierto: solo se toma el id y el estado se consulta a Khipu con la clave.
export async function khipuWebhook(req, res) {
  if (req.method !== "POST") {
    res.set("Allow", "POST").status(405).send("Method not allowed");
    return;
  }
  let body = req.body;
  if (typeof body === "string") { try { body = JSON.parse(body); } catch { body = null; } }
  const paymentId = body?.payment_id;
  if (!validPaymentId(paymentId)) {
    res.status(400).send("Missing payment id");
    return;
  }
  try {
    const { data, error } = await getSupabase().from("flow_orders").select("*").eq("flow_order", khipuRef(paymentId)).maybeSingle();
    checkDatabaseError(error, "look up");
    if (!data) {
      res.status(404).send("Order not found");
      return;
    }
    await updatePaymentStatus(null, { order: fromDatabase(data) });
    res.status(200).send("OK");
  } catch (error) {
    console.error("Khipu notification could not be processed", { message: error.message });
    res.status(502).send("Unable to confirm payment");
  }
}

let lastPing = null;
// Estado público de la pasarela (sin datos sensibles); se recuerda un minuto para no repetir consultas a Khipu.
export async function khipuHealth(req, res) {
  if (!lastPing || Date.now() - lastPing.at > 60_000) lastPing = { at: Date.now(), ...(await pingKhipu()) };
  res.set("Cache-Control", "no-store");
  res.status(200).json({ provider: "khipu", status: lastPing.status });
}

// Datos de despacho que el cliente completa después de pagar. Se pueden corregir mientras el pedido siga pagado o pendiente.
async function saveShipping(order, input, res) {
  if (!["paid", "pending"].includes(order.status)) {
    res.status(409).json({ error: "Este pedido no tiene un pago confirmado." });
    return;
  }
  let customer;
  try {
    customer = validateCustomer(input);
  } catch (error) {
    if (!(error instanceof CustomerError)) throw error;
    res.status(400).json({ error: error.message, field: error.field });
    return;
  }
  const { error } = await getSupabase()
    .from("flow_orders")
    .update({ customer, updated_at: new Date().toISOString() })
    .eq("id", order.id);
  if (error) {
    console.error("Supabase save shipping details failed", { code: error.code });
    res.status(502).json({ error: "No pudimos guardar tus datos de envío. Inténtalo nuevamente o escríbenos por WhatsApp." });
    return;
  }
  if (order.status === "paid") await enviarConfirmacion({ ...order, customer });
  res.status(200).json({ saved: true, firstName: customer.firstName, ...(order.status === "paid" ? { receipt: refBoleta(order.id) } : {}) });
}

// Atiende pedidos de Khipu y también los antiguos de Flow: el pedido guardado dice con quién verificar.
export async function getPaymentStatus(req, res) {
  if (!setCors(req, res)) return;
  if (req.method !== "POST") {
    res.set("Allow", "POST, OPTIONS").status(405).json({ error: "Método no permitido." });
    return;
  }
  // Enlace del correo de envío: ?envio=<id>.<firma>. No trae el token del pago, así que se responde con lo guardado.
  if (typeof req.body?.envio === "string") {
    const id = idDesdeRef(req.body.envio);
    if (!id) {
      res.status(404).json({ error: "El enlace no es válido. Escríbenos por WhatsApp y te ayudamos." });
      return;
    }
    try {
      const found = await lookupOrderById(id);
      if (!found) {
        res.status(404).json({ error: "No encontramos el pedido." });
        return;
      }
      if (req.body.customer != null) await saveShipping(found.order, req.body.customer, res);
      else res.status(200).json(paymentSummary(found.order));
    } catch (error) {
      console.error("Could not read order from shipping link", { message: error.message });
      res.status(502).json({ error: "No pudimos abrir tu pedido. Inténtalo nuevamente." });
    }
    return;
  }
  const token = typeof req.body?.token === "string" ? req.body.token : "";
  if (!token || token.length > 512) {
    res.status(400).json({ error: "Falta el identificador de pago." });
    return;
  }
  try {
    const found = await lookupOrder(token);
    if (!found) {
      res.status(404).json({ error: "No encontramos el pedido asociado al pago." });
      return;
    }
    if (req.body?.customer != null) {
      await saveShipping(found.order, req.body.customer, res);
      return;
    }
    const payment = await updatePaymentStatus(token, found);
    res.status(200).json(payment);
  } catch (error) {
    console.error("Could not verify payment", { message: error.message });
    res.status(502).json({ error: "No pudimos verificar el pago. Inténtalo nuevamente." });
  }
}

// Flow sends the shopper back by POSTing the token to urlReturn. The storefront is static and
// cannot accept a POST, so this route turns it into a GET redirect the storefront can read.
export async function flowReturn(req, res) {
  if (req.method !== "POST" && req.method !== "GET") {
    res.set("Allow", "GET, POST").status(405).send("Method not allowed");
    return;
  }
  const token = getRequestToken(req);
  const destination = new URL("/", siteUrl);
  destination.searchParams.set("flow", "return");
  if (token && token.length <= 512) destination.searchParams.set("token", token);
  res.set("Location", `${destination.pathname}${destination.search}`);
  res.set("Cache-Control", "no-store");
  res.status(303).send("");
}

export async function flowConfirmation(req, res) {
  if (req.method !== "POST") {
    res.set("Allow", "POST").status(405).send("Method not allowed");
    return;
  }
  const token = getRequestToken(req);
  if (!token || token.length > 512) {
    res.status(400).send("Missing payment token");
    return;
  }
  try {
    const found = await lookupOrder(token);
    if (!found) {
      res.status(404).send("Order not found");
      return;
    }
    await updatePaymentStatus(token, found);
    res.status(200).send("OK");
  } catch (error) {
    console.error("Flow confirmation could not be processed", { message: error.message });
    res.status(502).send("Unable to confirm payment");
  }
}
