import test from "node:test";
import assert from "node:assert/strict";
import { calculateOrder } from "../lib/flow-utils.js";
import { buscarCupon, CuponInvalido } from "../lib/cupones.js";

const prices = { berberina: 20000, magnesio: 10000 };
const promotions = { berberina: { 1: 18000, 2: 34000 }, magnesio: {} };

test("el cupón reemplaza al 10 % web y se aplica sobre el total de productos", () => {
  const c = calculateOrder([{ id: "berberina", quantity: 1 }, { id: "magnesio", quantity: 1 }], { prices, promotions: {}, webDiscount: true, couponPercent: 15 });
  assert.equal(c.discount, 4500);
  assert.equal(c.amount, 30000 - 4500 + c.shipping);
});

test("con cupón el pack de 2+ se mantiene y el % va sobre el precio del pack, sin el precio web de 1 unidad", () => {
  const pack = calculateOrder([{ id: "berberina", quantity: 2 }], { prices, promotions, couponPercent: 10 });
  assert.equal(pack.discount, 6000 + 3400);
  const one = calculateOrder([{ id: "berberina", quantity: 1 }], { prices, promotions, couponPercent: 10 });
  assert.equal(one.discount, 2000);
});

test("sin cupón sigue igual que antes", () => {
  const c = calculateOrder([{ id: "magnesio", quantity: 1 }], { prices, promotions: {}, webDiscount: true });
  assert.equal(c.discount, 1000);
});

const fakeDb = row => ({ from: () => ({ select: () => ({ eq: (_k, v) => ({ maybeSingle: async () => ({ data: row && row.codigo === v ? row : null, error: null }) }) }) }) });

test("buscarCupon valida código, existencia y estado", async () => {
  assert.equal(await buscarCupon(fakeDb(null), ""), null);
  assert.deepEqual(await buscarCupon(fakeDb({ codigo: "NAVIDAD15", porcentaje: 15, activo: true }), " navidad15 "), { codigo: "NAVIDAD15", porcentaje: 15 });
  await assert.rejects(buscarCupon(fakeDb({ codigo: "NAVIDAD15", porcentaje: 15, activo: false }), "NAVIDAD15"), CuponInvalido);
  await assert.rejects(buscarCupon(fakeDb(null), "OTRO"), CuponInvalido);
  await assert.rejects(buscarCupon(fakeDb(null), "x"), CuponInvalido);
});
