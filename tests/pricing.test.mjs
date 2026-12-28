import test from "node:test";
import assert from "node:assert/strict";

// Replica mínima de pruebas de las fórmulas clave del motor de precios
function roundMoney(v) {
  return Math.round((v + Number.EPSILON) * 100) / 100;
}

const WEIGHT_UNIT_GRAMS = {
  kg: 1000,
  half_kg: 500,
  quarter_kg: 250,
  "100g": 100,
};

function calculatePricePerKg(displayPrice, displayUnit) {
  if (!(displayUnit in WEIGHT_UNIT_GRAMS)) return null;
  return roundMoney((displayPrice * 1000) / WEIGHT_UNIT_GRAMS[displayUnit]);
}

function calculateWeightPrice(pricePerKg, grams) {
  return roundMoney((pricePerKg * grams) / 1000);
}

function calculateGramsForAmount(pricePerKg, amountSoles) {
  return Math.round((amountSoles / pricePerKg) * 1000);
}

function normalizeSearch(text) {
  return text
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .trim();
}

test("Aceitunas a S/ 6.00 el 1/4 kg equivalen a S/ 24.00 el kilo", () => {
  const perKg = calculatePricePerKg(6.0, "quarter_kg");
  assert.equal(perKg, 24.0);
  assert.equal(calculateWeightPrice(perKg, 100), 2.4);
  assert.equal(calculateWeightPrice(perKg, 250), 6.0);
  assert.equal(calculateWeightPrice(perKg, 500), 12.0);
  assert.equal(calculateWeightPrice(perKg, 1000), 24.0);
});

test("Azúcar a S/ 4.00 el kilo: 'Dame S/ 2.00 de azúcar' son 500 gramos", () => {
  const perKg = calculatePricePerKg(4.0, "kg");
  assert.equal(perKg, 4.0);
  assert.equal(calculateGramsForAmount(perKg, 2.0), 500);
  assert.equal(calculateGramsForAmount(perKg, 1.0), 250);
});

test("Búsqueda insensible a tildes y mayúsculas", () => {
  assert.equal(normalizeSearch("Azúcar Rubia"), "azucar rubia");
  assert.equal(normalizeSearch("Atún Clásico"), "atun clasico");
});
