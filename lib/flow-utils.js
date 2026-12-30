import { CHILE_REGIONS } from "./chile-communes.js";

import { createHmac } from "node:crypto";

export const SHIPPING_FEE = 2000;
export const FREE_SHIPPING_UNITS = 2;
export const shippingFor = (units) => (units >= FREE_SHIPPING_UNITS ? 0 : SHIPPING_FEE);

const products = Object.freeze({
  berberina: Object.freeze({ name: "Berberina Nutre Pure", price: 24990 }),
  magnesio: Object.freeze({ name: "Magnesium Complex Nutre Pure", price: 14850 }),
});

// Producto oculto para probar pagos reales con un monto mínimo.
// Solo se acepta si la variable TEST_PRODUCT_ENABLED vale "1" en Vercel.
// Se compra solo (sin otros productos), sin descuento y sin despacho.
export const TEST_PRODUCT_ID = "prueba";
export const TEST_PRODUCT = Object.freeze({ name: "Pago de prueba Nutrición Pura", price: 1000 });

export function calculateOrder(items, { testProductEnabled = false, prices = null, promotions = {}, webDiscount = true, couponPercent = null } = {}) {
  if (!Array.isArray(items) || items.length === 0 || items.length > 2) {
    throw new Error("El carrito no es válido.");
  }
  if (items.some((item) => item?.id === TEST_PRODUCT_ID)) {
    if (!testProductEnabled || items.length !== 1 || items[0]?.quantity !== 1) {
      throw new Error("El carrito no es válido.");
    }
    const item = { id: TEST_PRODUCT_ID, name: TEST_PRODUCT.name, quantity: 1, unitPrice: TEST_PRODUCT.price };
    return { items: [item], subtotal: TEST_PRODUCT.price, discount: 0, shipping: 0, amount: TEST_PRODUCT.price };
  }
  const normalized = [];
  const seen = new Set();
  for (const item of items) {
    const product = products[item?.id];
    const quantity = item?.quantity;
    if (
      !product ||
      seen.has(item.id) ||
      !Number.isInteger(quantity) ||
      quantity < 1 ||
      quantity > 99
    ) {
      throw new Error("El carrito no es válido.");
    }
    seen.add(item.id);
    normalized.push({
      id: item.id,
      name: product.name,
      quantity,
      unitPrice: prices ? prices[item.id] : product.price,
    });
  }
  const subtotal = normalized.reduce((sum, item) => sum + item.unitPrice * item.quantity, 0);
  // Packs: cuentan todas las unidades del carrito, aunque se mezclen productos (1 Berberina + 1 Magnesio = pack de 2).
  // Cada producto paga su parte del precio del pack de N unidades de ese producto. Igual que packTotal en storefront/app.js.
  const units = normalized.reduce((sum, item) => sum + item.quantity, 0);
  const packReady = normalized.every(i=>Number.isInteger(promotions[i.id]?.[units]));
  // Si no hay pack para el total mezclado, cada producto conserva su propio pack (ej. 2 Berberina + 1 Magnesio sin pack de 3).
  const packOf = i => packReady ? Math.round(promotions[i.id][units]*i.quantity/units) : promotions[i.id]?.[i.quantity];
  const packUnits = i => packReady ? units : i.quantity;
  const regular = normalized.filter(i=>!Number.isInteger(packOf(i))).reduce((sum,i)=>sum+i.unitPrice*i.quantity,0);
  // Los packs desde 2 unidades valen siempre el precio publicado en el admin (es lo que muestra la ficha).
  // El 10 % web (y el precio de 1 unidad) solo se aplica si el cliente lo activó en el carrito.
  // Con cupón no se usa el 10 % web: el % del cupón se aplica al total de productos después de los packs (2+ unidades).
  const coupon = Number.isInteger(couponPercent) && couponPercent >= 1 && couponPercent <= 90 ? couponPercent : null;
  const web = !coupon && webDiscount !== false;
  const promo = normalized.filter(i=>Number.isInteger(packOf(i))&&(web||packUnits(i)>=2));
  const packDiscount = promo.reduce((sum,i)=>sum+i.unitPrice*i.quantity-packOf(i),0);
  const discount = coupon ? packDiscount + Math.round((subtotal - packDiscount) * coupon / 100) : (web ? Math.round(regular * 0.1) : 0) + packDiscount;
  const shipping = shippingFor(normalized.reduce((sum, item) => sum + item.quantity, 0));
  return { items: normalized, subtotal, discount, shipping, amount: subtotal - discount + shipping };
}

export function signFlowParams(params, secret) {
  const canonical = Object.keys(params)
    .sort()
    .map((key) => `${key}${params[key]}`)
    .join("");
  return createHmac("sha256", secret).update(canonical).digest("hex");
}

