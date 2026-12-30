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

function hasValidGs1Checksum(rawCode) {
  const code = String(rawCode).trim();
  if (!/^\d+$/.test(code)) return false;
  if (![8, 12, 13, 14].includes(code.length)) return false;
  const digits = code.split("").map(Number);
  const checkDigit = digits[digits.length - 1];
  let sum = 0;
  let pos = 1;
  for (let i = digits.length - 2; i >= 0; i--) {
    sum += digits[i] * (pos % 2 === 1 ? 3 : 1);
    pos++;
  }
  return checkDigit === (10 - (sum % 10)) % 10;
}

function areBarcodesEquivalent(a, b) {
  const ca = String(a).trim();
  const cb = String(b).trim();
  if (!ca || !cb) return false;
  if (ca.toLowerCase() === cb.toLowerCase()) return true;
  if (/^\d{8,14}$/.test(ca) && /^\d{8,14}$/.test(cb)) {
    const sa = ca.replace(/^0+/, "");
    const sb = cb.replace(/^0+/, "");
    return sa.length >= 8 && sa === sb;
  }
  return false;
}

test("Validador GS1 Módulo-10 reconoce códigos EAN-13 peruanos (775) y rechaza lecturas corruptas", () => {
  // 7750182001588 -> 7*1+7*3+5*1+0*3+1*1+8*3+2*1+0*3+0*1+1*3+5*1+8*3 = 7+21+5+0+1+24+2+0+0+3+5+24 = 92 -> check 8
  assert.equal(hasValidGs1Checksum("7750182001588"), true);
  assert.equal(hasValidGs1Checksum("7750182001589"), false);
  // EAN-8 válido: 77512346 -> 7*3+7*1+5*3+1*1+2*3+3*1+4*3 = 21+7+15+1+6+3+12 = 65 -> check 5 => 77512345
  assert.equal(hasValidGs1Checksum("77512345"), true);
  assert.equal(hasValidGs1Checksum("77512340"), false);
  // Equivalencia UPC-A (12) vs EAN-13 con 0 inicial
  assert.equal(areBarcodesEquivalent("012345678905", "0012345678905"), true);
});

const STANDALONE_UNITS = {
  ml: "mL",
  l: "L",
  lt: "L",
  kg: "kg",
  g: "g",
  gr: "g",
  unid: "unid",
  "unid.": "unid.",
};

function capitalizeWordUnicode(word) {
  if (!word) return word;
  const lower = word.toLocaleLowerCase("es-PE");
  if (lower in STANDALONE_UNITS) return STANDALONE_UNITS[lower];
  if (/^x\d+$/i.test(word)) return `x${word.slice(1)}`;
  const numUnit = word.match(/^(\d+(?:[.,]\d+)?)(ml|l|lt|kg|gr|g|k)$/i);
  if (numUnit) {
    const qty = numUnit[1];
    const u = numUnit[2].toLowerCase();
    if (u === "ml") return `${qty} mL`;
    if (u === "l" || u === "lt") return `${qty} L`;
    if (u === "kg" || u === "k") return `${qty} kg`;
    return `${qty}g`;
  }
  if (/^[A-ZÁÉÍÓÚÑ]{2,3}$/.test(word)) return word;
  return lower.replace(/^([^\p{L}]*)(\p{L})/u, (_, prefix, ch) => {
    return `${prefix}${ch.toLocaleUpperCase("es-PE")}`;
  });
}

function formatProductTitleCase(raw) {
  const normalized = raw
    .replace(/\s+/g, " ")
    .trim()
    .replace(/(\d+(?:[.,]\d+)?)\s*ml\b/gi, "$1 mL")
    .replace(/(\d+(?:[.,]\d+)?)\s*l(?:t)?\b/gi, "$1 L")
    .replace(/(\d+(?:[.,]\d+)?)\s*kg\b/gi, "$1 kg")
    .replace(/(\d+(?:[.,]\d+)?)\s*gr\b/gi, "$1g");
  if (!normalized) return "";
  return normalized.split(" ").map(capitalizeWordUnicode).join(" ");
}

function matchesKeywordWordBoundary(text, keyword) {
  const escaped = keyword.trim().replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const rx = new RegExp(`(^|[^a-z0-9])${escaped}([^a-z0-9]|$)`, "i");
  return rx.test(text);
}

test("Title Case Unicode respeta tildes, ñ, unidades y multiplicadores", () => {
  assert.equal(formatProductTitleCase("comida perro lata"), "Comida Perro Lata");
  assert.equal(formatProductTitleCase("piña criolla"), "Piña Criolla");
  assert.equal(formatProductTitleCase("agua san luis 625ml"), "Agua San Luis 625 mL");
  assert.equal(
    formatProductTitleCase("toallas higiénicas ladysoft x12"),
    "Toallas Higiénicas Ladysoft x12"
  );
  assert.equal(formatProductTitleCase("galleta soda GN 26gr"), "Galleta Soda GN 26g");
});

test("Word boundary evita falsos positivos de categoría (Ace vs Aceite, Agua vs Aconcagua)", () => {
  assert.equal(matchesKeywordWordBoundary("aceite buen cheff 900 ml", "ace"), false);
  assert.equal(matchesKeywordWordBoundary("detergente ace 700g", "ace"), true);
  assert.equal(matchesKeywordWordBoundary("aconcagua durazno 822g", "agua"), false);
  assert.equal(matchesKeywordWordBoundary("agua san luis 625 ml", "agua"), true);
});
