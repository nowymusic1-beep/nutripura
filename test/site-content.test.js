import assert from "node:assert/strict";
import test from "node:test";
import {cleanContent} from "../lib/site-content.js";

test("acepta textos y colores válidos", () => {
  const r = cleanContent({texts: {"hero|1.0|0": {g: "10 % OFF", t: "15 % OFF"}}, colors: {hero: {bg: "#F4E5E3", fg: "#171519"}}});
  assert.deepEqual(r, {texts: {"hero|1.0|0": {g: "10 % OFF", t: "15 % OFF"}}, colors: {hero: {bg: "#f4e5e3", fg: "#171519"}}});
});
test("descarta textos que quedaron iguales al original", () => {
  assert.deepEqual(cleanContent({texts: {"hero|1|0": {g: "a", t: "a"}}}), {texts: {}, colors: {}});
});
test("rechaza claves, secciones y colores inválidos", () => {
  assert.equal(cleanContent({texts: {"x|1|0": {g: "a", t: "b"}}}), null);
  assert.equal(cleanContent({texts: {"hero|a|0": {g: "a", t: "b"}}}), null);
  assert.equal(cleanContent({colors: {hero: {bg: "red;}</style>"}}}), null);
  assert.equal(cleanContent({colors: {otra: {bg: "#ffffff"}}}), null);
  assert.equal(cleanContent({texts: {"hero|1|0": {g: "a", t: ""}}}), null);
  assert.equal(cleanContent("hola"), null);
});
test("elimina caracteres de control y respeta el largo máximo", () => {
  const r = cleanContent({texts: {"hero|1|0": {g: "a", t: "b\nc\u0000"}}});
  assert.equal(r.texts["hero|1|0"].t, "b c");
  assert.equal(cleanContent({texts: {"hero|1|0": {g: "a", t: "x".repeat(801)}}}), null);
});
