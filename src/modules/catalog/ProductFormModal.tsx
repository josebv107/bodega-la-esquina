"use client";

import React, { useMemo, useRef, useState } from "react";
import {
  AlertTriangle,
  Boxes,
  CalendarClock,
  CheckCircle2,
  ChevronDown,
  CopyPlus,
  Layers,
  Loader2,
  Plus,
  Recycle,
  ScanBarcode,
  Sparkles,
  Tag,
  Trash2,
  X,
} from "lucide-react";
import {
  UNIT_LABELS,
  calculatePricePerKg,
  calculateWeightPrice,
  cleanProductName,
  formatSoles,
  getStockStatus,
  isWeightUnit,
  parseSolesInput,
  saleTypeFromDisplayUnit,
} from "@/lib/pricing";
import {
  detectCategoryForProduct,
  findSimilarProducts,
} from "@/lib/categoryDetector";
import { cleanBarcode, findProductByBarcode } from "@/lib/barcodeScanner";
import { CategoryIcon } from "@/components/CategoryIcon";
import { useStore } from "@/modules/store/StoreContext";
import { BarcodeScannerModal } from "./BarcodeScannerModal";
import type {
  Category,
  DisplayUnit,
  PriceTier,
  Product,
  ProductInput,
} from "@/types/database";

const UNIT_OPTIONS: { value: DisplayUnit; label: string; hint: string }[] = [
  { value: "unit", label: "Unidad", hint: "Empaque, botella, bolsa" },
  { value: "kg", label: "1 Kilo", hint: "Fruta, arroz, azúcar" },
  { value: "quarter_kg", label: "¼ Kilo", hint: "Arándano, aceituna" },
  { value: "half_kg", label: "½ Kilo", hint: "Menestras, avena" },
];

const TIER_PRESETS = [
  "3 unid.",
  "7 unid.",
  "½ ciento",
  "1 ciento",
  "Six-pack",
  "Tira",
];

interface EditableTierRow {
  id: string;
  label: string;
  priceText: string;
}

interface VariantRow {
  id: string;
  flavor: string;
  priceOverrideText: string;
  stockText: string;
  expirationDate: string;
  barcode: string;
}

export interface VariantTemplate {
  baseName: string;
  price: number;
  displayUnit: DisplayUnit;
  categoryId: string | null;
}

interface ProductFormModalProps {
  product?: Product | null;
  categories: Category[];
  existingProducts: Product[];
  defaultName?: string;
  defaultBarcode?: string;
  initialMode?: "single" | "variants";
  variantTemplate?: VariantTemplate | null;
  onClose: () => void;
  onSwitchToEdit?: (existing: Product) => void;
  onCloneVariant?: (template: VariantTemplate) => void;
  onSave: (input: ProductInput, existingId?: string) => Promise<void>;
  onSaveMultiple?: (inputs: ProductInput[]) => Promise<number>;
  onDelete?: (id: string) => Promise<void>;
}

