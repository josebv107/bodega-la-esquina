import {
  cleanProductName,
  normalizeSearch,
  parseSolesInput,
  saleTypeFromDisplayUnit,
} from "./pricing";
import type { Category, DisplayUnit, Product, ProductInput } from "@/types/database";

/**
 * Ordenado por especificidad del tipo de producto para que palabras de sabor
 * ("Fresa", "Durazno", "Paté") no ganen sobre el producto real ("Galleta", "Comida Perro").
 */
const CATEGORY_KEYWORDS: { categoryMatch: string[]; keywords: string[] }[] = [
  {
    categoryMatch: ["mascota"],
    keywords: [
      "comida perro",
      "comida gato",
      "ricocan",
      "ricocat",
      "mimaskot",
      "super cat",
      "supercat",
      "dog chow",
      "cat chow",
      "canbo",
      "pedigree",
      "whiskas",
      "shampoo perro",
      "arena gato",
      "alpiste",
      "babycan",
    ],
  },
  {
    categoryMatch: ["cuidado", "personal", "higiene"],
    keywords: [
      "toalla higienica",
      "toallas higienicas",
      "nosotras",
      "kotex",
      "ladysoft",
      "desodorante",
      "rexona",
      "nivea",
      "axe",
      "old spice",
      "shampoo",
      "acondicionador",
      "pantene",
      "sedal",
      "h&s",
      "jabon heno",
      "heno de pravia",
      "camay",
      "palmolive",
      "protex",
      "moncler",
      "pasta dental",
      "colgate",
      "kolynos",
      "dento",
      "cepillo dental",
      "prestobarba",
      "gillette",
      "panal",
      "huggies",
      "pampers",
      "toallitas",
      "talco",
    ],
  },
  {
    categoryMatch: ["panaderia"],
    keywords: [
      "pan",
      "pan frances",
      "pan yema",
      "pan molde",
      "paneton",
      "bimbo",
      "bimbolete",
      "tostada",
      "tostadas",
      "bizcocho",
      "bizcochos",
      "chancay",
      "rosca",
      "roscas",
      "queque",
      "keke",
      "alfajor",
      "pyens",
    ],
  },
  {
    categoryMatch: ["golosina"],
    keywords: [
      "galleta",
      "galletas",
      "casino",
      "margarita",
      "chocobum",
      "gansito",
      "grageas",
      "chinchin",
      "soda",
      "oreo",
      "morochas",
      "ritz",
      "charada",
      "rellenita",
      "chocolate",
      "sublime",
      "princesa",
      "triangulo",
      "cusco",
      "cua cua",
      "dona pepa",
      "caramelo",
      "chupetin",
      "gomita",
      "chicle",
      "trident",
      "alls",
      "helado",
      "pezi",
      "peziduri",
      "chizito",
      "piqueo",
      "papitas",
      "lays",
      "doritos",
      "cheetos",
      "cuates",
      "snack",
      "wafer",
    ],
  },
  {
    categoryMatch: ["abarrote"],
    keywords: [
      "arroz",
      "azucar",
      "aceite",
      "primor",
      "cil",
      "cocinero",
      "buen cheff",
      "fideo",
      "tallarin",
      "don vittorio",
      "molitalia",
      "lavaggi",
      "atun",
      "florida",
      "campomar",
      "fanny",
      "sardina",
      "grated",
      "sal",
      "emsal",
      "harina",
      "blanca flor",
      "nicolini",
      "avena",
      "quaker",
      "3 ositos",
      "menestra",
      "lenteja",
      "frejol",
      "frijol",
      "arveja",
      "alverja",
      "pallares",
      "garbanzo",
      "maiz",
      "popcorn",
      "cancha",
      "gelatina",
      "umsha",
      "universal",
      "mazamorra",
      "flan",
      "cafe",
      "nescafe",
      "kirikiri",
      "altomayo",
      "manzanilla",
      "anis",
      "sibarita",
      "ajinomoto",
      "dona gusta",
      "mayonesa",
      "alacena",
      "ketchup",
      "mostaza",
      "vinagre",
      "sillao",
      "aconcagua",
      "conserva",
    ],
  },
  {
    categoryMatch: ["embutido", "lacteo"],
    keywords: [
      "leche",
      "evaporada",
      "yogurt",
      "yogur",
      "queso",
      "jamon",
      "jamonada",
      "mortadela",
      "mortadella",
      "hot dog",
      "hotdog",
      "salchicha",
      "chorizo",
      "tocino",
      "razzeto",
      "razetto",
      "san fernando",
      "braedt",
      "suiza",
      "otto kunz",
      "mantequilla",
      "margarina",
      "manty",
      "sello de oro",
      "laive",
      "aceituna",
      "aceitunas",
      "huevo",
      "huevos",
      "calera",
    ],
  },
  {
    categoryMatch: ["bebida"],
    keywords: [
      "gaseosa",
      "agua",
      "aguafiel",
      "san luis",
      "san mateo",
      "cielo",
      "socosani",
      "inca kola",
      "coca cola",
      "pepsi",
      "fanta",
      "sprite",
      "concordia",
      "guarana",
      "guaranita",
      "kola real",
      "big cola",
      "crush",
      "seven up",
      "7up",
      "volt",
      "sporade",
      "gatorade",
      "powerade",
      "flashlyte",
      "red bull",
      "monster",
      "jugo",
      "frugos",
      "pulp",
      "cifrut",
      "tampico",
      "liber",
      "aruba",
      "nectar",
      "cerveza",
      "pilsen",
      "cristal",
      "cusquena",
      "rehidratante",
      "energizante",
      "free tea",
    ],
  },
  {
    categoryMatch: ["limpieza"],
    keywords: [
      "detergente",
      "bolivar",
      "ariel",
      "opal",
      "ace",
      "marsella",
      "patito",
      "trome",
      "magia blanca",
      "suavitel",
      "vanish",
      "enjuague",
      "enjuagues",
      "suavizante",
      "downy",
      "lejia",
      "clorox",
      "liguria",
      "sapolio",
      "matamoscas",
      "insecticida",
      "espiral",
      "raid",
      "jabon ropa",
      "lavavajilla",
      "ayudin",
      "poett",
      "desinfectante",
      "pino",
      "papel higienico",
      "papel elite",
      "papel paracas",
      "papel suave",
      "papel noble",
      "servilleta",
      "trapo",
      "esponja",
      "scotch",
      "scoth",
      "escoba",
      "recogedor",
      "bolsa basura",
      "anil",
      "munequita",
    ],
  },
  {
    categoryMatch: ["verdura", "fruta"],
    keywords: [
      "manzana",
      "mandarina",
      "naranja",
      "durazno",
      "uva",
      "papaya",
      "fresa",
      "pina",
      "maracuya",
      "melon",
      "sandia",
      "platano",
      "banana",
      "arandano",
      "pitahaya",
      "kiwi",
      "mango",
      "pera",
      "granadilla",
      "palta",
      "limon",
      "papa",
      "camote",
      "yuca",
      "cebolla",
      "tomate",
      "zanahoria",
      "ajo",
      "aji",
      "rocoto",
      "lechuga",
      "choclo",
      "zapallo",
      "pepino",
      "brocoli",
      "apio",
      "culantro",
      "perejil",
      "espinaca",
      "kion",
      "pecana",
      "mani",
    ],
  },
];

