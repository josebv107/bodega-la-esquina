import test from "node:test";
import assert from "node:assert/strict";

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

function matchesProductQuery(product, query) {
  const normalizedQuery = normalizeSearch(query);
  if (!normalizedQuery) return true;
  const haystack = normalizeSearch(
    [product.name, product.brand_or_note ?? ""].join(" ")
  );
  const compactHaystack = haystack.replace(/\s+/g, "");
  const tokens = normalizedQuery.split(/\s+/).filter(Boolean);
  return tokens.every(
    (token) => haystack.includes(token) || compactHaystack.includes(token)
  );
}

function parseSolesInput(raw) {
  const cleaned = raw.replace(/s\/\.?/gi, "").trim().replace(",", ".");
  if (!cleaned) return NaN;
  const spaceDecimal = cleaned.match(/^(\d+)\s+(\d{1,2})$/);
  if (spaceDecimal) {
    return roundMoney(
      Number(spaceDecimal[1]) + Number(spaceDecimal[2].padEnd(2, "0")) / 100
    );
  }
  const compact = cleaned.replace(/\s+/g, "");
  if (!/^\d+(\.\d+)?$/.test(compact)) return NaN;
  return roundMoney(Number(compact));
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

test("Búsqueda tolera olvido o exceso de espacios en unidades (500mL vs 500 mL)", () => {
  const p1 = { name: "Volt 300 mL", brand_or_note: null };
  const p2 = { name: "Gaseosa Pepsi 500mL", brand_or_note: null };
  assert.equal(matchesProductQuery(p1, "volt 300ml"), true);
  assert.equal(matchesProductQuery(p1, "volt300ml"), true);
  assert.equal(matchesProductQuery(p2, "pepsi 500 ml"), true);
});

test("parseSolesInput acepta punto, coma y espacio decimal accidental", () => {
  assert.equal(parseSolesInput("4.50"), 4.5);
  assert.equal(parseSolesInput("4,50"), 4.5);
  assert.equal(parseSolesInput("4 50"), 4.5);
  assert.equal(parseSolesInput("S/ 6"), 6.0);
});
