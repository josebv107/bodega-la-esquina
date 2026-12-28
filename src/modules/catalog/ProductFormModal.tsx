"use client";

import React, { useMemo, useState } from "react";
import { Loader2, Trash2, X } from "lucide-react";
import {
  UNIT_LABELS,
  calculatePricePerKg,
  calculateWeightPrice,
  formatSoles,
  isWeightUnit,
  saleTypeFromDisplayUnit,
} from "@/lib/pricing";
import type { Category, DisplayUnit, Product, ProductInput } from "@/types/database";

const UNIT_OPTIONS: { value: DisplayUnit; label: string; hint: string }[] = [
  { value: "unit", label: "Unidad", hint: "Gaseosa, lata, galleta" },
  { value: "kg", label: "1 Kilo", hint: "Azúcar, arroz, papa" },
  { value: "quarter_kg", label: "¼ Kilo", hint: "Aceitunas, queso" },
  { value: "half_kg", label: "½ Kilo", hint: "Menestras, fideos" },
  { value: "100g", label: "100 g", hint: "Embutidos, especias" },
  { value: "pack", label: "Paquete", hint: "Docena, six-pack" },
];

interface ProductFormModalProps {
  product?: Product | null;
  categories: Category[];
  defaultName?: string;
  onClose: () => void;
  onSave: (input: ProductInput, existingId?: string) => Promise<void>;
  onDelete?: (id: string) => Promise<void>;
}

