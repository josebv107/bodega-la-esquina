"use client";

import React, { useMemo, useState } from "react";
import { Pencil, Scale, ShoppingBasket, X } from "lucide-react";
import {
  SOLES_PRESETS,
  UNIT_LABELS,
  WEIGHT_PRESET_GRAMS,
  calculateGramsForAmount,
  calculateWeightPrice,
  formatSoles,
  formatWeight,
  getEffectivePricePerKg,
  getWeightReferenceTable,
} from "@/lib/pricing";
import type { Product } from "@/types/database";

interface WeightCalculatorModalProps {
  product: Product;
  onClose: () => void;
  onAddToCart: (grams: number, explicitAmount?: number) => void;
  onEditProduct: () => void;
}

export function WeightCalculatorModal({
  product,
  onClose,
  onAddToCart,
  onEditProduct,
}: WeightCalculatorModalProps) {
  const pricePerKg = useMemo(() => getEffectivePricePerKg(product), [product]);
  const referenceRows = useMemo(
    () => getWeightReferenceTable(pricePerKg),
    [pricePerKg]
  );

  const [mode, setMode] = useState<"soles" | "grams">("grams");
  const [solesInput, setSolesInput] = useState("2");
  const [gramsInput, setGramsInput] = useState(
    product.display_unit === "quarter_kg"
      ? "250"
      : product.display_unit === "half_kg"
        ? "500"
        : product.display_unit === "100g"
          ? "100"
          : "500"
  );

  const parsedSoles = parseFloat(solesInput.replace(",", ".")) || 0;
  const parsedGrams = parseFloat(gramsInput.replace(",", ".")) || 0;

  const calculatedGrams = useMemo(
    () => calculateGramsForAmount(pricePerKg, parsedSoles),
    [pricePerKg, parsedSoles]
  );

  const calculatedPrice = useMemo(
    () => calculateWeightPrice(pricePerKg, parsedGrams),
    [pricePerKg, parsedGrams]
  );

  function handleAddCurrent() {
    if (mode === "soles") {
      if (parsedSoles <= 0 || calculatedGrams <= 0) return;
      onAddToCart(calculatedGrams, parsedSoles);
      onClose();
    } else {
      if (parsedGrams <= 0) return;
      onAddToCart(parsedGrams);
      onClose();
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/60 p-0 backdrop-blur-[1px] sm:items-center sm:p-4"
      onClick={onClose}
    >
      <div
        className="max-h-[92dvh] w-full max-w-md overflow-y-auto rounded-t-3xl bg-white shadow-2xl sm:rounded-3xl dark:border dark:border-[#243240] dark:bg-[#131C24]"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="sticky top-0 z-10 flex items-start justify-between gap-3 border-b border-[#E8E5DC] bg-white px-5 pt-5 pb-4 dark:border-[#243240] dark:bg-[#131C24]">
          <div className="min-w-0">
            <div className="inline-flex items-center gap-1 rounded-full bg-amber-100 px-2.5 py-0.5 text-xs font-bold text-amber-900 dark:bg-amber-950/80 dark:text-amber-300">
              <Scale className="h-3.5 w-3.5" />
              Venta a granel
            </div>
            <h2 className="mt-1.5 text-xl font-extrabold leading-tight text-zinc-900 dark:text-slate-100">
              {product.name}
            </h2>
            {product.brand_or_note && (
              <p className="mt-0.5 text-sm font-medium text-zinc-500 dark:text-slate-400">
                {product.brand_or_note}
              </p>
            )}
            <div className="mt-2 flex flex-wrap items-baseline gap-2">
              <span className="tabular-nums text-lg font-extrabold text-teal-800 dark:text-teal-300">
                {formatSoles(product.display_price)}{" "}
                <span className="text-sm font-semibold text-teal-700 dark:text-teal-400">
                  {UNIT_LABELS[product.display_unit].short}
                </span>
              </span>
              {product.display_unit !== "kg" && (
                <span className="tabular-nums text-xs font-semibold text-zinc-500 dark:text-slate-400">
                  ({formatSoles(pricePerKg)} el kilo)
                </span>
              )}
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar"
            className="rounded-xl p-2 text-zinc-500 hover:bg-zinc-100 hover:text-zinc-900 dark:text-slate-400 dark:hover:bg-[#1A2631] dark:hover:text-white"
          >
            <X className="h-6 w-6" />
          </button>
        </div>

        <div className="space-y-5 p-5">
          <div>
            <p className="mb-2 text-xs font-bold tracking-wide text-zinc-500 uppercase dark:text-slate-400">
              Precios rápidos (toca para agregar)
            </p>
            <div className="grid grid-cols-5 gap-1.5">
              {referenceRows.map((row) => (
                <button
                  key={row.grams}
                  type="button"
                  onClick={() => {
                    onAddToCart(row.grams, row.price);
                    onClose();
                  }}
                  className="flex flex-col items-center rounded-xl border border-[#E8E5DC] bg-[#FAFAF7] px-1.5 py-2.5 text-center transition hover:border-teal-600 hover:bg-teal-50 active:scale-95 dark:border-[#2B3B4B] dark:bg-[#1A2631] dark:hover:border-teal-400 dark:hover:bg-teal-950/60"
                >
                  <span className="text-xs font-bold text-zinc-700 dark:text-slate-300">
                    {row.label}
                  </span>
                  <span className="tabular-nums mt-1 text-sm font-extrabold text-teal-800 dark:text-teal-300">
                    {formatSoles(row.price)}
                  </span>
                </button>
              ))}
            </div>
          </div>

          <div className="rounded-2xl border border-[#E8E5DC] bg-[#FAFAF7] p-4 dark:border-[#243240] dark:bg-[#1A2631]">
            <div className="mb-4 grid grid-cols-2 rounded-xl bg-zinc-200/80 p-1 dark:bg-[#0B1116]">
              <button
                type="button"
                onClick={() => setMode("soles")}
                className={`rounded-lg py-2 text-sm font-bold transition ${
                  mode === "soles"
                    ? "bg-white text-teal-800 shadow-xs dark:bg-[#131C24] dark:text-teal-300"
                    : "text-zinc-600 dark:text-slate-400"
                }`}
              >
                “Dame S/ ___”
              </button>
              <button
                type="button"
                onClick={() => setMode("grams")}
                className={`rounded-lg py-2 text-sm font-bold transition ${
                  mode === "grams"
                    ? "bg-white text-teal-800 shadow-xs dark:bg-[#131C24] dark:text-teal-300"
                    : "text-zinc-600 dark:text-slate-400"
                }`}
              >
                “Pesa ___ g”
              </button>
            </div>

            {mode === "soles" ? (
              <div className="space-y-3">
                <div className="flex flex-wrap gap-1.5">
                  {SOLES_PRESETS.map((amount) => (
                    <button
                      key={amount}
                      type="button"
                      onClick={() => setSolesInput(String(amount))}
                      className={`tabular-nums rounded-lg px-3 py-1.5 text-sm font-bold transition ${
                        parsedSoles === amount
                          ? "bg-teal-700 text-white dark:bg-teal-600"
                          : "border border-zinc-300 bg-white text-zinc-700 hover:border-teal-600 dark:border-[#2B3B4B] dark:bg-[#131C24] dark:text-slate-200"
                      }`}
                    >
                      S/ {amount}
                    </button>
                  ))}
                </div>

                <div className="relative">
                  <span className="pointer-events-none absolute top-1/2 left-4 -translate-y-1/2 text-lg font-extrabold text-zinc-500 dark:text-slate-400">
                    S/
                  </span>
                  <input
                    type="text"
                    inputMode="decimal"
                    value={solesInput}
                    onChange={(e) => setSolesInput(e.target.value)}
                    placeholder="0.00"
                    className="tabular-nums w-full rounded-xl border border-zinc-300 bg-white py-3 pr-4 pl-12 text-2xl font-extrabold text-zinc-900 focus:border-teal-600 focus:ring-2 focus:ring-teal-600/20 focus:outline-none dark:border-[#2B3B4B] dark:bg-[#131C24] dark:text-slate-100"
                  />
                </div>

                <div className="rounded-xl bg-teal-900 px-4 py-3 text-white dark:bg-teal-950 dark:ring-1 dark:ring-teal-700/60">
                  <span className="block text-xs font-medium text-teal-200">
                    Debes pesar en la balanza:
                  </span>
                  <span className="tabular-nums mt-0.5 block text-2xl font-extrabold">
                    {calculatedGrams > 0 ? formatWeight(calculatedGrams) : "0 g"}
                  </span>
                </div>
              </div>
            ) : (
              <div className="space-y-3">
                <div className="flex flex-wrap gap-1.5">
                  {WEIGHT_PRESET_GRAMS.map((preset) => (
                    <button
                      key={preset.grams}
                      type="button"
                      onClick={() => setGramsInput(String(preset.grams))}
                      className={`rounded-lg px-3 py-1.5 text-sm font-bold transition ${
                        parsedGrams === preset.grams
                          ? "bg-teal-700 text-white dark:bg-teal-600"
                          : "border border-zinc-300 bg-white text-zinc-700 hover:border-teal-600 dark:border-[#2B3B4B] dark:bg-[#131C24] dark:text-slate-200"
                      }`}
                    >
                      {preset.label}
                    </button>
                  ))}
                </div>

                <div className="relative">
                  <input
                    type="text"
                    inputMode="numeric"
                    value={gramsInput}
                    onChange={(e) => setGramsInput(e.target.value)}
                    placeholder="250"
                    className="tabular-nums w-full rounded-xl border border-zinc-300 bg-white py-3 pr-20 pl-4 text-2xl font-extrabold text-zinc-900 focus:border-teal-600 focus:ring-2 focus:ring-teal-600/20 focus:outline-none dark:border-[#2B3B4B] dark:bg-[#131C24] dark:text-slate-100"
                  />
                  <span className="pointer-events-none absolute top-1/2 right-4 -translate-y-1/2 text-sm font-bold text-zinc-500 dark:text-slate-400">
                    gramos
                  </span>
                </div>

                <div className="rounded-xl bg-teal-900 px-4 py-3 text-white dark:bg-teal-950 dark:ring-1 dark:ring-teal-700/60">
                  <span className="block text-xs font-medium text-teal-200">
                    Precio a cobrar ({formatWeight(parsedGrams)}):
                  </span>
                  <span className="tabular-nums mt-0.5 block text-2xl font-extrabold">
                    {formatSoles(calculatedPrice)}
                  </span>
                </div>
              </div>
            )}

            <button
              type="button"
              onClick={handleAddCurrent}
              disabled={
                mode === "soles"
                  ? parsedSoles <= 0 || calculatedGrams <= 0
                  : parsedGrams <= 0
              }
              className="mt-4 flex w-full items-center justify-center gap-2 rounded-xl bg-teal-700 py-3.5 text-base font-bold text-white shadow-xs transition hover:bg-teal-800 active:scale-[0.99] disabled:opacity-50 dark:bg-teal-600 dark:hover:bg-teal-500"
            >
              <ShoppingBasket className="h-5 w-5" />
              Agregar a la cuenta ·{" "}
              {mode === "soles"
                ? formatSoles(parsedSoles)
                : formatSoles(calculatedPrice)}
            </button>
          </div>

          <button
            type="button"
            onClick={() => {
              onClose();
              onEditProduct();
            }}
            className="flex w-full items-center justify-center gap-2 rounded-xl border border-zinc-300 bg-white py-2.5 text-sm font-bold text-zinc-700 hover:bg-zinc-50 dark:border-[#2B3B4B] dark:bg-[#1A2631] dark:text-slate-200 dark:hover:bg-[#243240]"
          >
            <Pencil className="h-4 w-4" />
            Cambiar precio o datos del producto
          </button>
        </div>
      </div>
    </div>
  );
}
