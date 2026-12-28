"use client";

import React, { useMemo, useRef, useState } from "react";
import {
  AlertTriangle,
  CheckCircle2,
  ChevronDown,
  Loader2,
  Plus,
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
  isWeightUnit,
  parseSolesInput,
  saleTypeFromDisplayUnit,
} from "@/lib/pricing";
import {
  detectCategoryForProduct,
  findSimilarProduct,
} from "@/lib/categoryDetector";
import { cleanBarcode, findProductByBarcode } from "@/lib/barcodeScanner";
import { CategoryIcon } from "@/components/CategoryIcon";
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

interface ProductFormModalProps {
  product?: Product | null;
  categories: Category[];
  existingProducts: Product[];
  defaultName?: string;
  defaultBarcode?: string;
  onClose: () => void;
  onSwitchToEdit?: (existing: Product) => void;
  onSave: (input: ProductInput, existingId?: string) => Promise<void>;
  onDelete?: (id: string) => Promise<void>;
}

export function ProductFormModal({
  product,
  categories,
  existingProducts,
  defaultName = "",
  defaultBarcode = "",
  onClose,
  onSwitchToEdit,
  onSave,
  onDelete,
}: ProductFormModalProps) {
  const nameInputRef = useRef<HTMLInputElement | null>(null);
  const [name, setName] = useState(product?.name ?? defaultName);
  const [brandOrNote, setBrandOrNote] = useState(product?.brand_or_note ?? "");
  const [displayUnit, setDisplayUnit] = useState<DisplayUnit>(
    product?.display_unit &&
      product.display_unit !== "100g" &&
      product.display_unit !== "pack"
      ? product.display_unit
      : "unit"
  );
  const [priceText, setPriceText] = useState(
    product ? String(product.display_price) : ""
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
    product?.category_id ?? null
  );
  const [showCategoryPicker, setShowCategoryPicker] = useState(false);
  const [barcode, setBarcode] = useState(product?.barcode ?? defaultBarcode);
  const [showBarcodePicker, setShowBarcodePicker] = useState(false);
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

  const similarExisting = useMemo(
    () => findSimilarProduct(name, brandOrNote, existingProducts, product?.id),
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

  async function saveInternal(keepOpenForNext: boolean) {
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

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    await saveInternal(false);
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
        className="max-h-[93dvh] w-full max-w-md overflow-y-auto rounded-t-3xl bg-white shadow-2xl sm:rounded-3xl dark:border dark:border-[#243240] dark:bg-[#131C24]"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="sticky top-0 z-10 flex items-center justify-between border-b border-[#E8E5DC] bg-white px-5 py-4 dark:border-[#243240] dark:bg-[#131C24]">
          <h2
            id="modal-prod-title"
            className="text-lg font-extrabold text-zinc-900 dark:text-slate-100"
          >
            {product ? "Editar producto" : "Agregar producto"}
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar ventana"
            className="rounded-xl p-2 text-zinc-500 hover:bg-zinc-100 hover:text-zinc-900 dark:text-slate-400 dark:hover:bg-[#1A2631] dark:hover:text-white"
          >
            <X className="h-6 w-6" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4 p-5">
          {savedBanner && (
            <div className="flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-sm font-bold text-emerald-900 dark:border-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-200">
              <CheckCircle2 className="h-4 w-4 shrink-0" />
              <span>{savedBanner}. Escribe el siguiente:</span>
            </div>
          )}

          {/* 1. Nombre */}
          <div>
            <label
              htmlFor="prod-name"
              className="mb-1.5 block text-sm font-bold text-zinc-900 dark:text-slate-200"
            >
              Nombre, marca y presentación *
            </label>
            <input
              ref={nameInputRef}
              id="prod-name"
              type="text"
              required
              autoFocus
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Ej. Hot Dog Razzeto x3, Limón, Pepsi 500 mL"
              className="w-full rounded-xl border border-zinc-300 bg-white px-4 py-3 text-base font-semibold text-zinc-900 placeholder:font-normal placeholder:text-zinc-400 focus:border-teal-600 focus:ring-2 focus:ring-teal-600/20 focus:outline-none dark:border-[#2B3B4B] dark:bg-[#1A2631] dark:text-slate-100 dark:placeholder:text-slate-500 dark:focus:border-teal-400"
            />

            {similarExisting && (
              <div className="mt-2 flex items-center justify-between gap-2 rounded-xl border border-amber-300 bg-amber-50 px-3 py-2 dark:border-amber-700/60 dark:bg-amber-950/60">
                <div className="flex items-start gap-2 text-xs text-amber-950 dark:text-amber-200">
                  <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600 dark:text-amber-400" />
                  <span>
                    Ya existe <strong>{similarExisting.name}</strong>
                    {similarExisting.brand_or_note
                      ? ` (${similarExisting.brand_or_note})`
                      : ""}{" "}
                    a{" "}
                    <strong>
                      {formatSoles(similarExisting.display_price)}
                    </strong>
                  </span>
                </div>
                {onSwitchToEdit && (
                  <button
                    type="button"
                    onClick={() => onSwitchToEdit(similarExisting)}
                    className="shrink-0 rounded-lg bg-amber-600 px-2.5 py-1.5 text-xs font-extrabold text-white"
                  >
                    Editar ese
                  </button>
                )}
              </div>
            )}
          </div>

          {/* 2. Precio principal */}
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

          {/* 3. Ofertas o precios especiales por cantidad */}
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

          {/* 4. Nota adicional / sabores */}
          <div>
            <label
              htmlFor="prod-note"
              className="mb-1.5 block text-sm font-bold text-zinc-800 dark:text-slate-200"
            >
              Nota, saco o sabores del mismo precio{" "}
              <span className="font-normal text-zinc-500 dark:text-slate-400">
                (opcional)
              </span>
            </label>
            <input
              id="prod-note"
              type="text"
              value={brandOrNote}
              onChange={(e) => setBrandOrNote(e.target.value)}
              placeholder="Ej. Saco verde, varios sabores, de pollo..."
              className="w-full rounded-xl border border-zinc-300 bg-white px-4 py-2.5 text-base text-zinc-900 placeholder:text-zinc-400 focus:border-teal-600 focus:ring-2 focus:ring-teal-600/20 focus:outline-none dark:border-[#2B3B4B] dark:bg-[#1A2631] dark:text-slate-100 dark:placeholder:text-slate-500"
            />
          </div>

          {/* 5. Categoría automática con íconos SVG */}
          {categories.length > 0 && (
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
                <div className="mt-2.5 flex flex-wrap gap-1.5 border-t border-[#E8E5DC] pt-2.5 dark:border-[#2B3B4B]">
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
                        <CategoryIcon name={cat.name} className="h-3 w-3" />
                        {cat.name}
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {/* Código de barras con botón de cámara */}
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
                onClick={() => setShowBarcodePicker(true)}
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
              {product ? "Guardar cambios" : "Guardar producto"}
            </button>

            {!product && (
              <button
                type="button"
                disabled={saving}
                onClick={() => void saveInternal(true)}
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

        {showBarcodePicker && (
          <BarcodeScannerModal
            mode="pick"
            onClose={() => setShowBarcodePicker(false)}
            onPickBarcode={(scanned) => {
              setBarcode(scanned);
              setShowBarcodePicker(false);
            }}
          />
        )}
      </div>
    </div>
  );
}
