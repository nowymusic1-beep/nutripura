import assert from "node:assert/strict";
import test from "node:test";

process.env.ADMIN_SESSION_SECRET = "x".repeat(40);
const { refEnvio, idDesdeRef, correoEnvio } = await import("../lib/envio-correo.js");
const id = "3f2b6a1e-1c2d-4e5f-8a9b-0c1d2e3f4a5b";

test("shipping link reference round-trips and rejects tampering", () => {
  const ref = refEnvio(id);
  assert.equal(idDesdeRef(ref), id);
  assert.equal(idDesdeRef(ref.slice(0, -1) + (ref.endsWith("0") ? "1" : "0")), null);
  assert.equal(idDesdeRef("3f2b6a1e-1c2d-4e5f-8a9b-0c1d2e3f4a5c." + ref.split(".")[1]), null);
  assert.equal(idDesdeRef("no-es-un-pedido"), null);
});

test("shipping email links to the signed reference and escapes product ids", () => {
  const { subject, html } = correoEnvio({ id, amount: 39980, items: [{ id: "berberina", quantity: 2 }, { id: "<x>", quantity: 1 }] });
  assert.match(subject, /dirección de envío/);
  assert.ok(html.includes("/?envio=" + refEnvio(id)));
  assert.ok(html.includes("$39.980"));
  assert.ok(!html.includes("<x>"));
});

test("campaign test email goes only to the admin and carries an unsubscribe link", async () => {
  const { correoCampana, destinoPrueba } = await import("../lib/campana-leads.js");
  const { subject, html, baja } = correoCampana("a@b.cl", { prueba: true });
  assert.match(subject, /^\[PRUEBA\]/);
  assert.ok(html.includes(baja) && baja.includes("baja=a%40b.cl"));
  assert.equal(destinoPrueba("Yo@Correo.cl"), "yo@correo.cl");
  assert.equal(destinoPrueba("ramonadmin"), "nowymusic2@gmail.com");
});
