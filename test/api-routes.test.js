import assert from "node:assert/strict";
import test from "node:test";
import flow from "../api/flow/[action].js";
import khipu from "../api/khipu/[action].js";

function createResponse() {
  const headers = {};
  return {
    headers,
    setHeader(name, value) {
      headers[name.toLowerCase()] = value;
    },
    end(body) {
      this.body = body;
    },
  };
}

test("Vercel create route rejects methods other than POST", async () => {
  const response = createResponse();
  await khipu({ method: "GET", headers: {}, url: "/api/khipu/create" }, response);
  assert.equal(response.statusCode, 405);
  assert.deepEqual(JSON.parse(response.body), { error: "Método no permitido." });
});

test("Vercel status route answers allowed CORS preflight requests", async () => {
  const response = createResponse();
  await khipu(
    {
      method: "OPTIONS",
      headers: { origin: "http://localhost:5173" },
      url: "/api/khipu/status",
    },
    response,
  );
  assert.equal(response.statusCode, 204);
  assert.equal(response.headers["access-control-allow-origin"], "http://localhost:5173");
});

test("Flow confirmation route rejects methods other than POST", async () => {
  const response = createResponse();
  await flow(
    { method: "GET", headers: {}, url: "/api/flow/confirmation" },
    response,
  );
  assert.equal(response.statusCode, 405);
  assert.equal(response.headers.allow, "POST");
});

test("Flow oculto no crea pagos: la ruta pide recargar", async () => {
  const response = createResponse();
  await flow({ method: "POST", headers: {}, url: "/api/flow/create", body: {} }, response);
  assert.equal(response.statusCode, 410);
  assert.match(JSON.parse(response.body).error, /Recarga la página/);
});

test("Vercel Hobby permite 12 funciones como máximo", async () => {
  const { readdir } = await import("node:fs/promises");
  const files = await readdir(new URL("../api", import.meta.url), { recursive: true });
  assert.ok(files.filter((f) => f.endsWith(".js")).length <= 12);
});
