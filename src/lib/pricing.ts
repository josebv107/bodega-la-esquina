import type { DisplayUnit, Product, SaleType } from "@/types/database";

export const WEIGHT_UNIT_GRAMS: Record<
  Exclude<DisplayUnit, "unit" | "pack">,
  number
> = {
  kg: 1000,
  half_kg: 500,
  quarter_kg: 250,
  "100g": 100,
};

export const UNIT_LABELS: Record<DisplayUnit, { short: string; long: string }> =
  {
    unit: { short: "c/u", long: "Por unidad" },
    pack: { short: "paq.", long: "Por paquete / docena" },
    kg: { short: "el kilo", long: "Por 1 kilo (1000 g)" },
    half_kg: { short: "el ½ kg", long: "Por medio kilo (500 g)" },
    quarter_kg: { short: "el ¼ kg", long: "Por cuarto kilo (250 g)" },
    "100g": { short: "los 100 g", long: "Por 100 gramos" },
  };

export const PERU_BILL_PRESETS = [5, 10, 20, 50, 100] as const;

export const WEIGHT_PRESET_GRAMS = [
  { label: "100 g", grams: 100 },
  { label: "¼ kg", grams: 250 },
  { label: "½ kg", grams: 500 },
  { label: "¾ kg", grams: 750 },
  { label: "1 kg", grams: 1000 },
] as const;

export const SOLES_PRESETS = [1, 2, 3, 5, 10] as const;