export function mapFlowStatus(status) {
  if (status === 2) return "paid";
  if (status === 1) return "pending";
  if (status === 5) return "refunded";
  if (status === 3 || status === 4) return "failed";
  return "pending";
}

export const REGIONS = Object.freeze(CHILE_REGIONS.map((region) => region.name));
const normalizePlace = (text) => String(text ?? "").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/\s+/g, " ").trim();

// Devuelve el nombre oficial de la comuna si pertenece a la región, o null.
export function findCommune(regionName, communeName) {
  const region = CHILE_REGIONS.find((item) => item.name === regionName);
  const target = normalizePlace(communeName);
  return region?.communes.find((commune) => normalizePlace(commune) === target) ?? null;
}

export class CustomerError extends Error {
  constructor(field, message) {
    super(message);
    this.field = field;
  }
}

function cleanText(value, max) {
  return typeof value === "string" ? value.replace(/\s+/g, " ").trim().slice(0, max) : "";
}

// Acepta 912345678, 9 1234 5678, +56 9 1234 5678 o 56912345678 y devuelve +56912345678.
export function normalizeChileanPhone(value) {
  const digits = String(value ?? "").replace(/\D/g, "").replace(/^56/, "");
  return /^9\d{8}$/.test(digits) ? `+56${digits}` : null;
}

// Valida el RUT con su dígito verificador (módulo 11) y lo devuelve como 12.345.678-5, o null.
export function normalizeRut(value) {
  const clean = String(value ?? "").replace(/[\s.\u2010-\u2015-]/g, "").toUpperCase();
  if (!/^[1-9]\d{6,7}[\dK]$/.test(clean)) return null;
  const body = clean.slice(0, -1);
  const sum = [...body].reverse().reduce((total, digit, i) => total + Number(digit) * (2 + (i % 6)), 0);
  const rest = 11 - (sum % 11);
  if (clean.at(-1) !== (rest === 11 ? "0" : rest === 10 ? "K" : String(rest))) return null;
  return `${body.replace(/\B(?=(\d{3})+$)/g, ".")}-${clean.at(-1)}`;
}

export function validateCustomer(input) {
  const firstName = cleanText(input?.firstName, 60);
  const lastName = cleanText(input?.lastName, 60);
  const region = cleanText(input?.region, 80);
  const comuna = cleanText(input?.comuna, 80);
  const address = cleanText(input?.address, 150);
  const unit = cleanText(input?.unit, 60);
  const notes = cleanText(input?.notes, 200);
  const namePattern = /^[\p{L}][\p{L}\s'.-]*$/u;
  if (!firstName || !namePattern.test(firstName)) throw new CustomerError("firstName", "Ingresa tu nombre.");
  if (!lastName || !namePattern.test(lastName)) throw new CustomerError("lastName", "Ingresa tu apellido.");
  // Una página abierta antes de este cambio no envía el campo: se acepta sin RUT para no frenar esa compra.
  const rut = input?.rut === undefined ? undefined : normalizeRut(input.rut);
  if (rut === null) throw new CustomerError("rut", "Ingresa un RUT válido, por ejemplo 12.345.678-5.");
  const phone = normalizeChileanPhone(input?.phone);
  if (!phone) throw new CustomerError("phone", "Ingresa un celular chileno de 9 dígitos, por ejemplo 9 1234 5678.");
  if (!REGIONS.includes(region)) throw new CustomerError("region", "Elige tu región.");
  const officialCommune = findCommune(region, comuna);
  if (!officialCommune) throw new CustomerError("comuna", "Elige tu comuna de la lista.");
  if (address.length < 4 || !/\d/.test(address)) {
    throw new CustomerError("address", "Ingresa la calle y el número de tu dirección.");
  }
  return { firstName, lastName, ...(rut ? { rut } : {}), phone, region, comuna: officialCommune, address, unit, notes };
}

// Datos que Flow guarda junto al pago y muestra en su panel.
export function flowOptionalData(customer) {
  return JSON.stringify({
    Nombre: `${customer.firstName} ${customer.lastName}`,
    ...(customer.rut ? { RUT: customer.rut } : {}),
    Telefono: customer.phone,
    Region: customer.region,
    Comuna: customer.comuna,
    Direccion: customer.address,
    Depto: customer.unit || "-",
    Indicaciones: customer.notes || "-",
  });
}

export function firstNameFromFlowOptional(optional) {
  try {
    const data = typeof optional === "string" ? JSON.parse(optional) : optional;
    const name = typeof data?.Nombre === "string" ? data.Nombre.trim().split(" ")[0] : "";
    return name ? name.slice(0, 60) : null;
  } catch {
    return null;
  }
}