function escapeRegex(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function matchesKeywordWordBoundary(text: string, keyword: string): boolean {
  const escaped = escapeRegex(keyword.trim());
  const rx = new RegExp(`(^|[^a-z0-9])${escaped}([^a-z0-9]|$)`, "i");
  return rx.test(text);
}

export interface DetectedCategoryResult {
  category: Category | null;
  confident: boolean;
}

export function detectCategoryForProduct(
  name: string,
  brandOrNote: string,
  categories: Category[]
): DetectedCategoryResult {
  if (categories.length === 0) {
    return { category: null, confident: false };
  }

  const text = normalizeSearch(`${name} ${brandOrNote}`);

  if (text.length > 0) {
    for (const rule of CATEGORY_KEYWORDS) {
      const matched = rule.keywords.some((kw) =>
        matchesKeywordWordBoundary(text, kw)
      );
      if (matched) {
        const target = categories.find((cat) => {
          const catNorm = normalizeSearch(cat.name);
          return rule.categoryMatch.some((m) => catNorm.includes(m));
        });
        if (target) {
          return { category: target, confident: true };
        }
      }
    }

    if (/\b\d+(?:[.,]\d+)?\s*(?:ml|l|lt|litro|litros)\b/i.test(text)) {
      const bebidas = categories.find((c) =>
        normalizeSearch(c.name).includes("bebida")
      );
      if (bebidas) {
        return { category: bebidas, confident: true };
      }
    }
  }

  const otros =
    categories.find((c) => normalizeSearch(c.name).includes("otro")) ??
    categories.find((c) => normalizeSearch(c.name).includes("abarrote")) ??
    categories[0];

  return { category: otros, confident: false };
}

/**
 * Busca productos similares ya registrados mientras el usuario escribe en el formulario,
 * para no duplicar registros ni tener que cerrar el modal para verificar.
 */
export function findSimilarProducts(
  name: string,
  brandOrNote: string,
  products: Product[],
  excludeId?: string,
  limit = 5
): Product[] {
  const queryNorm = normalizeSearch(name);
  if (queryNorm.length < 2) return [];

  const brandNorm = normalizeSearch(brandOrNote);
  const combinedQuery = `${queryNorm} ${brandNorm}`.trim();
  const queryTokens = combinedQuery
    .split(/\s+/)
    .map((t) => t.trim())
    .filter((t) => t.length >= 2);

  if (queryTokens.length === 0) return [];

  const compactQuery = queryNorm.replace(/\s+/g, "");
  const scored: { product: Product; score: number }[] = [];

  for (const p of products) {
    if (excludeId && p.id === excludeId) continue;

    const existingNorm = normalizeSearch(p.name);
    const existingBrandNorm = normalizeSearch(p.brand_or_note ?? "");
    const existingHaystack = `${existingNorm} ${existingBrandNorm}`.trim();
    const compactExisting = existingNorm.replace(/\s+/g, "");

    let score = 0;

    if (existingNorm === queryNorm || compactExisting === compactQuery) {
      score = 100;
    } else if (
      queryNorm.length >= 3 &&
      (existingNorm.includes(queryNorm) ||
        (existingNorm.length >= 4 && queryNorm.includes(existingNorm)))
    ) {
      score = 80;
    } else {
      const existingTokens = existingHaystack.split(/\s+/).filter(Boolean);
      let matchedTokens = 0;

      for (let i = 0; i < queryTokens.length; i++) {
        const qt = queryTokens[i];
        const isLastToken = i === queryTokens.length - 1;
        const singularQt = qt.length >= 4 ? qt.replace(/s$/, "") : qt;

        const hit = existingTokens.some((et) => {
          if (et === qt || et === singularQt) return true;
          if (isLastToken && qt.length >= 3 && et.startsWith(qt)) return true;
          if (qt.length >= 4 && et.includes(singularQt)) return true;
          return false;
        });

        if (hit) matchedTokens += 1;
      }

      if (
        matchedTokens > 0 &&
        matchedTokens / queryTokens.length >= 0.5
      ) {
        score = (matchedTokens / queryTokens.length) * 70 + matchedTokens * 5;
      }
    }

    if (score > 0) {
      scored.push({ product: p, score });
    }
  }

  return scored
    .sort((a, b) => {
      if (b.score !== a.score) return b.score - a.score;
      return a.product.name.localeCompare(b.product.name, "es");
    })
    .slice(0, limit)
    .map((entry) => entry.product);
}

/**
 * Compatibilidad para detección de coincidencia exacta/única.
 */
export function findSimilarProduct(
  name: string,
  brandOrNote: string,
  products: Product[],
  excludeId?: string
): Product | null {
  const list = findSimilarProducts(name, brandOrNote, products, excludeId, 1);
  return list[0] ?? null;
}

export interface ParsedBulkLine {
  lineNumber: number;
  raw: string;
  valid: boolean;
  error?: string;
  input?: ProductInput;
  categoryName?: string;
  categoryIcon?: string;
}

export function parseBulkProductLines(
  rawText: string,
  categories: Category[]
): ParsedBulkLine[] {
  const lines = rawText
    .split(/\r?\n/)
    .map((l, idx) => ({ raw: l.trim(), lineNumber: idx + 1 }))
    .filter((l) => l.raw.length > 0);

  return lines.map(({ raw, lineNumber }) => {
    const match = raw.match(
      /^(.+?)(?:\s*[-–:|]\s*|\s+)(?:s\/\.?\s*)?(\d+(?:[.,]\d{1,2})?)\s*(kg|kilo|1\/2|medio|1\/4|cuarto|paq|paquete|unid|unidad|c\/u)?$/i
    );

    if (!match) {
      return {
        lineNumber,
        raw,
        valid: false,
        error: "Usa el formato: Nombre - Precio (ej. Hot Dog Razzeto x3 - 3.50)",
      };
    }

    const cleanName = cleanProductName(match[1].replace(/[-–:|]+$/, ""));
    const price = parseSolesInput(match[2]);
    const unitRaw = (match[3] ?? "").toLowerCase().replace(/\s+/g, "");

    if (!cleanName || !Number.isFinite(price) || price < 0) {
      return {
        lineNumber,
        raw,
        valid: false,
        error: "Revisa el nombre o el precio de esta línea.",
      };
    }

    let displayUnit: DisplayUnit = "unit";
    if (unitRaw === "kg" || unitRaw === "kilo") displayUnit = "kg";
    else if (unitRaw === "1/2" || unitRaw === "medio") displayUnit = "half_kg";
    else if (unitRaw === "1/4" || unitRaw === "cuarto") displayUnit = "quarter_kg";
    else if (unitRaw === "paq" || unitRaw === "paquete") displayUnit = "pack";

    const detected = detectCategoryForProduct(cleanName, "", categories);

    return {
      lineNumber,
      raw,
      valid: true,
      categoryName: detected.category?.name,
      categoryIcon: detected.category?.icon,
      input: {
        name: cleanName,
        brand_or_note: null,
        category_id: detected.category?.id ?? null,
        sale_type: saleTypeFromDisplayUnit(displayUnit),
        display_unit: displayUnit,
        display_price: price,
        price_tiers: [],
        barcode: null,
        stock: null,
        expiration_date: null,
      },
    };
  });
}
