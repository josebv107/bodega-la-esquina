"use client";

import React, { useMemo, useRef, useState } from "react";
import {
  AlertTriangle,
  ChevronDown,
  Loader2,
  Plus,
  Sparkles,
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
import type {
  Category,
  DisplayUnit,
  Product,
  ProductInput,
} from "@/types/database";

const UNIT_OPTIONS: { value: DisplayUnit; label: string; hint: string }[] = [
  { value: "unit", label: "Unidad", hint: "Botella, lata, bolsa" },
  { value: "kg", label: "1 Kilo", hint: "Fruta, arroz, azúcar" },
  { value: "quarter_kg", label: "¼ Kilo", hint: "Aceituna, queso" },
  { value: "half_kg", label: "½ Kilo", hint: "Menestra, fideo" },
  { value: "100g", label: "100 g", hint: "Jamonada, maní" },
  { value: "pack", label: "Paquete", hint: "Six-pack, tira" },
];

interface ProductFormModalProps {
  product?: Product | null;
  categories: Category[];
  existingProducts: Product[];
  defaultName?: string;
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
  onClose,
  onSwitchToEdit,
  onSave,
  onDelete,
}: ProductFormModalProps) {
  const nameInputRef = useRef<HTMLInputElement | null>(null);
  const [name, setName] = useState(product?.name ?? defaultName);
  const [brandOrNote, setBrandOrNote] = useState(product?.brand_or_note ?? "");
  const [displayUnit, setDisplayUnit] = useState<DisplayUnit>(
    product?.display_unit ?? "unit"
  );
  const [priceText, setPriceText] = useState(
    product ? String(product.display_price) : ""
  );
  const [manualCategoryId, setManualCategoryId] = useState<string | null>(
    product?.category_id ?? null
  );
  const [showCategoryPicker, setShowCategoryPicker] = useState(false);
  const [showAdvanced, setShowAdvanced] = useState(Boolean(product?.barcode));
  const [barcode, setBarcode] = useState(product?.barcode ?? "");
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
      return categories.find((c) => c.id === manualCategoryId) ?? autoDetected.category;
    }
    return autoDetected.category;
  }, [manualCategoryId, categories, autoDetected.category]);

  const similarExisting = useMemo(
    () => findSimilarProduct(name, existingProducts, product?.id),
    [name, existingProducts, product?.id]
  );

  const numericPrice = useMemo(() => parseSolesInput(priceText), [priceText]);

  const previewPerKg = useMemo(() => {
    if (!Number.isFinite(numericPrice) || numericPrice <= 0) return null;
    return calculatePricePerKg(numericPrice, displayUnit);
  }, [numericPrice, displayUnit]);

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
          barcode: barcode.trim() || null,
        },
        product?.id
      );

      if (keepOpenForNext && !product) {
        setSavedBanner(`Guardado: ${cleanedName} (${formatSoles(numericPrice)})`);
        setName("");
        setBrandOrNote("");
        setPriceText("");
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
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/55 p-0 backdrop-blur-[1px] sm:items-center sm:p-4"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="modal-prod-title"
        className="max-h-[93dvh] w-full max-w-md overflow-y-auto rounded-t-3xl bg-white shadow-2xl sm:rounded-3xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="sticky top-0 z-10 flex items-center justify-between border-b border-[#E8E5DC] bg-white px-5 py-4">
          <h2 id="modal-prod-title" className="text-lg font-extrabold text-zinc-900">
            {product ? "Editar producto" : "Agregar producto"}
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar ventana"
            className="rounded-xl p-2 text-zinc-500 hover:bg-zinc-100 hover:text-zinc-900"
          >
            <X className="h-6 w-6" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4 p-5">
          {savedBanner && (
            <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-sm font-bold text-emerald-900">
              ✓ {savedBanner}. Escribe el siguiente:
            </div>
          )}

          {/* 1. Nombre */}
          <div>
            <label
              htmlFor="prod-name"
              className="mb-1.5 block text-sm font-bold text-zinc-900"
            >
              Nombre (y tamaño si aplica) *
            </label>
            <input
              ref={nameInputRef}
              id="prod-name"
              type="text"
              required
              autoFocus
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Ej. Pepsi 500 mL, Durazno, Arroz"
              className="w-full rounded-xl border border-zinc-300 px-4 py-3 text-base font-semibold text-zinc-900 placeholder:font-normal placeholder:text-zinc-400 focus:border-teal-600 focus:ring-2 focus:ring-teal-600/20 focus:outline-none"
            />

            {/* Aviso inteligente si ya existe para evitar duplicados */}
            {similarExisting && (
              <div className="mt-2 flex items-center justify-between gap-2 rounded-xl border border-amber-300 bg-amber-50 px-3 py-2">
                <div className="flex items-start gap-2 text-xs text-amber-950">
                  <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
                  <span>
                    Ya existe <strong>{similarExisting.name}</strong> a{" "}
                    <strong>{formatSoles(similarExisting.display_price)}</strong>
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

          {/* 2. Precio y Unidad */}
          <div>
            <label
              htmlFor="prod-price"
              className="mb-1.5 block text-sm font-bold text-zinc-900"
            >
              Precio en Soles ({UNIT_LABELS[displayUnit].short}) *
            </label>
            <div className="relative">
              <span className="pointer-events-none absolute top-1/2 left-4 -translate-y-1/2 text-xl font-extrabold text-zinc-500">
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
                className="tabular-nums w-full rounded-xl border border-zinc-300 py-3 pr-4 pl-12 text-2xl font-extrabold text-zinc-900 placeholder:text-zinc-300 focus:border-teal-600 focus:ring-2 focus:ring-teal-600/20 focus:outline-none"
              />
            </div>
          </div>

          <div>
            <span className="mb-1.5 block text-sm font-bold text-zinc-900">
              ¿Cómo se vende?
            </span>
            <div className="grid grid-cols-3 gap-2">
              {UNIT_OPTIONS.map((opt) => {
                const active = displayUnit === opt.value;
                return (
                  <button
                    key={opt.value}
                    type="button"
                    onClick={() => setDisplayUnit(opt.value)}
                    className={`rounded-xl border px-3 py-2.5 text-left transition ${
                      active
                        ? "border-teal-700 bg-teal-700 text-white shadow-2xs"
                        : "border-zinc-300 bg-white text-zinc-800 hover:border-zinc-400"
                    }`}
                  >
                    <span className="block text-sm font-extrabold">
                      {opt.label}
                    </span>
                    <span
                      className={`mt-0.5 block truncate text-[11px] ${
                        active ? "text-teal-100" : "text-zinc-500"
                      }`}
                    >
                      {opt.hint}
                    </span>
                  </button>
                );
              })}
            </div>

            {isWeightUnit(displayUnit) && previewPerKg !== null && (
              <div className="mt-2 rounded-xl border border-amber-200 bg-amber-50 px-3.5 py-2 text-xs font-semibold text-amber-950">
                <span className="tabular-nums">
                  1 kg: <strong>{formatSoles(previewPerKg)}</strong> · ½ kg:{" "}
                  <strong>
                    {formatSoles(calculateWeightPrice(previewPerKg, 500))}
                  </strong>{" "}
                  · ¼ kg:{" "}
                  <strong>
                    {formatSoles(calculateWeightPrice(previewPerKg, 250))}
                  </strong>{" "}
                  · 100g:{" "}
                  <strong>
                    {formatSoles(calculateWeightPrice(previewPerKg, 100))}
                  </strong>
                </span>
              </div>
            )}
          </div>

          {/* 3. Marca / saco / nota (opcional) */}
          <div>
            <label
              htmlFor="prod-note"
              className="mb-1.5 block text-sm font-bold text-zinc-800"
            >
              Marca, saco o sabores{" "}
              <span className="font-normal text-zinc-500">(opcional)</span>
            </label>
            <input
              id="prod-note"
              type="text"
              value={brandOrNote}
              onChange={(e) => setBrandOrNote(e.target.value)}
              placeholder="Ej. Saco verde, Costeño, varios sabores..."
              className="w-full rounded-xl border border-zinc-300 px-4 py-2.5 text-base text-zinc-900 placeholder:text-zinc-400 focus:border-teal-600 focus:ring-2 focus:ring-teal-600/20 focus:outline-none"
            />
          </div>

          {/* 4. Categoría DETECTADA AUTOMÁTICAMENTE (no estorba, cambiable en 1 toque) */}
          {categories.length > 0 && (
            <div className="rounded-xl border border-[#E8E5DC] bg-[#FAFAF7] p-3">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-1.5 text-xs font-semibold text-zinc-700">
                  <Sparkles className="h-3.5 w-3.5 text-teal-700" />
                  <span>Categoría {manualCategoryId ? "elegida" : "automática"}:</span>
                  <strong className="text-zinc-900">
                    {effectiveCategory
                      ? `${effectiveCategory.icon} ${effectiveCategory.name}`
                      : "Sin categoría"}
                  </strong>
                </div>
                <button
                  type="button"
                  onClick={() => setShowCategoryPicker((prev) => !prev)}
                  className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-xs font-bold text-teal-800 hover:bg-teal-100/60"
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
                <div className="mt-2.5 flex flex-wrap gap-1.5 border-t border-[#E8E5DC] pt-2.5">
                  <button
                    type="button"
                    onClick={() => {
                      setManualCategoryId(null);
                      setShowCategoryPicker(false);
                    }}
                    className={`rounded-full border px-3 py-1.5 text-xs font-bold ${
                      manualCategoryId === null
                        ? "border-teal-700 bg-teal-700 text-white"
                        : "border-zinc-300 bg-white text-zinc-700"
                    }`}
                  >
                    ✨ Automática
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
                        className={`rounded-full border px-3 py-1.5 text-xs font-bold ${
                          selected
                            ? "border-teal-700 bg-teal-700 text-white"
                            : "border-zinc-300 bg-white text-zinc-700"
                        }`}
                      >
                        {cat.icon} {cat.name}
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {/* Código de barras colapsado para no recargar el formulario */}
          <div>
            {!showAdvanced ? (
              <button
                type="button"
                onClick={() => setShowAdvanced(true)}
                className="text-xs font-bold text-zinc-500 underline-offset-2 hover:text-zinc-800 hover:underline"
              >
                + Agregar código de barras (opcional)
              </button>
            ) : (
              <div>
                <label
                  htmlFor="prod-barcode"
                  className="mb-1 block text-xs font-bold text-zinc-700"
                >
                  Código de barras / QR (opcional)
                </label>
                <input
                  id="prod-barcode"
                  type="text"
                  value={barcode}
                  onChange={(e) => setBarcode(e.target.value)}
                  placeholder="Ej. 7750182001234"
                  className="w-full rounded-xl border border-zinc-300 px-3.5 py-2 text-sm text-zinc-900 focus:border-teal-600 focus:outline-none"
                />
              </div>
            )}
          </div>

          {error && (
            <div className="rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-sm font-semibold text-red-700">
              {error}
            </div>
          )}

          <div className="flex flex-col gap-2 pt-1">
            <button
              type="submit"
              disabled={saving}
              className="flex w-full items-center justify-center gap-2 rounded-xl bg-teal-700 py-3.5 text-base font-extrabold text-white shadow-xs transition hover:bg-teal-800 active:scale-[0.99] disabled:opacity-60"
            >
              {saving && <Loader2 className="h-5 w-5 animate-spin" />}
              {product ? "Guardar cambios" : "Guardar producto"}
            </button>

            {!product && (
              <button
                type="button"
                disabled={saving}
                onClick={() => void saveInternal(true)}
                className="flex w-full items-center justify-center gap-1.5 rounded-xl border border-teal-700 bg-teal-50 py-3 text-sm font-extrabold text-teal-900 transition hover:bg-teal-100 disabled:opacity-60"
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
                    className="flex w-full items-center justify-center gap-1.5 rounded-xl py-2.5 text-sm font-bold text-red-600 hover:bg-red-50"
                  >
                    <Trash2 className="h-4 w-4" />
                    Eliminar producto
                  </button>
                ) : (
                  <div className="flex items-center gap-2 rounded-xl border border-red-200 bg-red-50 p-3">
                    <span className="flex-1 text-xs font-bold text-red-900">
                      ¿Eliminar “{product.name}”?
                    </span>
                    <button
                      type="button"
                      onClick={() => setConfirmDelete(false)}
                      className="rounded-lg bg-white px-3 py-1.5 text-xs font-bold text-zinc-700"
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
      </div>
    </div>
  );
}