function makeVariantRow(flavor = ""): VariantRow {
  return {
    id: `v-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    flavor,
    priceOverrideText: "",
    stockText: "",
    expirationDate: "",
    barcode: "",
  };
}

function parseStockInput(raw: string): number | null {
  const cleaned = raw.trim().replace(",", ".");
  if (!cleaned) return null;
  const num = Number(cleaned);
  if (!Number.isFinite(num) || num < 0) return NaN;
  return Math.round((num + Number.EPSILON) * 100) / 100;
}

export function ProductFormModal({
  product,
  categories,
  existingProducts,
  defaultName = "",
  defaultBarcode = "",
  initialMode = "single",
  variantTemplate = null,
  onClose,
  onSwitchToEdit,
  onCloneVariant,
  onSave,
  onSaveMultiple,
  onDelete,
}: ProductFormModalProps) {
  const { createCategory } = useStore();
  const nameInputRef = useRef<HTMLInputElement | null>(null);

  const [formMode, setFormMode] = useState<"single" | "variants">(
    !product && initialMode === "variants" ? "variants" : "single"
  );

  // Estado compartido / modo simple
  const [name, setName] = useState(
    product?.name ?? variantTemplate?.baseName ?? defaultName
  );
  const [brandOrNote, setBrandOrNote] = useState(product?.brand_or_note ?? "");
  const [displayUnit, setDisplayUnit] = useState<DisplayUnit>(() => {
    const src = product?.display_unit ?? variantTemplate?.displayUnit;
    return src && src !== "100g" && src !== "pack" ? src : "unit";
  });
  const [priceText, setPriceText] = useState(
    product
      ? String(product.display_price)
      : variantTemplate
        ? String(variantTemplate.price)
        : ""
  );
  const [stockText, setStockText] = useState(
    product && product.stock !== null && product.stock !== undefined
      ? String(product.stock)
      : ""
  );
  const [expirationDate, setExpirationDate] = useState(
    product?.expiration_date ?? ""
  );
  const [bottleDepositText, setBottleDepositText] = useState(
    product && product.bottle_deposit && product.bottle_deposit > 0
      ? String(product.bottle_deposit)
      : ""
  );

  const [tierRows, setTierRows] = useState<EditableTierRow[]>(() =>
    (product?.price_tiers ?? []).map((t) => ({
      id: t.id,
      label: t.label,
      priceText: String(t.price),
    }))
  );
  const [showTiersSection, setShowTiersSection] = useState(
    Boolean(product && (product.price_tiers?.length ?? 0) > 0)
  );

  const [manualCategoryId, setManualCategoryId] = useState<string | null>(
    product?.category_id ?? variantTemplate?.categoryId ?? null
  );
  const [showCategoryPicker, setShowCategoryPicker] = useState(false);
  const [newCatName, setNewCatName] = useState("");
  const [creatingCat, setCreatingCat] = useState(false);

  const [barcode, setBarcode] = useState(product?.barcode ?? defaultBarcode);
  const [scannerTarget, setScannerTarget] = useState<
    "single" | { variantId: string } | null
  >(null);

  // Estado modo "Varios sabores / tipos"
  const [variantMeasure, setVariantMeasure] = useState("");
  const [flavorQuickInput, setFlavorQuickInput] = useState("");
  const [variantRows, setVariantRows] = useState<VariantRow[]>(() => [
    makeVariantRow(""),
    makeVariantRow(""),
  ]);

  const [saving, setSaving] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [savedBanner, setSavedBanner] = useState<string | null>(null);

  const autoDetected = useMemo(
    () => detectCategoryForProduct(name, brandOrNote, categories),
    [name, brandOrNote, categories]
  );

  const effectiveCategory = useMemo(() => {
    if (manualCategoryId) {
      return (
        categories.find((c) => c.id === manualCategoryId) ??
        autoDetected.category
      );
    }
    return autoDetected.category;
  }, [manualCategoryId, categories, autoDetected.category]);

  const similarProductsList = useMemo(
    () =>
      findSimilarProducts(
        name,
        brandOrNote,
        existingProducts,
        product?.id,
        5
      ),
    [name, brandOrNote, existingProducts, product?.id]
  );

  const duplicateBarcodeOwner = useMemo(
    () =>
      barcode.trim()
        ? findProductByBarcode(existingProducts, barcode, product?.id)
        : null,
    [barcode, existingProducts, product?.id]
  );

  const numericPrice = useMemo(() => parseSolesInput(priceText), [priceText]);

  const previewPerKg = useMemo(() => {
    if (!Number.isFinite(numericPrice) || numericPrice <= 0) return null;
    return calculatePricePerKg(numericPrice, displayUnit);
  }, [numericPrice, displayUnit]);

  function addEmptyTier(presetLabel = "") {
    setShowTiersSection(true);
    setTierRows((prev) => [
      ...prev,
      {
        id: `t-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        label: presetLabel,
        priceText: "",
      },
    ]);
  }

  function updateTierRow(
    id: string,
    field: "label" | "priceText",
    val: string
  ) {
    setTierRows((prev) =>
      prev.map((row) => (row.id === id ? { ...row, [field]: val } : row))
    );
  }

  function removeTierRow(id: string) {
    setTierRows((prev) => prev.filter((row) => row.id !== id));
  }

  function addQuickStock(delta: number) {
    const current = parseStockInput(stockText);
    const base = current !== null && Number.isFinite(current) ? current : 0;
    setStockText(String(base + delta));
  }

  async function handleInlineCreateCategory() {
    const cleaned = cleanProductName(newCatName);
    if (!cleaned) return;
    setCreatingCat(true);
    setError(null);
    try {
      const created = await createCategory(cleaned, "package");
      setManualCategoryId(created.id);
      setNewCatName("");
      setShowCategoryPicker(false);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "No se pudo crear la categoría."
      );
    } finally {
      setCreatingCat(false);
    }
  }

  function handleAddQuickFlavors() {
    const parts = flavorQuickInput
      .split(",")
      .map((s) => cleanProductName(s))
      .filter(Boolean);
    if (parts.length === 0) return;

    setVariantRows((prev) => {
      const kept = prev.filter(
        (r) => r.flavor.trim() || r.barcode.trim() || r.stockText.trim()
      );
      return [...kept, ...parts.map((f) => makeVariantRow(f))];
    });
    setFlavorQuickInput("");
  }

  function updateVariantRow(
    id: string,
    field: keyof Omit<VariantRow, "id">,
    val: string
  ) {
    setVariantRows((prev) =>
      prev.map((r) => (r.id === id ? { ...r, [field]: val } : r))
    );
  }

  function removeVariantRow(id: string) {
    setVariantRows((prev) =>
      prev.length <= 1 ? [makeVariantRow("")] : prev.filter((r) => r.id !== id)
    );
  }

  function buildVariantFinalName(flavor: string): string {
    const parts = [name.trim(), flavor.trim(), variantMeasure.trim()].filter(
      Boolean
    );
    return cleanProductName(parts.join(" "));
  }

  async function saveSingleInternal(keepOpenForNext: boolean) {
    setError(null);
    setSavedBanner(null);

    const cleanedName = cleanProductName(name);
    if (!cleanedName) {
      setError("Escribe el nombre del producto.");
      return;
    }
    if (!Number.isFinite(numericPrice) || numericPrice < 0) {
      setError("Escribe un precio válido en soles (ejemplo: 4.50 o 6).");
      return;
    }

    const parsedStock = parseStockInput(stockText);
    if (Number.isNaN(parsedStock)) {
      setError("El stock debe ser un número mayor o igual a 0 (o déjalo vacío).");
      return;
    }

    const parsedDeposit = bottleDepositText.trim()
      ? parseSolesInput(bottleDepositText)
      : null;
    if (
      parsedDeposit !== null &&
      (!Number.isFinite(parsedDeposit) || parsedDeposit < 0)
    ) {
      setError("El monto de garantía del envase no es válido (ej. 1 o 2).");
      return;
    }

    const parsedTiers: PriceTier[] = [];
    for (const row of tierRows) {
      const cleanLabel = row.label.trim();
      const rawPrice = row.priceText.trim();
      if (!cleanLabel && !rawPrice) continue;
      const tierPrice = parseSolesInput(rawPrice);
      if (!cleanLabel || !Number.isFinite(tierPrice) || tierPrice < 0) {
        setError(
          "Completa el nombre y precio de cada oferta especial (o bórrala con la X)."
        );
        return;
      }
      parsedTiers.push({
        id: row.id,
        label: cleanLabel,
        price: tierPrice,
      });
    }

    setSaving(true);
    try {
      await onSave(
        {
          name: cleanedName,
          brand_or_note: brandOrNote.trim() || null,
          category_id: effectiveCategory?.id ?? null,
          sale_type: saleTypeFromDisplayUnit(displayUnit),
          display_unit: displayUnit,
          display_price: numericPrice,
          price_tiers: parsedTiers,
          barcode: cleanBarcode(barcode) || null,
          stock: parsedStock,
          expiration_date: expirationDate.trim() || null,
          bottle_deposit:
            parsedDeposit && parsedDeposit > 0 ? parsedDeposit : null,
        },
        product?.id
      );

      if (keepOpenForNext && !product) {
        setSavedBanner(
          `Guardado: ${cleanedName} (${formatSoles(numericPrice)})`
        );
        setName("");
        setBrandOrNote("");
        setPriceText("");
        setStockText("");
        setExpirationDate("");
        setBottleDepositText("");
        setTierRows([]);
        setShowTiersSection(false);
        setBarcode("");
        setManualCategoryId(null);
        setShowCategoryPicker(false);
        window.setTimeout(() => nameInputRef.current?.focus(), 40);
      } else {
        onClose();
      }
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "No se pudo guardar el producto."
      );
    } finally {
      setSaving(false);
    }
  }

  async function saveVariantsInternal() {
    setError(null);
    const baseClean = cleanProductName(name);
    if (!baseClean) {
      setError("Escribe el nombre base (ej. Galleta Casino o Detergente Ariel).");
      return;
    }

    const activeRows = variantRows.filter(
      (r) =>
        r.flavor.trim() ||
        r.barcode.trim() ||
        r.stockText.trim() ||
        r.priceOverrideText.trim()
    );

    if (activeRows.length === 0) {
      setError("Agrega al menos un sabor o tipo en la lista.");
      return;
    }

    const inputs: ProductInput[] = [];
    const seenBarcodes = new Set<string>();

    for (let i = 0; i < activeRows.length; i++) {
      const row = activeRows[i];
      if (!row.flavor.trim()) {
        setError(`Falta escribir el sabor o tipo en la fila ${i + 1}.`);
        return;
      }

      const rowPrice = row.priceOverrideText.trim()
        ? parseSolesInput(row.priceOverrideText)
        : numericPrice;
      if (!Number.isFinite(rowPrice) || rowPrice < 0) {
        setError(
          `Revisa el precio común o el de la fila “${row.flavor.trim()}”.`
        );
        return;
      }

      const parsedStock = parseStockInput(row.stockText);
      if (Number.isNaN(parsedStock)) {
        setError(`Stock inválido en “${row.flavor.trim()}”.`);
        return;
      }

      const rowCode = cleanBarcode(row.barcode);
      if (rowCode) {
        if (seenBarcodes.has(rowCode)) {
          setError(
            `El código ${rowCode} está repetido en dos filas de este lote.`
          );
          return;
        }
        const existingOwner = findProductByBarcode(existingProducts, rowCode);
        if (existingOwner) {
          setError(
            `El código ${rowCode} ya pertenece a “${existingOwner.name}”.`
          );
          return;
        }
        seenBarcodes.add(rowCode);
      }

      const finalName = buildVariantFinalName(row.flavor);
      const parsedCommonDeposit = bottleDepositText.trim()
        ? parseSolesInput(bottleDepositText)
        : null;
      inputs.push({
        name: finalName,
        brand_or_note: brandOrNote.trim() || null,
        category_id: effectiveCategory?.id ?? null,
        sale_type: saleTypeFromDisplayUnit(displayUnit),
        display_unit: displayUnit,
        display_price: rowPrice,
        price_tiers: [],
        barcode: rowCode || null,
        stock: parsedStock,
        expiration_date: row.expirationDate.trim() || null,
        bottle_deposit:
          parsedCommonDeposit &&
          Number.isFinite(parsedCommonDeposit) &&
          parsedCommonDeposit > 0
            ? parsedCommonDeposit
            : null,
      });
    }

    setSaving(true);
    try {
      if (onSaveMultiple) {
        await onSaveMultiple(inputs);
      } else {
        for (const inp of inputs) {
          await onSave(inp);
        }
      }
      onClose();
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "No se pudieron guardar las variantes."
      );
    } finally {
      setSaving(false);
    }
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (formMode === "variants" && !product) {
      await saveVariantsInternal();
    } else {
      await saveSingleInternal(false);
    }
  }

  async function handleDelete() {
    if (!product || !onDelete) return;
    setSaving(true);
    setError(null);
    try {
      await onDelete(product.id);
      onClose();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "No se pudo quitar el producto."
      );
      setSaving(false);
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/60 p-0 backdrop-blur-[1px] sm:items-center sm:p-4"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="modal-prod-title"
        className="max-h-[94dvh] w-full max-w-lg overflow-y-auto rounded-t-3xl bg-white shadow-2xl sm:rounded-3xl dark:border dark:border-[#243240] dark:bg-[#131C24]"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="sticky top-0 z-10 flex items-center justify-between gap-2 border-b border-[#E8E5DC] bg-white px-5 py-3.5 dark:border-[#243240] dark:bg-[#131C24]">
          <h2
            id="modal-prod-title"
            className="text-lg font-extrabold text-zinc-900 dark:text-slate-100"
          >
            {product ? "Editar producto" : "Agregar producto"}
          </h2>

          <div className="flex items-center gap-1.5">
            {product && onCloneVariant && (
              <button
                type="button"
                onClick={() =>
                  onCloneVariant({
                    baseName: product.name,
                    price: product.display_price,
                    displayUnit: product.display_unit,
                    categoryId: product.category_id,
                  })
                }
                className="inline-flex items-center gap-1 rounded-xl border border-teal-300 bg-teal-50 px-2.5 py-1.5 text-xs font-extrabold text-teal-900 hover:bg-teal-100 dark:border-teal-700 dark:bg-teal-950/70 dark:text-teal-200"
              >
                <CopyPlus className="h-3.5 w-3.5" />
                + Sabores
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              aria-label="Cerrar ventana"
              className="rounded-xl p-2 text-zinc-500 hover:bg-zinc-100 hover:text-zinc-900 dark:text-slate-400 dark:hover:bg-[#1A2631] dark:hover:text-white"
            >
              <X className="h-5 w-5" />
            </button>
          </div>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4 p-5">
          {/* Selector de modo: 1 producto vs varios sabores/tipos */}
          {!product && (
            <div className="grid grid-cols-2 rounded-xl bg-zinc-100 p-1 dark:bg-[#0B1116]">
              <button
                type="button"
                onClick={() => {
                  setFormMode("single");
                  setError(null);
                }}
                className={`inline-flex items-center justify-center gap-1.5 rounded-lg py-2 text-xs font-extrabold transition ${
                  formMode === "single"
                    ? "bg-white text-teal-900 shadow-2xs dark:bg-[#1A2631] dark:text-teal-300"
                    : "text-zinc-600 dark:text-slate-400"
                }`}
              >
                <Plus className="h-3.5 w-3.5" />
                Un producto
              </button>
              <button
                type="button"
                onClick={() => {
                  setFormMode("variants");
                  setError(null);
                }}
                className={`inline-flex items-center justify-center gap-1.5 rounded-lg py-2 text-xs font-extrabold transition ${
                  formMode === "variants"
                    ? "bg-white text-teal-900 shadow-2xs dark:bg-[#1A2631] dark:text-teal-300"
                    : "text-zinc-600 dark:text-slate-400"
                }`}
              >
                <Layers className="h-3.5 w-3.5" />
                Varios sabores / tipos
              </button>
            </div>
          )}

          {savedBanner && (
            <div className="flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-sm font-bold text-emerald-900 dark:border-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-200">
              <CheckCircle2 className="h-4 w-4 shrink-0" />
              <span>{savedBanner}. Escribe el siguiente:</span>
            </div>
          )}

          {/* 1. Nombre (con Title Case automático y detector de similares en vivo) */}
          <div>
            <div className="mb-1.5 flex items-baseline justify-between gap-2">
              <label
                htmlFor="prod-name"
                className="block text-sm font-bold text-zinc-900 dark:text-slate-200"
              >
                {formMode === "variants"
                  ? "Nombre base (sin sabor) *"
                  : "Nombre, marca y presentación *"}
              </label>
              <span className="text-[11px] font-medium text-zinc-500 dark:text-slate-400">
                Mayúscula Inicial auto
              </span>
            </div>
            <input
              ref={nameInputRef}
              id="prod-name"
              type="text"
              required
              autoFocus
              autoCapitalize="words"
              value={name}
              onChange={(e) => setName(e.target.value)}
              onBlur={() => setName((prev) => cleanProductName(prev))}
              placeholder={
                formMode === "variants"
                  ? "Ej. Galleta Casino, Detergente Ariel, Ricocan Lata"
                  : "Ej. Comida Perro Lata, Limón, Pepsi 500 mL"
              }
              className="w-full rounded-xl border border-zinc-300 bg-white px-4 py-3 text-base font-semibold text-zinc-900 placeholder:font-normal placeholder:text-zinc-400 focus:border-teal-600 focus:ring-2 focus:ring-teal-600/20 focus:outline-none dark:border-[#2B3B4B] dark:bg-[#1A2631] dark:text-slate-100 dark:placeholder:text-slate-500 dark:focus:border-teal-400"
            />

            {/* Lista en vivo de productos similares ya registrados */}
            {similarProductsList.length > 0 && (
              <div className="mt-2 rounded-xl border border-amber-300 bg-amber-50/90 p-2.5 dark:border-amber-700/60 dark:bg-amber-950/50">
                <div className="mb-1.5 flex items-center gap-1.5 text-xs font-extrabold text-amber-950 dark:text-amber-200">
                  <AlertTriangle className="h-3.5 w-3.5 shrink-0 text-amber-600 dark:text-amber-400" />
                  <span>
                    Ya registrados parecidos ({similarProductsList.length}):
                  </span>
                </div>
                <div className="max-h-36 space-y-1 overflow-y-auto">
                  {similarProductsList.map((sim) => {
                    const simStock = getStockStatus(sim.stock, sim.sale_type);
                    return (
                      <div
                        key={sim.id}
                        className="flex items-center justify-between gap-2 rounded-lg bg-white/90 px-2.5 py-1.5 dark:bg-[#131C24]"
                      >
                        <div className="min-w-0 flex-1">
                          <p className="truncate text-xs font-bold text-zinc-900 dark:text-slate-100">
                            {sim.name}
                          </p>
                          <div className="flex flex-wrap items-center gap-1.5 text-[11px] font-semibold text-zinc-500 dark:text-slate-400">
                            <span className="tabular-nums text-teal-800 dark:text-teal-300">
                              {formatSoles(sim.display_price)}
                            </span>
                            {sim.barcode && (
                              <span className="inline-flex items-center gap-0.5">
                                <ScanBarcode className="h-3 w-3" />
                                QR
                              </span>
                            )}
                            {simStock && <span>{simStock.label}</span>}
                          </div>
                        </div>
                        {onSwitchToEdit && (
                          <button
                            type="button"
                            onClick={() => onSwitchToEdit(sim)}
                            className="shrink-0 rounded-lg bg-amber-600 px-2 py-1 text-[11px] font-extrabold text-white hover:bg-amber-700"
                          >
                            Editar
                          </button>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>
            )}
          </div>

          {formMode === "variants" && !product ? (
            /* ================= MODO VARIOS SABORES / TIPOS ================= */
            <>
              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label
                    htmlFor="var-measure"
                    className="mb-1 block text-xs font-bold text-zinc-800 dark:text-slate-200"
                  >
                    Peso / medida común
                  </label>
                  <input
                    id="var-measure"
                    type="text"
                    value={variantMeasure}
                    onChange={(e) => setVariantMeasure(e.target.value)}
                    placeholder="Ej. 43g, 700g, 330g"
                    className="w-full rounded-xl border border-zinc-300 bg-white px-3 py-2.5 text-sm font-semibold text-zinc-900 focus:border-teal-600 focus:outline-none dark:border-[#2B3B4B] dark:bg-[#1A2631] dark:text-slate-100"
                  />
                </div>
                <div>
                  <label
                    htmlFor="var-price"
                    className="mb-1 block text-xs font-bold text-zinc-800 dark:text-slate-200"
                  >
                    Precio común (S/) *
                  </label>
                  <div className="relative">
                    <span className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-sm font-extrabold text-zinc-500 dark:text-slate-400">
                      S/
                    </span>
                    <input
                      id="var-price"
                      type="text"
                      inputMode="decimal"
                      value={priceText}
                      onChange={(e) => setPriceText(e.target.value)}
                      placeholder="1.20"
                      className="tabular-nums w-full rounded-xl border border-zinc-300 bg-white py-2.5 pr-3 pl-9 text-sm font-extrabold text-zinc-900 focus:border-teal-600 focus:outline-none dark:border-[#2B3B4B] dark:bg-[#1A2631] dark:text-slate-100"
                    />
                  </div>
                </div>
              </div>

              {/* Generador rápido por comas */}
              <div className="rounded-2xl border border-teal-200 bg-teal-50/45 p-3.5 dark:border-teal-800/60 dark:bg-teal-950/35">
                <label
                  htmlFor="flavor-quick"
                  className="block text-xs font-extrabold text-teal-950 dark:text-teal-200"
                >
                  Agregar varios sabores/tipos rápido (separados por coma)
                </label>
                <div className="mt-1.5 flex gap-2">
                  <input
                    id="flavor-quick"
                    type="text"
                    autoCapitalize="words"
                    value={flavorQuickInput}
                    onChange={(e) => setFlavorQuickInput(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter") {
                        e.preventDefault();
                        handleAddQuickFlavors();
                      }
                    }}
                    placeholder="Ej. Menta, Fresa, Vainilla, Lúcuma"
                    className="min-w-0 flex-1 rounded-xl border border-zinc-300 bg-white px-3 py-2 text-sm font-semibold text-zinc-900 focus:border-teal-600 focus:outline-none dark:border-[#2B3B4B] dark:bg-[#1A2631] dark:text-slate-100"
                  />
                  <button
                    type="button"
                    onClick={handleAddQuickFlavors}
                    className="shrink-0 rounded-xl bg-teal-700 px-3 py-2 text-xs font-extrabold text-white dark:bg-teal-600"
                  >
                    Generar
                  </button>
                </div>
              </div>

              {/* Filas de cada sabor/tipo con código, stock y vencimiento propios */}
              <div className="space-y-2.5">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-extrabold text-zinc-800 dark:text-slate-200">
                    Sabores / Presentaciones ({variantRows.length})
                  </span>
                  <button
                    type="button"
                    onClick={() =>
                      setVariantRows((prev) => [...prev, makeVariantRow("")])
                    }
                    className="inline-flex items-center gap-1 text-xs font-extrabold text-teal-800 hover:underline dark:text-teal-300"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    Agregar fila
                  </button>
                </div>

                {variantRows.map((row, idx) => {
                  const preview = row.flavor.trim()
                    ? buildVariantFinalName(row.flavor)
                    : "";
                  return (
                    <div
                      key={row.id}
                      className="space-y-2 rounded-2xl border border-[#E2DDD0] bg-[#FAFAF7] p-3 dark:border-[#2B3B4B] dark:bg-[#1A2631]"
                    >
                      <div className="flex items-center gap-2">
                        <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-teal-700 text-[11px] font-black text-white dark:bg-teal-600">
                          {idx + 1}
                        </span>
                        <input
                          type="text"
                          autoCapitalize="words"
                          value={row.flavor}
                          onChange={(e) =>
                            updateVariantRow(row.id, "flavor", e.target.value)
                          }
                          onBlur={() =>
                            updateVariantRow(
                              row.id,
                              "flavor",
                              cleanProductName(row.flavor)
                            )
                          }
                          placeholder="Sabor o tipo (ej. Menta, Revitacolor, Pollo)"
                          className="min-w-0 flex-1 rounded-xl border border-zinc-300 bg-white px-3 py-2 text-sm font-bold text-zinc-900 focus:border-teal-600 focus:outline-none dark:border-[#2B3B4B] dark:bg-[#131C24] dark:text-slate-100"
                        />
                        <button
                          type="button"
                          onClick={() => removeVariantRow(row.id)}
                          aria-label="Quitar fila"
                          className="rounded-lg p-1.5 text-zinc-400 hover:bg-red-50 hover:text-red-600 dark:hover:bg-red-950/50"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </div>

                      {preview && (
                        <p className="pl-8 text-[11px] font-semibold text-teal-800 dark:text-teal-300">
                          Se guardará como: <strong>{preview}</strong>
                        </p>
                      )}

                      <div className="grid grid-cols-3 gap-1.5 pl-0 sm:pl-8">
                        <input
                          type="text"
                          inputMode="decimal"
                          value={row.priceOverrideText}
                          onChange={(e) =>
                            updateVariantRow(
                              row.id,
                              "priceOverrideText",
                              e.target.value
                            )
                          }
                          placeholder={
                            priceText ? `S/ ${priceText}` : "Precio"
                          }
                          className="tabular-nums rounded-lg border border-zinc-300 bg-white px-2.5 py-1.5 text-xs font-bold text-zinc-900 placeholder:font-normal focus:border-teal-600 focus:outline-none dark:border-[#2B3B4B] dark:bg-[#131C24] dark:text-slate-100"
                        />
                        <input
                          type="text"
                          inputMode="decimal"
                          value={row.stockText}
                          onChange={(e) =>
                            updateVariantRow(
                              row.id,
                              "stockText",
                              e.target.value
                            )
                          }
                          placeholder="Stock"
                          className="tabular-nums rounded-lg border border-zinc-300 bg-white px-2.5 py-1.5 text-xs font-bold text-zinc-900 placeholder:font-normal focus:border-teal-600 focus:outline-none dark:border-[#2B3B4B] dark:bg-[#131C24] dark:text-slate-100"
                        />
                        <input
                          type="date"
                          value={row.expirationDate}
                          onChange={(e) =>
                            updateVariantRow(
                              row.id,
                              "expirationDate",
                              e.target.value
                            )
                          }
                          aria-label="Fecha de vencimiento"
                          className="rounded-lg border border-zinc-300 bg-white px-1.5 py-1.5 text-[11px] font-semibold text-zinc-900 focus:border-teal-600 focus:outline-none dark:border-[#2B3B4B] dark:bg-[#131C24] dark:text-slate-100"
                        />
                      </div>

                      <div className="flex gap-1.5 pl-0 sm:pl-8">
                        <input
                          type="text"
                          inputMode="numeric"
                          value={row.barcode}
                          onChange={(e) =>
                            updateVariantRow(row.id, "barcode", e.target.value)
                          }
                          placeholder="Código de barras de este sabor"
                          className="tabular-nums min-w-0 flex-1 rounded-lg border border-zinc-300 bg-white px-2.5 py-1.5 text-xs font-semibold text-zinc-900 placeholder:font-normal focus:border-teal-600 focus:outline-none dark:border-[#2B3B4B] dark:bg-[#131C24] dark:text-slate-100"
                        />
                        <button
                          type="button"
                          onClick={() =>
                            setScannerTarget({ variantId: row.id })
                          }
                          className="inline-flex shrink-0 items-center gap-1 rounded-lg bg-teal-700 px-2.5 py-1.5 text-[11px] font-extrabold text-white dark:bg-teal-600"
                        >
                          <ScanBarcode className="h-3.5 w-3.5" />
                          Escanear
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </>
          ) : (
            /* ================= MODO UN PRODUCTO ================= */
            <>
              {/* Precio principal */}
              <div>
                <label
                  htmlFor="prod-price"
                  className="mb-1.5 block text-sm font-bold text-zinc-900 dark:text-slate-200"
                >
                  Precio normal ({UNIT_LABELS[displayUnit].short}) *
                </label>
                <div className="relative">
                  <span className="pointer-events-none absolute top-1/2 left-4 -translate-y-1/2 text-xl font-extrabold text-zinc-500 dark:text-slate-400">
                    S/
                  </span>
                  <input
                    id="prod-price"
                    type="text"
                    inputMode="decimal"
                    required
                    value={priceText}
                    onChange={(e) => setPriceText(e.target.value)}
                    placeholder="0.00"
                    className="tabular-nums w-full rounded-xl border border-zinc-300 bg-white py-3 pr-4 pl-12 text-2xl font-extrabold text-zinc-900 placeholder:text-zinc-300 focus:border-teal-600 focus:ring-2 focus:ring-teal-600/20 focus:outline-none dark:border-[#2B3B4B] dark:bg-[#1A2631] dark:text-slate-100 dark:placeholder:text-slate-600 dark:focus:border-teal-400"
                  />
                </div>
              </div>

              {/* Cómo se vende */}
              <div>
                <span className="mb-1.5 block text-sm font-bold text-zinc-900 dark:text-slate-200">
                  ¿Cómo se vende?
                </span>
                <div className="grid grid-cols-2 gap-2">
                  {UNIT_OPTIONS.map((opt) => {
                    const active = displayUnit === opt.value;
                    return (
                      <button
                        key={opt.value}
                        type="button"
                        onClick={() => setDisplayUnit(opt.value)}
                        className={`rounded-xl border px-3.5 py-2.5 text-left transition ${
                          active
                            ? "border-teal-700 bg-teal-700 text-white shadow-2xs dark:border-teal-500 dark:bg-teal-600"
                            : "border-zinc-300 bg-white text-zinc-800 hover:border-zinc-400 dark:border-[#2B3B4B] dark:bg-[#1A2631] dark:text-slate-200"
                        }`}
                      >
                        <span className="block text-sm font-extrabold">
                          {opt.label}
                        </span>
                        <span
                          className={`mt-0.5 block truncate text-xs ${
                            active
                              ? "text-teal-100"
                              : "text-zinc-500 dark:text-slate-400"
                          }`}
                        >
                          {opt.hint}
                        </span>
                      </button>
                    );
                  })}
                </div>

                {isWeightUnit(displayUnit) && previewPerKg !== null && (
                  <div className="mt-2 rounded-xl border border-amber-200 bg-amber-50 px-3.5 py-2 text-xs font-semibold text-amber-950 dark:border-amber-800/60 dark:bg-amber-950/50 dark:text-amber-200">
                    <span className="tabular-nums">
                      1 kg: <strong>{formatSoles(previewPerKg)}</strong> · ½ kg:{" "}
                      <strong>
                        {formatSoles(calculateWeightPrice(previewPerKg, 500))}
                      </strong>{" "}
                      · ¼ kg:{" "}
                      <strong>
                        {formatSoles(calculateWeightPrice(previewPerKg, 250))}
                      </strong>
                    </span>
                  </div>
                )}
              </div>

              {/* Stock y Fecha de vencimiento */}
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label
                    htmlFor="prod-stock"
                    className="mb-1 flex items-center gap-1 text-xs font-bold text-zinc-800 dark:text-slate-200"
                  >
                    <Boxes className="h-3.5 w-3.5 text-teal-700 dark:text-teal-400" />
                    Stock ({isWeightUnit(displayUnit) ? "kg" : "unid."}){" "}
                    <span className="font-normal text-zinc-500 dark:text-slate-400">
                      (opc.)
                    </span>
                  </label>
                  <input
                    id="prod-stock"
                    type="text"
                    inputMode="decimal"
                    value={stockText}
                    onChange={(e) => setStockText(e.target.value)}
                    placeholder="Vacío = sin control"
                    className="tabular-nums w-full rounded-xl border border-zinc-300 bg-white px-3.5 py-2.5 text-sm font-bold text-zinc-900 placeholder:font-normal placeholder:text-zinc-400 focus:border-teal-600 focus:outline-none dark:border-[#2B3B4B] dark:bg-[#1A2631] dark:text-slate-100"
                  />
                  {!isWeightUnit(displayUnit) && (
                    <div className="mt-1.5 flex gap-1">
                      {[6, 12, 24].map((qty) => (
                        <button
                          key={qty}
                          type="button"
                          onClick={() => addQuickStock(qty)}
                          className="rounded-lg border border-zinc-200 bg-[#FAFAF7] px-2 py-0.5 text-[11px] font-bold text-zinc-700 hover:bg-zinc-100 dark:border-[#2B3B4B] dark:bg-[#1A2631] dark:text-slate-300"
                        >
                          +{qty}
                        </button>
                      ))}
                    </div>
                  )}
                </div>

                <div>
                  <div className="mb-1 flex items-center justify-between">
                    <label
                      htmlFor="prod-exp"
                      className="flex items-center gap-1 text-xs font-bold text-zinc-800 dark:text-slate-200"
                    >
                      <CalendarClock className="h-3.5 w-3.5 text-amber-600 dark:text-amber-400" />
                      Vencimiento{" "}
                      <span className="font-normal text-zinc-500 dark:text-slate-400">
                        (opc.)
                      </span>
                    </label>
                    {expirationDate && (
                      <button
                        type="button"
                        onClick={() => setExpirationDate("")}
                        className="text-[11px] font-bold text-zinc-500 underline dark:text-slate-400"
                      >
                        Limpiar
                      </button>
                    )}
                  </div>
                  <input
                    id="prod-exp"
                    type="date"
                    value={expirationDate}
                    onChange={(e) => setExpirationDate(e.target.value)}
                    className="w-full rounded-xl border border-zinc-300 bg-white px-3 py-2.5 text-sm font-semibold text-zinc-900 focus:border-teal-600 focus:outline-none dark:border-[#2B3B4B] dark:bg-[#1A2631] dark:text-slate-100"
                  />
                </div>
              </div>

              {/* Ofertas por cantidad */}
              <div className="rounded-2xl border border-teal-200 bg-teal-50/45 p-3.5 dark:border-teal-800/60 dark:bg-teal-950/35">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5">
                    <Tag className="h-4 w-4 text-teal-800 dark:text-teal-400" />
                    <span className="text-sm font-extrabold text-zinc-900 dark:text-slate-100">
                      Precios por cantidad / ofertas
                    </span>
                  </div>
                  {!showTiersSection && (
                    <button
                      type="button"
                      onClick={() => addEmptyTier("")}
                      className="rounded-lg bg-teal-700 px-2.5 py-1 text-xs font-extrabold text-white hover:bg-teal-800 dark:bg-teal-600"
                    >
                      + Agregar
                    </button>
                  )}
                </div>
                <p className="mt-0.5 text-xs text-zinc-600 dark:text-slate-400">
                  Ej. en Limón: <strong>7 unid. → S/ 1.00</strong> y{" "}
                  <strong>½ ciento → S/ 5.00</strong>
                </p>

                {showTiersSection && (
                  <div className="mt-3 space-y-2.5">
                    <div className="flex flex-wrap gap-1">
                      {TIER_PRESETS.map((preset) => (
                        <button
                          key={preset}
                          type="button"
                          onClick={() => addEmptyTier(preset)}
                          className="rounded-full border border-teal-300 bg-white px-2.5 py-1 text-[11px] font-bold text-teal-900 hover:bg-teal-100 dark:border-teal-700 dark:bg-[#1A2631] dark:text-teal-300"
                        >
                          + {preset}
                        </button>
                      ))}
                    </div>

                    {tierRows.map((row) => (
                      <div key={row.id} className="flex items-center gap-2">
                        <input
                          type="text"
                          value={row.label}
                          onChange={(e) =>
                            updateTierRow(row.id, "label", e.target.value)
                          }
                          placeholder="Ej. 7 unid. o ½ ciento"
                          className="min-w-0 flex-1 rounded-xl border border-zinc-300 bg-white px-3 py-2 text-sm font-semibold text-zinc-900 placeholder:font-normal focus:border-teal-600 focus:outline-none dark:border-[#2B3B4B] dark:bg-[#1A2631] dark:text-slate-100"
                        />
                        <div className="relative w-28 shrink-0">
                          <span className="pointer-events-none absolute top-1/2 left-2.5 -translate-y-1/2 text-xs font-extrabold text-zinc-500 dark:text-slate-400">
                            S/
                          </span>
                          <input
                            type="text"
                            inputMode="decimal"
                            value={row.priceText}
                            onChange={(e) =>
                              updateTierRow(row.id, "priceText", e.target.value)
                            }
                            placeholder="5.00"
                            className="tabular-nums w-full rounded-xl border border-zinc-300 bg-white py-2 pr-2.5 pl-7 text-sm font-extrabold text-zinc-900 focus:border-teal-600 focus:outline-none dark:border-[#2B3B4B] dark:bg-[#1A2631] dark:text-slate-100"
                          />
                        </div>
                        <button
                          type="button"
                          onClick={() => removeTierRow(row.id)}
                          aria-label="Quitar oferta"
                          className="rounded-lg p-1.5 text-zinc-400 hover:bg-red-50 hover:text-red-600 dark:hover:bg-red-950/50 dark:hover:text-red-400"
                        >
                          <X className="h-4 w-4" />
                        </button>
                      </div>
                    ))}

                    <button
                      type="button"
                      onClick={() => addEmptyTier("")}
                      className="inline-flex items-center gap-1 text-xs font-extrabold text-teal-800 hover:underline dark:text-teal-300"
                    >
                      <Plus className="h-3.5 w-3.5" />
                      Otra presentación u oferta
                    </button>
                  </div>
                )}
              </div>

              {/* Código de barras */}
              <div>
                <label
                  htmlFor="prod-barcode"
                  className="mb-1.5 block text-sm font-bold text-zinc-800 dark:text-slate-200"
                >
                  Código de barras{" "}
                  <span className="font-normal text-zinc-500 dark:text-slate-400">
                    (opcional)
                  </span>
                </label>
                <div className="flex gap-2">
                  <input
                    id="prod-barcode"
                    type="text"
                    inputMode="numeric"
                    value={barcode}
                    onChange={(e) => setBarcode(e.target.value)}
                    placeholder="Ej. 7750182001234"
                    className="tabular-nums min-w-0 flex-1 rounded-xl border border-zinc-300 bg-white px-3.5 py-2.5 text-sm font-semibold text-zinc-900 placeholder:font-normal placeholder:text-zinc-400 focus:border-teal-600 focus:outline-none dark:border-[#2B3B4B] dark:bg-[#1A2631] dark:text-slate-100 dark:placeholder:text-slate-500"
                  />
                  <button
                    type="button"
                    onClick={() => setScannerTarget("single")}
                    className="inline-flex shrink-0 items-center gap-1.5 rounded-xl border border-teal-700 bg-teal-50 px-3.5 py-2.5 text-xs font-extrabold text-teal-900 transition hover:bg-teal-100 active:scale-95 dark:border-teal-500 dark:bg-teal-950/60 dark:text-teal-200 dark:hover:bg-teal-900/70"
                  >
                    <ScanBarcode className="h-4 w-4" />
                    Escanear
                  </button>
                </div>

                {duplicateBarcodeOwner && (
                  <div className="mt-2 flex items-center justify-between gap-2 rounded-xl border border-amber-300 bg-amber-50 px-3 py-2 dark:border-amber-700/60 dark:bg-amber-950/60">
                    <span className="text-xs font-semibold text-amber-950 dark:text-amber-200">
                      Este código ya pertenece a{" "}
                      <strong>{duplicateBarcodeOwner.name}</strong> (
                      {formatSoles(duplicateBarcodeOwner.display_price)})
                    </span>
                    {onSwitchToEdit && (
                      <button
                        type="button"
                        onClick={() => onSwitchToEdit(duplicateBarcodeOwner)}
                        className="shrink-0 rounded-lg bg-amber-600 px-2.5 py-1.5 text-xs font-extrabold text-white"
                      >
                        Editar ese
                      </button>
                    )}
                  </div>
                )}
              </div>
            </>
          )}

          {/* Envase retornable / Garantía de botella */}
          <div className="rounded-2xl border border-sky-200 bg-sky-50/55 p-3.5 dark:border-sky-800/60 dark:bg-sky-950/30">
            <div className="flex items-center gap-1.5">
              <Recycle className="h-4 w-4 text-sky-700 dark:text-sky-400" />
              <span className="text-xs font-extrabold text-sky-950 dark:text-sky-200">
                ¿Lleva envase retornable? (Garantía si no trae botella)
              </span>
            </div>
            <div className="mt-2 flex flex-wrap items-center gap-1.5">
              {[
                { label: "No", value: "" },
                { label: "S/ 1.00 (Vidrio chico)", value: "1" },
                { label: "S/ 2.00 (1 L / 2 L)", value: "2" },
              ].map((opt) => {
                const active =
                  (opt.value === "" && !bottleDepositText.trim()) ||
                  (opt.value !== "" &&
                    parseSolesInput(bottleDepositText) === Number(opt.value));
                return (
                  <button
                    key={opt.label}
                    type="button"
                    onClick={() => setBottleDepositText(opt.value)}
                    className={`rounded-xl border px-2.5 py-1.5 text-xs font-extrabold transition ${
                      active
                        ? "border-sky-700 bg-sky-700 text-white dark:border-sky-500 dark:bg-sky-600"
                        : "border-sky-200 bg-white text-sky-900 hover:bg-sky-100 dark:border-sky-800 dark:bg-[#131C24] dark:text-sky-200"
                    }`}
                  >
                    {opt.label}
                  </button>
                );
              })}
              <div className="relative w-24">
                <span className="pointer-events-none absolute top-1/2 left-2.5 -translate-y-1/2 text-[11px] font-extrabold text-zinc-500 dark:text-slate-400">
                  S/
                </span>
                <input
                  type="text"
                  inputMode="decimal"
                  aria-label="Otro monto de garantía de envase"
                  value={bottleDepositText}
                  onChange={(e) => setBottleDepositText(e.target.value)}
                  placeholder="Otro"
                  className="tabular-nums w-full rounded-xl border border-sky-200 bg-white py-1.5 pr-2 pl-6 text-xs font-extrabold text-zinc-900 focus:border-sky-600 focus:outline-none dark:border-sky-800 dark:bg-[#131C24] dark:text-slate-100"
                />
              </div>
            </div>
          </div>

          {/* Nota adicional */}
          <div>
            <label
              htmlFor="prod-note"
              className="mb-1.5 block text-sm font-bold text-zinc-800 dark:text-slate-200"
            >
              Nota, saco o detalle{" "}
              <span className="font-normal text-zinc-500 dark:text-slate-400">
                (opcional)
              </span>
            </label>
            <input
              id="prod-note"
              type="text"
              value={brandOrNote}
              onChange={(e) => setBrandOrNote(e.target.value)}
              placeholder="Ej. Saco verde, vitrina, sin pepa..."
              className="w-full rounded-xl border border-zinc-300 bg-white px-4 py-2.5 text-sm text-zinc-900 placeholder:text-zinc-400 focus:border-teal-600 focus:outline-none dark:border-[#2B3B4B] dark:bg-[#1A2631] dark:text-slate-100 dark:placeholder:text-slate-500"
            />
          </div>

          {/* Categoría automática + crear nueva categoría inline */}
          <div className="rounded-xl border border-[#E8E5DC] bg-[#FAFAF7] p-3 dark:border-[#243240] dark:bg-[#1A2631]">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-1.5 text-xs font-semibold text-zinc-700 dark:text-slate-300">
                <Sparkles className="h-3.5 w-3.5 text-teal-700 dark:text-teal-400" />
                <span>
                  Categoría {manualCategoryId ? "elegida" : "automática"}:
                </span>
                <strong className="inline-flex items-center gap-1 text-zinc-900 dark:text-white">
                  {effectiveCategory ? (
                    <>
                      <CategoryIcon
                        name={effectiveCategory.name}
                        icon={effectiveCategory.icon}
                        className="h-3.5 w-3.5 text-teal-700 dark:text-teal-400"
                      />
                      {effectiveCategory.name}
                    </>
                  ) : (
                    "Sin categoría"
                  )}
                </strong>
              </div>
              <button
                type="button"
                onClick={() => setShowCategoryPicker((prev) => !prev)}
                className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-xs font-bold text-teal-800 hover:bg-teal-100/60 dark:text-teal-300 dark:hover:bg-teal-950"
              >
                Cambiar
                <ChevronDown
                  className={`h-3.5 w-3.5 transition ${
                    showCategoryPicker ? "rotate-180" : ""
                  }`}
                />
              </button>
            </div>

            {showCategoryPicker && (
              <div className="mt-2.5 space-y-2.5 border-t border-[#E8E5DC] pt-2.5 dark:border-[#2B3B4B]">
                <div className="flex flex-wrap gap-1.5">
                  <button
                    type="button"
                    onClick={() => {
                      setManualCategoryId(null);
                      setShowCategoryPicker(false);
                    }}
                    className={`inline-flex items-center gap-1 rounded-full border px-3 py-1.5 text-xs font-bold ${
                      manualCategoryId === null
                        ? "border-teal-700 bg-teal-700 text-white dark:border-teal-500 dark:bg-teal-600"
                        : "border-zinc-300 bg-white text-zinc-700 dark:border-[#2B3B4B] dark:bg-[#131C24] dark:text-slate-300"
                    }`}
                  >
                    <Sparkles className="h-3 w-3" />
                    Automática
                  </button>
                  {categories.map((cat) => {
                    const selected = manualCategoryId === cat.id;
                    return (
                      <button
                        key={cat.id}
                        type="button"
                        onClick={() => {
                          setManualCategoryId(cat.id);
                          setShowCategoryPicker(false);
                        }}
                        className={`inline-flex items-center gap-1 rounded-full border px-3 py-1.5 text-xs font-bold ${
                          selected
                            ? "border-teal-700 bg-teal-700 text-white dark:border-teal-500 dark:bg-teal-600"
                            : "border-zinc-300 bg-white text-zinc-700 dark:border-[#2B3B4B] dark:bg-[#131C24] dark:text-slate-300"
                        }`}
                      >
                        <CategoryIcon
                          name={cat.name}
                          icon={cat.icon}
                          className="h-3 w-3"
                        />
                        {cat.name}
                      </button>
                    );
                  })}
                </div>

                {/* Crear categoría nueva desde aquí mismo */}
                <div className="flex gap-1.5">
                  <input
                    type="text"
                    autoCapitalize="words"
                    value={newCatName}
                    onChange={(e) => setNewCatName(e.target.value)}
                    placeholder="+ Nueva categoría (ej. Helados)"
                    className="min-w-0 flex-1 rounded-xl border border-zinc-300 bg-white px-3 py-1.5 text-xs font-semibold text-zinc-900 focus:border-teal-600 focus:outline-none dark:border-[#2B3B4B] dark:bg-[#131C24] dark:text-slate-100"
                  />
                  <button
                    type="button"
                    disabled={creatingCat || !newCatName.trim()}
                    onClick={() => void handleInlineCreateCategory()}
                    className="shrink-0 rounded-xl bg-teal-700 px-3 py-1.5 text-xs font-extrabold text-white disabled:opacity-50 dark:bg-teal-600"
                  >
                    {creatingCat ? "..." : "Crear"}
                  </button>
                </div>
              </div>
            )}
          </div>

          {error && (
            <div className="rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-sm font-semibold text-red-700 dark:border-red-800 dark:bg-red-950/60 dark:text-red-300">
              {error}
            </div>
          )}

          <div className="flex flex-col gap-2 pt-1">
            <button
              type="submit"
              disabled={saving}
              className="flex w-full items-center justify-center gap-2 rounded-xl bg-teal-700 py-3.5 text-base font-extrabold text-white shadow-xs transition hover:bg-teal-800 active:scale-[0.99] disabled:opacity-60 dark:bg-teal-600 dark:hover:bg-teal-500"
            >
              {saving && <Loader2 className="h-5 w-5 animate-spin" />}
              {product
                ? "Guardar cambios"
                : formMode === "variants"
                  ? `Guardar ${
                      variantRows.filter((r) => r.flavor.trim()).length || ""
                    } sabores / tipos`
                  : "Guardar producto"}
            </button>

            {!product && formMode === "single" && (
              <button
                type="button"
                disabled={saving}
                onClick={() => void saveSingleInternal(true)}
                className="flex w-full items-center justify-center gap-1.5 rounded-xl border border-teal-700 bg-teal-50 py-3 text-sm font-extrabold text-teal-900 transition hover:bg-teal-100 disabled:opacity-60 dark:border-teal-500/60 dark:bg-teal-950/60 dark:text-teal-300"
              >
                <Plus className="h-4 w-4" />
                Guardar y agregar otro seguido
              </button>
            )}

            {product && onDelete && (
              <div className="pt-1">
                {!confirmDelete ? (
                  <button
                    type="button"
                    onClick={() => setConfirmDelete(true)}
                    className="flex w-full items-center justify-center gap-1.5 rounded-xl py-2.5 text-sm font-bold text-red-600 hover:bg-red-50 dark:text-red-400 dark:hover:bg-red-950/50"
                  >
                    <Trash2 className="h-4 w-4" />
                    Eliminar producto
                  </button>
                ) : (
                  <div className="flex items-center gap-2 rounded-xl border border-red-200 bg-red-50 p-3 dark:border-red-800 dark:bg-red-950/60">
                    <span className="flex-1 text-xs font-bold text-red-900 dark:text-red-200">
                      ¿Eliminar “{product.name}”?
                    </span>
                    <button
                      type="button"
                      onClick={() => setConfirmDelete(false)}
                      className="rounded-lg bg-white px-3 py-1.5 text-xs font-bold text-zinc-700 dark:bg-[#1A2631] dark:text-slate-200"
                    >
                      Cancelar
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleDelete()}
                      disabled={saving}
                      className="rounded-lg bg-red-600 px-3 py-1.5 text-xs font-bold text-white"
                    >
                      Sí, eliminar
                    </button>
                  </div>
                )}
              </div>
            )}
          </div>
        </form>

        {scannerTarget !== null && (
          <BarcodeScannerModal
            mode="pick"
            onClose={() => setScannerTarget(null)}
            onPickBarcode={(scanned) => {
              if (scannerTarget === "single") {
                setBarcode(scanned);
              } else {
                updateVariantRow(scannerTarget.variantId, "barcode", scanned);
              }
              setScannerTarget(null);
            }}
          />
        )}
      </div>
    </div>
  );
}