export function roundMoney(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

/**
 * Interpreta montos en soles escritos rápido en celular:
 * acepta "4.50", "4,50", "S/ 4.50", "4 50" (espacio por punto) o "6".
 */
export function parseSolesInput(raw: string): number {
  if (typeof raw !== "string") return NaN;
  const cleaned = raw
    .replace(/s\/\.?/gi, "")
    .trim()
    .replace(",", ".");

  if (!cleaned) return NaN;

  // Si escribió "4 50" olvidando el punto decimal
  const spaceDecimal = cleaned.match(/^(\d+)\s+(\d{1,2})$/);
  if (spaceDecimal) {
    const whole = Number(spaceDecimal[1]);
    const cents = spaceDecimal[2].padEnd(2, "0");
    return roundMoney(whole + Number(cents) / 100);
  }

  const compact = cleaned.replace(/\s+/g, "");
  if (!/^\d+(\.\d+)?$/.test(compact)) return NaN;
  return roundMoney(Number(compact));
}

const STANDALONE_UNITS: Record<string, string> = {
  ml: "mL",
  l: "L",
  lt: "L",
  kg: "kg",
  g: "g",
  gr: "g",
  unid: "unid",
  "unid.": "unid.",
};

function capitalizeWordUnicode(word: string): string {
  if (!word) return word;
  const lower = word.toLocaleLowerCase("es-PE");

  if (lower in STANDALONE_UNITS) {
    return STANDALONE_UNITS[lower];
  }
  // Multiplicadores como x12, x3, x10
  if (/^x\d+$/i.test(word)) {
    return `x${word.slice(1)}`;
  }
  // Medidas pegadas con unidad: 500mL, 1.5L, 700g, 1kg, 110gr
  const numUnit = word.match(/^(\d+(?:[.,]\d+)?)(ml|l|lt|kg|gr|g|k)$/i);
  if (numUnit) {
    const qty = numUnit[1];
    const u = numUnit[2].toLowerCase();
    if (u === "ml") return `${qty} mL`;
    if (u === "l" || u === "lt") return `${qty} L`;
    if (u === "kg" || u === "k") return `${qty} kg`;
    return `${qty}g`;
  }
  // Siglas cortas intencionalmente en mayúsculas (ej. GN, GL, BCP)
  if (/^[A-ZÁÉÍÓÚÑ]{2,3}$/.test(word)) {
    return word;
  }
  // Palabras con barra (ej. C/ o S/) o guión (ej. Scoth-Brite)
  if (word.includes("/") && word.length > 1) {
    return word
      .split("/")
      .map((part) => capitalizeWordUnicode(part))
      .join("/");
  }
  if (word.includes("-") && word.length > 1) {
    return word
      .split("-")
      .map((part) => capitalizeWordUnicode(part))
      .join("-");
  }
  // Si empieza con paréntesis u otro signo seguido de letra: (fresa) -> (Fresa)
  return lower.replace(/^([^\p{L}]*)(\p{L})/u, (_, prefix: string, ch: string) => {
    return `${prefix}${ch.toLocaleUpperCase("es-PE")}`;
  });
}

/**
 * Formatea nombres de producto a Mayúscula Inicial en cada palabra,
 * respetando tildes y ñ (Unicode), unidades (mL, L, kg, g) y multiplicadores (x12).
 * Ej: "comida perro lata" -> "Comida Perro Lata", "piña criolla" -> "Piña Criolla"
 */
export function formatProductTitleCase(raw: string): string {
  if (typeof raw !== "string") return "";
  const normalized = raw
    .replace(/\s+/g, " ")
    .trim()
    .replace(/(\d+(?:[.,]\d+)?)\s*ml\b/gi, "$1 mL")
    .replace(/(\d+(?:[.,]\d+)?)\s*l(?:t)?\b/gi, "$1 L")
    .replace(/(\d+(?:[.,]\d+)?)\s*kg\b/gi, "$1 kg")
    .replace(/(\d+(?:[.,]\d+)?)\s*gr\b/gi, "$1g");

  if (!normalized) return "";
  return normalized
    .split(" ")
    .map((token) => capitalizeWordUnicode(token))
    .join(" ");
}

/**
 * Limpia espacios repetidos, estandariza unidades y aplica Mayúscula Inicial.
 */
export function cleanProductName(raw: string): string {
  return formatProductTitleCase(raw);
}

export interface ExpirationStatus {
  status: "expired" | "soon" | "ok";
  daysLeft: number;
  label: string;
}

/**
 * Calcula estado de vencimiento usando la fecha local (evita desfase UTC-5).
 */
export function getExpirationStatus(
  expirationDate: string | null | undefined
): ExpirationStatus | null {
  if (!expirationDate) return null;
  const match = String(expirationDate).match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (!match) return null;

  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const expLocal = new Date(year, month - 1, day);
  if (Number.isNaN(expLocal.getTime())) return null;

  const now = new Date();
  const todayLocal = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const diffMs = expLocal.getTime() - todayLocal.getTime();
  const daysLeft = Math.round(diffMs / (1000 * 60 * 60 * 24));

  const dd = String(day).padStart(2, "0");
  const mm = String(month).padStart(2, "0");
  const yy = String(year).slice(-2);

  if (daysLeft < 0) {
    const abs = Math.abs(daysLeft);
    return {
      status: "expired",
      daysLeft,
      label: abs === 1 ? "Venció ayer" : `Venció hace ${abs}d`,
    };
  }
  if (daysLeft === 0) {
    return { status: "soon", daysLeft, label: "Vence hoy" };
  }
  if (daysLeft <= 15) {
    return {
      status: "soon",
      daysLeft,
      label: daysLeft === 1 ? "Vence mañana" : `Vence en ${daysLeft}d`,
    };
  }
  return {
    status: "ok",
    daysLeft,
    label: `Vence ${dd}/${mm}/${yy}`,
  };
}

export interface StockStatus {
  status: "out" | "low" | "ok";
  label: string;
}

export function formatStockValue(
  stock: number,
  saleType: SaleType
): string {
  const safe = Math.max(0, roundMoney(stock));
  if (saleType === "weight") {
    return `${safe.toFixed(2).replace(/\.?0+$/, "")} kg`;
  }
  return `${Math.round(safe)}`;
}

export function getStockStatus(
  stock: number | null | undefined,
  saleType: SaleType
): StockStatus | null {
  if (stock === null || stock === undefined || !Number.isFinite(Number(stock))) {
    return null;
  }
  const num = Number(stock);
  const formatted = formatStockValue(num, saleType);
  if (num <= 0) {
    return { status: "out", label: "Agotado (0)" };
  }
  const lowThreshold = saleType === "weight" ? 2 : 3;
  if (num <= lowThreshold) {
    return {
      status: "low",
      label:
        saleType === "weight"
          ? `Quedan ${formatted}`
          : `Quedan ${formatted}`,
    };
  }
  return {
    status: "ok",
    label:
      saleType === "weight"
        ? `Stock: ${formatted}`
        : `Stock: ${formatted}`,
  };
}

export function formatSoles(value: number): string {
  const safe = roundMoney(value);
  return `S/ ${safe.toFixed(2)}`;
}

export function isWeightUnit(
  unit: DisplayUnit
): unit is Exclude<DisplayUnit, "unit" | "pack"> {
  return unit in WEIGHT_UNIT_GRAMS;
}

export function saleTypeFromDisplayUnit(unit: DisplayUnit): SaleType {
  if (unit === "unit") return "unit";
  if (unit === "pack") return "pack";
  return "weight";
}

export function calculatePricePerKg(
  displayPrice: number,
  displayUnit: DisplayUnit
): number | null {
  if (!isWeightUnit(displayUnit)) return null;
  if (!Number.isFinite(displayPrice) || displayPrice < 0) return 0;
  const grams = WEIGHT_UNIT_GRAMS[displayUnit];
  return roundMoney((displayPrice * 1000) / grams);
}

export function getEffectivePricePerKg(
  product: Pick<
    Product,
    "sale_type" | "display_unit" | "display_price" | "price_per_kg"
  >
): number {
  if (product.sale_type !== "weight") return 0;
  if (product.price_per_kg !== null && Number.isFinite(product.price_per_kg)) {
    return Number(product.price_per_kg);
  }
  return (
    calculatePricePerKg(Number(product.display_price), product.display_unit) ??
    0
  );
}

export function calculateWeightPrice(pricePerKg: number, grams: number): number {
  if (
    !Number.isFinite(pricePerKg) ||
    !Number.isFinite(grams) ||
    grams <= 0 ||
    pricePerKg < 0
  ) {
    return 0;
  }
  return roundMoney((pricePerKg * grams) / 1000);
}

export function calculateGramsForAmount(
  pricePerKg: number,
  amountSoles: number
): number {
  if (
    !Number.isFinite(pricePerKg) ||
    pricePerKg <= 0 ||
    !Number.isFinite(amountSoles) ||
    amountSoles <= 0
  ) {
    return 0;
  }
  return Math.round((amountSoles / pricePerKg) * 1000);
}

export interface WeightReferenceRow {
  label: string;
  grams: number;
  price: number;
}

export function getWeightReferenceTable(
  pricePerKg: number
): WeightReferenceRow[] {
  return WEIGHT_PRESET_GRAMS.map((preset) => ({
    label: preset.label,
    grams: preset.grams,
    price: calculateWeightPrice(pricePerKg, preset.grams),
  }));
}

export function formatWeight(grams: number): string {
  const safe = Math.max(0, Math.round(grams));
  if (safe === 250) return "¼ kg (250 g)";
  if (safe === 500) return "½ kg (500 g)";
  if (safe === 750) return "¾ kg (750 g)";
  if (safe === 1000) return "1 kg";
  if (safe > 1000 && safe % 1000 === 0) return `${safe / 1000} kg`;
  if (safe >= 1000) {
    const kg = (safe / 1000).toFixed(2).replace(/\.?0+$/, "");
    return `${kg} kg (${safe} g)`;
  }
  return `${safe} g`;
}

/**
 * Normaliza texto para búsqueda rápida sin tildes ni mayúsculas.
 */
export function normalizeSearch(text: string): string {
  if (typeof text !== "string") return "";
  return text
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .trim();
}

/**
 * Busca por múltiples palabras tolerando espacios olvidados o extras
 * (ej: "pepsi500ml", "pepsi 500 ml" y "pepsi 500ml" encuentran "Gaseosa Pepsi 500mL").
 */
export function matchesProductQuery(
  product: Pick<Product, "name" | "brand_or_note" | "barcode">,
  query: string
): boolean {
  const normalizedQuery = normalizeSearch(query);
  if (!normalizedQuery) return true;

  const haystack = normalizeSearch(
    [product.name, product.brand_or_note ?? "", product.barcode ?? ""].join(" ")
  );
  const compactHaystack = haystack.replace(/\s+/g, "");

  const tokens = normalizedQuery.split(/\s+/).filter(Boolean);
  return tokens.every(
    (token) => haystack.includes(token) || compactHaystack.includes(token)
  );
}

export function formatRelativeUpdated(isoDate: string): string {
  const date = new Date(isoDate);
  if (Number.isNaN(date.getTime())) return "";
  const diffMs = Date.now() - date.getTime();
  const diffDays = Math.floor(diffMs / (1000 * 60 * 60 * 24));
  if (diffDays <= 0) return "Hoy";
  if (diffDays === 1) return "Ayer";
  if (diffDays < 30) return `Hace ${diffDays} días`;
  const diffMonths = Math.floor(diffDays / 30);
  if (diffMonths === 1) return "Hace 1 mes";
  return `Hace ${diffMonths} meses`;
}
