import test from "node:test";
import assert from "node:assert/strict";
import { baseFromWeb, webOf } from "../lib/storefront-prices.js";

test("precio web 15.000 → precio real 16.667 y vuelve a 15.000", () => {
  assert.equal(baseFromWeb(15000), 16667);
  assert.equal(webOf(16667), 15000);
});
test("todo precio web válido tiene un precio real exacto", () => {
  for (let w = 1000; w <= 60000; w += 7) assert.equal(webOf(baseFromWeb(w)), w);
});