export function ProductFormModal({
  product,
  categories,
  defaultName = "",
  onClose,
  onSave,
  onDelete,
}: ProductFormModalProps) {
  const [name, setName] = useState(product?.name ?? defaultName);
  const [brandOrNote, setBrandOrNote] = useState(product?.brand_or_note ?? "");
  const [displayUnit, setDisplayUnit] = useState<DisplayUnit>(
    product?.display_unit ?? "unit"
  );
  const [priceText, setPriceText] = useState(
    product ? String(product.display_price) : ""
  );
  const [categoryId, setCategoryId] = useState<string>(
    product?.category_id ?? categories[0]?.id ?? ""
  );
  const [barcode, setBarcode] = useState(product?.barcode ?? "");
  const [saving, setSaving] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const numericPrice = parseFloat(priceText.replace(",", "."));
  const previewPerKg = useMemo(() => {
    if (!Number.isFinite(numericPrice) || numericPrice <= 0) return null;
    return calculatePricePerKg(numericPrice, displayUnit);
  }, [numericPrice, displayUnit]);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);

    if (!name.trim()) {
      setError("Escribe el nombre del producto.");
      return;
    }
    if (!Number.isFinite(numericPrice) || numericPrice < 0) {
      setError("Ingresa un precio válido en soles (ej. 4.50).");
      return;
    }

    setSaving(true);
    try {
      await onSave(
        {
          name: name.trim(),
          brand_or_note: brandOrNote.trim() || null,
          category_id: categoryId || null,
          sale_type: saleTypeFromDisplayUnit(displayUnit),
          display_unit: displayUnit,
          display_price: Math.round(numericPrice * 100) / 100,
          barcode: barcode.trim() || null,
        },
        product?.id
      );
      onClose();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "No se pudo guardar el producto."
      );
    } finally {
      setSaving(false);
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
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/50 p-0 backdrop-blur-[1px] sm:items-center sm:p-4"
      onClick={onClose}
    >
      <div
        className="max-h-[92dvh] w-full max-w-md overflow-y-auto rounded-t-3xl bg-white shadow-2xl sm:rounded-3xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="sticky top-0 z-10 flex items-center justify-between border-b border-[#E8E5DC] bg-white px-5 py-4">
          <h2 className="text-lg font-extrabold text-zinc-900">
            {product ? "Editar producto" : "Nuevo producto"}
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar"
            className="rounded-xl p-2 text-zinc-500 hover:bg-zinc-100 hover:text-zinc-900"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4 p-5">
          {/* Nombre */}
          <div>
            <label
              htmlFor="prod-name"
              className="mb-1.5 block text-sm font-bold text-zinc-800"
            >
              Nombre del producto *
            </label>
            <input
              id="prod-name"
              type="text"
              required
              autoFocus
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Ej. Arroz Extra, Aceitunas, Azúcar rubia"
              className="w-full rounded-xl border border-zinc-300 px-4 py-3 text-base font-medium text-zinc-900 placeholder:text-zinc-400 focus:border-teal-600 focus:ring-2 focus:ring-teal-600/20 focus:outline-none"
            />
          </div>

          {/* Unidad de venta */}
          <div>
            <span className="mb-1.5 block text-sm font-bold text-zinc-800">
              ¿Cómo te sabes el precio? *
            </span>
            <div className="grid grid-cols-3 gap-2">
              {UNIT_OPTIONS.map((opt) => {
                const active = displayUnit === opt.value;
                return (
                  <button
                    key={opt.value}
                    type="button"
                    onClick={() => setDisplayUnit(opt.value)}
                    className={`rounded-xl border px-2.5 py-2.5 text-left transition ${
                      active
                        ? "border-teal-700 bg-teal-50 text-teal-900 ring-1 ring-teal-700"
                        : "border-zinc-200 bg-white text-zinc-700 hover:border-zinc-300"
                    }`}
                  >
                    <span className="block text-sm font-extrabold">
                      {opt.label}
                    </span>
                    <span className="mt-0.5 block truncate text-[11px] text-zinc-500">
                      {opt.hint}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Precio */}
          <div>
            <label
              htmlFor="prod-price"
              className="mb-1.5 block text-sm font-bold text-zinc-800"
            >
              Precio ({UNIT_LABELS[displayUnit].short}) *
            </label>
            <div className="relative">
              <span className="pointer-events-none absolute top-1/2 left-4 -translate-y-1/2 text-lg font-extrabold text-zinc-500">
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

            {isWeightUnit(displayUnit) && previewPerKg !== null && (
              <div className="mt-2 rounded-xl border border-amber-200 bg-amber-50 px-3.5 py-2 text-xs font-medium text-amber-950">
                <span className="font-bold">Conversión automática: </span>
                <span className="tabular-nums">
                  1 kg: {formatSoles(previewPerKg)} · ½ kg:{" "}
                  {formatSoles(calculateWeightPrice(previewPerKg, 500))} · ¼ kg:{" "}
                  {formatSoles(calculateWeightPrice(previewPerKg, 250))} · 100g:{" "}
                  {formatSoles(calculateWeightPrice(previewPerKg, 100))}
                </span>
              </div>
            )}
          </div>

          {/* Marca / saco / nota */}
          <div>
            <label
              htmlFor="prod-note"
              className="mb-1.5 block text-sm font-bold text-zinc-800"
            >
              Marca, saco o nota{" "}
              <span className="font-normal text-zinc-400">(opcional)</span>
            </label>
            <input
              id="prod-note"
              type="text"
              value={brandOrNote}
              onChange={(e) => setBrandOrNote(e.target.value)}
              placeholder="Ej. Saco rojo Costeño, el de la vitrina..."
              className="w-full rounded-xl border border-zinc-300 px-4 py-2.5 text-base text-zinc-900 placeholder:text-zinc-400 focus:border-teal-600 focus:ring-2 focus:ring-teal-600/20 focus:outline-none"
            />
          </div>

          {/* Categoría */}
          {categories.length > 0 && (
            <div>
              <span className="mb-1.5 block text-sm font-bold text-zinc-800">
                Categoría
              </span>
              <div className="flex flex-wrap gap-1.5">
                {categories.map((cat) => {
                  const selected = categoryId === cat.id;
                  return (
                    <button
                      key={cat.id}
                      type="button"
                      onClick={() => setCategoryId(cat.id)}
                      className={`rounded-full border px-3 py-1.5 text-xs font-bold transition ${
                        selected
                          ? "border-teal-700 bg-teal-700 text-white"
                          : "border-zinc-200 bg-[#FAFAF7] text-zinc-700 hover:border-zinc-300"
                      }`}
                    >
                      {cat.icon} {cat.name}
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* Código de barras (preparado para futuro escáner) */}
          <div>
            <label
              htmlFor="prod-barcode"
              className="mb-1.5 block text-xs font-bold text-zinc-600"
            >
              Código de barras / QR{" "}
              <span className="font-normal text-zinc-400">
                (opcional, listo para escáner futuro)
              </span>
            </label>
            <input
              id="prod-barcode"
              type="text"
              value={barcode}
              onChange={(e) => setBarcode(e.target.value)}
              placeholder="Ej. 7750182001234"
              className="w-full rounded-xl border border-zinc-200 bg-[#FAFAF7] px-3.5 py-2 text-sm text-zinc-900 placeholder:text-zinc-400 focus:border-teal-600 focus:bg-white focus:outline-none"
            />
          </div>

          {error && (
            <div className="rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-sm font-medium text-red-700">
              {error}
            </div>
          )}

          <div className="flex flex-col gap-2 pt-2">
            <button
              type="submit"
              disabled={saving}
              className="flex w-full items-center justify-center gap-2 rounded-xl bg-teal-700 py-3.5 text-base font-bold text-white shadow-xs transition hover:bg-teal-800 active:scale-[0.99] disabled:opacity-60"
            >
              {saving && <Loader2 className="h-5 w-5 animate-spin" />}
              {product ? "Guardar cambios" : "Guardar producto"}
            </button>

            {product && onDelete && (
              <div className="pt-1">
                {!confirmDelete ? (
                  <button
                    type="button"
                    onClick={() => setConfirmDelete(true)}
                    className="flex w-full items-center justify-center gap-1.5 rounded-xl py-2.5 text-sm font-bold text-red-600 hover:bg-red-50"
                  >
                    <Trash2 className="h-4 w-4" />
                    Quitar producto del catálogo
                  </button>
                ) : (
                  <div className="flex items-center gap-2 rounded-xl border border-red-200 bg-red-50 p-2.5">
                    <span className="flex-1 text-xs font-semibold text-red-800">
                      ¿Quitar “{product.name}”?
                    </span>
                    <button
                      type="button"
                      onClick={() => setConfirmDelete(false)}
                      className="rounded-lg bg-white px-3 py-1.5 text-xs font-bold text-zinc-700"
                    >
                      No
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleDelete()}
                      disabled={saving}
                      className="rounded-lg bg-red-600 px-3 py-1.5 text-xs font-bold text-white"
                    >
                      Sí, quitar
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
