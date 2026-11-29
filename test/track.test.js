import assert from "node:assert/strict";
import test from "node:test";
import track, { normalizar } from "../api/track.js";

function res() {
  const headers = {};
  return { headers, setHeader(n, v) { headers[n.toLowerCase()] = v; }, end(b) { this.body = b; } };
}

test("track rechaza métodos distintos de POST", async () => {
  const r = res();
  await track({ method: "GET", headers: {}, url: "/api/track" }, r);
  assert.equal(r.statusCode, 405);
});

test("track rechaza orígenes ajenos", async () => {
  const r = res();
  await track({ method: "POST", headers: { origin: "https://evil.example" }, url: "/api/track", body: { events: [] } }, r);
  assert.equal(r.statusCode, 403);
});

test("track responde 400 sin eventos válidos", async () => {
  const r = res();
  await track({ method: "POST", headers: { origin: "https://www.nutricionpura.cl" }, url: "/api/track", body: { events: [{ tipo: "otro_tipo", session_id: "s" }] } }, r);
  assert.equal(r.statusCode, 400);
});

test("normalizar acota textos, descarta tipos desconocidos y plataformas inválidas", () => {
  assert.equal(normalizar({ tipo: "hack" }), null);
  const f = normalizar({ tipo: "click", session_id: "s".repeat(200), elemento: "x".repeat(500), plataforma: "algo", valor: "abc", dispositivo: "tv", detalle: { a: "y".repeat(2000) } });
  assert.equal(f.session_id.length, 64);
  assert.equal(f.elemento.length, 100);
  assert.equal(f.plataforma, "otro");
  assert.equal(f.valor, null);
  assert.equal(f.dispositivo, null);
  assert.equal(f.detalle, null);
});
