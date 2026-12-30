import assert from "node:assert/strict";
import test from "node:test";

process.env.ADMIN_SESSION_SECRET = "x".repeat(40);
const { crearEtiqueta } = await import("../lib/etiqueta.js");
const { correoConfirmacion, enlaceEtiqueta, idDesdeBoleta, idDesdeEtiqueta, idDesdeRef, refBoleta, refEnvio, refEtiqueta } = await import("../lib/envio-correo.js");
const id = "3f2b6a1e-1c2d-4e5f-8a9b-0c1d2e3f4a5b";
const customer = { firstName: "Ana", lastName: "Pérez", rut: "12.345.678-5", phone: "+56912345678", region: "Metropolitana de Santiago", comuna: "Ñuñoa", address: "Irarrázaval 1234", unit: "Depto 5", notes: "Tocar timbre 🔔 日本" };
const order = { id, amount: 39980, created_at: "2026-12-28T12:00:00Z", customer, items: [{ id: "berberina", quantity: 2 }] };

test("la etiqueta es un PDF idéntico en cada intento y tolera emojis", async () => {
  const a = Buffer.from(await crearEtiqueta(order)), b = Buffer.from(await crearEtiqueta({ ...order }));
  assert.equal(a.subarray(0, 5).toString(), "%PDF-");
  assert.ok(a.equals(b));
});

test("la etiqueta resiste textos del largo máximo", async () => {
  const largo = { ...customer, firstName: "M".repeat(60), lastName: "M".repeat(60), address: "9".repeat(150), notes: "palabra ".repeat(25) };
  assert.ok((await crearEtiqueta({ ...order, customer: largo })).length > 1000);
});

test("cada enlace firmado sirve solo para lo suyo", () => {
  assert.equal(idDesdeEtiqueta(refEtiqueta(id)), id);
  assert.equal(idDesdeEtiqueta(refBoleta(id)), null);
  assert.equal(idDesdeEtiqueta(refEnvio(id)), null);
  assert.equal(idDesdeBoleta(refEtiqueta(id)), null);
  assert.equal(idDesdeRef(refEtiqueta(id)), null);
});

test("el correo de confirmación trae el botón en pestaña nueva y escapa los datos", () => {
  const { html } = correoConfirmacion({ ...order, customer: { ...customer, address: "<b>1</b>" } });
  assert.ok(html.includes(`href="${enlaceEtiqueta(id)}" target="_blank"`));
  assert.ok(!html.includes("<b>1</b>"));
  assert.ok(html.includes("RUT 12.345.678-5"));
});
