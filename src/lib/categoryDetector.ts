import {
  cleanProductName,
  normalizeSearch,
  parseSolesInput,
  saleTypeFromDisplayUnit,
} from "./pricing";
import type { Category, DisplayUnit, Product, ProductInput } from "@/types/database";

const CATEGORY_KEYWORDS: { categoryMatch: string[]; keywords: string[] }[] = [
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
      "red bull",
      "monster",
      "jugo",
      "frugos",
      "pulp",
      "cifrut",
      "tampico",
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
      "magia blanca",
      "suavitel",
      "enjuague",
      "suavizante",
      "downy",
      "amor",
      "lejia",
      "clorox",
      "liguria",
      "sapolio",
      "matamoscas",
      "insecticida",
      "raid",
      "jabon",
      "lavavajilla",
      "ayudin",
      "poett",
      "desinfectante",
      "pino",
      "papel",
      "higienico",
      "elite",
      "suave",
      "noble",
      "paracas",
      "servilleta",
      "toalla",
      "trapo",
      "esponja",
      "scotch",
      "scoth",
      "escoba",
      "recogedor",
      "bolsa basura",
      "shampoo",
      "pasta dental",
      "colgate",
      "kolynos",
      "desodorante",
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
      "hot dog",
      "hotdog",
      "salchicha",
      "chorizo",
      "tocino",
      "mantequilla",
      "margarina",
      "manty",
      "sello de oro",
      "laive",
      "aceituna",
      "huevo",
      "calera",
    ],
  },
  {
    categoryMatch: ["golosina"],
    keywords: [
      "galleta",
      "soda",
      "oreo",
      "casino",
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
      "doña pepa",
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
      "donofrio",
      "chizito",
      "piqueo",
      "papitas",
      "lays",
      "doritos",
      "cheetos",
      "cuates",
      "mani",
      "snack",
      "wafer",
    ],
  },
  {
    categoryMatch: ["panaderia"],
    keywords: [
      "pan ",
      "pan frances",
      "pan yema",
      "pan molde",
      "bimbo",
      "pyens",
      "paneton",
      "tostada",
      "bizcocho",
      "queque",
      "keke",
      "pastel",
      "alfajor",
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
      "avena",
      "quaker",
      "3 ositos",
      "menestra",
      "lenteja",
      "frejol",
      "frijol",
      "pallares",
      "garbanzo",
      "alverja",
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
      "te ",
      "manzanilla",
      "anis",
      "sibarita",
      "ajinomoto",
      "doña gusta",
      "mayonesa",
      "alacena",
      "ketchup",
      "mostaza",
      "vinagre",
      "sillao",
      "comida perro",
      "comida gato",
      "ricocan",
      "ricocat",
      "mimaskot",
      "dog chow",
    ],
  },
];

export interface DetectedCategoryResult {
  category: Category | null;
  confident: boolean;
}

/**
 * Detecta automáticamente la mejor categoría según el nombre y marca/nota del producto.
 */
export function detectCategoryForProduct(
  name: string,
  brandOrNote: string,
  categories: Category[]
): DetectedCategoryResult {
  if (categories.length === 0) {
    return { category: null, confident: false };
  }

  const text = ` ${normalizeSearch(`${name} ${brandOrNote}`)} `;

  if (text.trim().length > 0) {
    for (const rule of CATEGORY_KEYWORDS) {
      const matched = rule.keywords.some((kw) => text.includes(kw));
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

    // Regla extra: si incluye volumen en mL o L (ej. "355 mL", "2L") suele ser Bebidas salvo que ya cayó en Limpieza
    if (/\b\d+(?:[.,]\d+)?\s*(?:ml|l|lt|litro|litros)\b/i.test(text)) {
      const bebidas = categories.find((c) =>
        normalizeSearch(c.name).includes("bebida")
      );
      if (bebidas) {
        return { category: bebidas, confident: true };
      }
    }
  }

  // Por defecto caer en "Otros" (o si no existe, "Abarrotes") para no ensuciar categorías específicas
  const otros =
    categories.find((c) => normalizeSearch(c.name).includes("otro")) ??
    categories.find((c) => normalizeSearch(c.name).includes("abarrote")) ??
    categories[0];

  return { category: otros, confident: false };
}

/**
 * Busca si ya existe un producto prácticamente igual (ignorando espacios, tildes y plural simple)
 * para evitar duplicados accidentales como "Jugo Gloria 1.5 L" y "Jugo Gloria 1.5L".
 */
export function findSimilarProduct(
  name: string,
  products: Product[],
  excludeId?: string
): Product | null {
  const compactTarget = normalizeSearch(name).replace(/\s+/g, "");
  if (compactTarget.length < 3) return null;

  const singularTarget = compactTarget.replace(/s$/, "");

  for (const p of products) {
    if (excludeId && p.id === excludeId) continue;
    const compactExisting = normalizeSearch(p.name).replace(/\s+/g, "");
    const singularExisting = compactExisting.replace(/s$/, "");
    if (
      compactExisting === compactTarget ||
      (singularTarget.length >= 4 && singularExisting === singularTarget)
    ) {
      return p;
    }
  }
  return null;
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

/**
 * Parsea líneas rápidas del tipo:
 * - "Coca Cola 1.5 L - 6.50"
 * - "Camote amarillo - 2.80 kg"
 * - "Aceituna verde - 6.00 1/4"
 * - "Maní salado 4.50 100g"
 */
export function parseBulkProductLines(
  rawText: string,
  categories: Category[]
): ParsedBulkLine[] {
  const lines = rawText
    .split(/\r?\n/)
    .map((l, idx) => ({ raw: l.trim(), lineNumber: idx + 1 }))
    .filter((l) => l.raw.length > 0);

  return lines.map(({ raw, lineNumber }) => {
    // Detectar unidad opcional al final y precio
    const match = raw.match(
      /^(.+?)(?:\s*[-–:|]\s*|\s+)(?:s\/\.?\s*)?(\d+(?:[.,]\d{1,2})?)\s*(kg|kilo|1\/2|medio|1\/4|cuarto|100\s*g|paq|paquete|unid|unidad|c\/u)?$/i
    );

    if (!match) {
      return {
        lineNumber,
        raw,
        valid: false,
        error: "Usa el formato: Nombre - Precio (ej. Coca Cola 1.5 L - 6.50)",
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
    else if (unitRaw === "100g") displayUnit = "100g";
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
        barcode: null,
      },
    };
  });
}
