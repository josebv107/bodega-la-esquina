"use client";

import React, { useMemo, useState } from "react";
import {
  ArrowLeft,
  Banknote,
  Check,
  Minus,
  Pencil,
  Plus,
  Receipt,
  RotateCcw,
  Sparkles,
  Trash2,
  X,
} from "lucide-react";
import {
  PERU_BILL_PRESETS,
  formatSoles,
  parseSolesInput,
  roundMoney,
} from "@/lib/pricing";
import { useCart } from "./CartContext";

interface CartViewProps {
  onGoToCatalog: () => void;
}

export function CartView({ onGoToCatalog }: CartViewProps) {
  const {
    items,
    total,
    addCustomLine,
    overrideLineSubtotal,
    resetLineSubtotal,
    incrementItem,
    decrementItem,
    removeItem,
    clearCart,
  } = useCart();

  const [paidInput, setPaidInput] = useState("");
  const [confirmClear, setConfirmClear] = useState(false);

  // Edición puntual del precio de un ítem (ej. palta madura de S/ 3 a S/ 2)
  const [editingLineId, setEditingLineId] = useState<string | null>(null);
  const [editingPriceText, setEditingPriceText] = useState("");

  // Sumar monto libre o descuento puntual
  const [showCustomBox, setShowCustomBox] = useState(false);
  const [customMode, setCustomMode] = useState<"charge" | "discount">("discount");
  const [customLabel, setCustomLabel] = useState("");
  const [customAmountText, setCustomAmountText] = useState("");

  const paidAmount = useMemo(() => {
    const num = parseSolesInput(paidInput);
    return Number.isFinite(num) && num > 0 ? num : 0;
  }, [paidInput]);

  const changeAmount = useMemo(
    () => roundMoney(paidAmount - total),
    [paidAmount, total]
  );

  // Sugerencia de redondeo a sol entero inferior (ej. S/ 15.30 -> S/ 15.00)
  const floorTotal = Math.floor(total);
  const roundingDiff = roundMoney(total - floorTotal);
  const canSuggestRounding =
    total > 1 && roundingDiff > 0 && roundingDiff <= 0.9;

  function handleClear() {
    clearCart();
    setPaidInput("");
    setConfirmClear(false);
    setEditingLineId(null);
  }

  function startEditPrice(lineId: string, currentSubtotal: number) {
    setEditingLineId(lineId);
    setEditingPriceText(currentSubtotal.toFixed(2));
  }

  function saveEditPrice(lineId: string) {
    const parsed = parseSolesInput(editingPriceText);
    if (Number.isFinite(parsed) && parsed >= 0) {
      overrideLineSubtotal(lineId, parsed);
    }
    setEditingLineId(null);
  }

  function handleAddCustom(e: React.FormEvent) {
    e.preventDefault();
    const parsed = parseSolesInput(customAmountText);
    if (!Number.isFinite(parsed) || parsed <= 0) return;

    const signed = customMode === "discount" ? -parsed : parsed;
    const defaultLabel =
      customMode === "discount" ? "Rebaja / Descuento" : "Producto suelto";
    addCustomLine(customLabel.trim() || defaultLabel, signed);
    setCustomLabel("");
    setCustomAmountText("");
    setShowCustomBox(false);
  }

  return (
    <div className="mx-auto max-w-2xl px-4 pt-4 pb-28 md:pb-10">
      <div className="mb-4 flex items-center justify-between">
        <div>
          <h2 className="text-xl font-extrabold text-zinc-900">
            Cuenta del cliente
          </h2>
          <p className="text-xs font-medium text-zinc-600">
            Toca cualquier precio si necesitas hacer una rebaja solo en esta venta
          </p>
        </div>

        {items.length > 0 && (
          <button
            type="button"
            onClick={() => setConfirmClear(true)}
            className="inline-flex items-center gap-1.5 rounded-xl border border-zinc-300 bg-white px-3 py-2 text-xs font-extrabold text-zinc-700 hover:bg-zinc-50"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            Nueva cuenta
          </button>
        )}
      </div>

      {confirmClear && (
        <div className="mb-4 flex items-center justify-between gap-3 rounded-2xl border border-amber-300 bg-amber-50 p-3.5">
          <span className="text-sm font-bold text-amber-950">
            ¿Limpiar la cuenta actual para atender al siguiente cliente?
          </span>
          <div className="flex shrink-0 gap-2">
            <button
              type="button"
              onClick={() => setConfirmClear(false)}
              className="rounded-lg bg-white px-3 py-1.5 text-xs font-bold text-zinc-700"
            >
              No
            </button>
            <button
              type="button"
              onClick={handleClear}
              className="rounded-lg bg-teal-700 px-3 py-1.5 text-xs font-bold text-white"
            >
              Sí, limpiar
            </button>
          </div>
        </div>
      )}

      {items.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-zinc-300 bg-white px-6 py-14 text-center">
          <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-2xl bg-teal-50 text-teal-700">
            <Receipt className="h-6 w-6" />
          </div>
          <p className="text-base font-bold text-zinc-800">
            La cuenta está vacía
          </p>
          <p className="mt-1 text-sm text-zinc-500">
            Busca productos en el catálogo y súmalos para calcular el total y el
            vuelto del cliente.
          </p>
          <button
            type="button"
            onClick={onGoToCatalog}
            className="mt-5 inline-flex items-center gap-2 rounded-xl bg-teal-700 px-5 py-3 text-sm font-extrabold text-white hover:bg-teal-800"
          >
            <ArrowLeft className="h-4 w-4" />
            Ir a buscar precios
          </button>
        </div>
      ) : (
        <div className="space-y-4">
          {/* Lista de ítems */}
          <div className="divide-y divide-zinc-100 overflow-hidden rounded-2xl border border-[#E8E5DC] bg-white shadow-2xs">
            {items.map((item) => {
              const isEditingThis = editingLineId === item.lineId;
              const isDiscountLine =
                item.saleType === "custom" && item.subtotal < 0;
              const canIncrement =
                item.saleType === "unit" ||
                item.saleType === "pack" ||
                item.saleType === "tier";

              return (
                <div key={item.lineId} className="p-4">
                  <div className="flex items-center justify-between gap-3">
                    <div className="min-w-0 flex-1">
                      <p
                        className={`truncate text-base font-extrabold ${
                          isDiscountLine ? "text-amber-800" : "text-zinc-950"
                        }`}
                      >
                        {item.name}
                      </p>
                      <div className="mt-0.5 flex flex-wrap items-center gap-2 text-xs font-semibold text-zinc-500">
                        <span>
                          {item.detailLabel}
                          {item.brandOrNote ? ` · ${item.brandOrNote}` : ""}
                        </span>
                        {item.originalSubtotal !== undefined && (
                          <button
                            type="button"
                            onClick={() => resetLineSubtotal(item.lineId)}
                            className="font-bold text-amber-700 underline underline-offset-2"
                          >
                            Restaurar ({formatSoles(item.originalSubtotal)})
                          </button>
                        )}
                      </div>
                    </div>

                    <div className="flex shrink-0 items-center gap-2">
                      {canIncrement ? (
                        <div className="flex items-center rounded-xl border border-zinc-200 bg-[#FAFAF7]">
                          <button
                            type="button"
                            onClick={() => decrementItem(item.lineId)}
                            aria-label="Restar 1"
                            className="p-2 text-zinc-700 hover:text-teal-800"
                          >
                            <Minus className="h-4 w-4" />
                          </button>
                          <span className="tabular-nums min-w-[26px] text-center text-sm font-extrabold text-zinc-900">
                            {item.quantity}
                          </span>
                          <button
                            type="button"
                            onClick={() => incrementItem(item.lineId)}
                            aria-label="Sumar 1"
                            className="p-2 text-zinc-700 hover:text-teal-800"
                          >
                            <Plus className="h-4 w-4" />
                          </button>
                        </div>
                      ) : (
                        <button
                          type="button"
                          onClick={() => removeItem(item.lineId)}
                          aria-label="Quitar de la cuenta"
                          className="rounded-xl p-2 text-zinc-400 hover:bg-red-50 hover:text-red-600"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      )}

                      {/* Precio tocable para rebajar solo en esta venta */}
                      {item.saleType !== "custom" ? (
                        <button
                          type="button"
                          onClick={() =>
                            startEditPrice(item.lineId, item.subtotal)
                          }
                          title="Toca para ajustar el precio solo en esta venta"
                          className="group flex flex-col items-end rounded-xl px-2 py-1 text-right transition hover:bg-amber-50"
                        >
                          {item.originalSubtotal !== undefined && (
                            <span className="tabular-nums text-[11px] font-semibold text-zinc-400 line-through">
                              {formatSoles(item.originalSubtotal)}
                            </span>
                          )}
                          <span className="tabular-nums inline-flex items-center gap-1 text-base font-black text-teal-800">
                            {formatSoles(item.subtotal)}
                            <Pencil className="h-3 w-3 text-zinc-400 group-hover:text-amber-700" />
                          </span>
                        </button>
                      ) : (
                        <span
                          className={`tabular-nums min-w-[78px] text-right text-base font-black ${
                            isDiscountLine ? "text-amber-700" : "text-teal-800"
                          }`}
                        >
                          {item.subtotal < 0
                            ? `- ${formatSoles(Math.abs(item.subtotal))}`
                            : formatSoles(item.subtotal)}
                        </span>
                      )}
                    </div>
                  </div>

                  {/* Editor rápido en línea para rebaja puntual (ej. palta madura) */}
                  {isEditingThis && (
                    <div className="mt-3 flex items-center gap-2 rounded-xl border border-amber-300 bg-amber-50 p-2.5">
                      <span className="text-xs font-bold text-amber-950">
                        Cobrar solo hoy:
                      </span>
                      <div className="relative flex-1">
                        <span className="pointer-events-none absolute top-1/2 left-2.5 -translate-y-1/2 text-xs font-extrabold text-zinc-500">
                          S/
                        </span>
                        <input
                          type="text"
                          inputMode="decimal"
                          autoFocus
                          value={editingPriceText}
                          onChange={(e) => setEditingPriceText(e.target.value)}
                          onKeyDown={(e) => {
                            if (e.key === "Enter") saveEditPrice(item.lineId);
                          }}
                          className="tabular-nums w-full rounded-lg border border-amber-400 bg-white py-1.5 pr-2 pl-7 text-sm font-extrabold text-zinc-900 focus:outline-none"
                        />
                      </div>
                      <button
                        type="button"
                        onClick={() => saveEditPrice(item.lineId)}
                        className="inline-flex items-center gap-1 rounded-lg bg-teal-700 px-3 py-1.5 text-xs font-extrabold text-white"
                      >
                        <Check className="h-3.5 w-3.5" />
                        Aplicar
                      </button>
                      <button
                        type="button"
                        onClick={() => setEditingLineId(null)}
                        aria-label="Cancelar"
                        className="rounded-lg bg-white p-1.5 text-zinc-600"
                      >
                        <X className="h-4 w-4" />
                      </button>
                    </div>
                  )}
                </div>
              );
            })}
          </div>

          {/* Botones rápidos: Redondear cuenta a la casera + Monto suelto / Descuento */}
          <div className="flex flex-wrap items-center gap-2">
            {canSuggestRounding && (
              <button
                type="button"
                onClick={() =>
                  addCustomLine(
                    `Redondeo a S/ ${floorTotal.toFixed(2)}`,
                    -roundingDiff
                  )
                }
                className="inline-flex items-center gap-1.5 rounded-xl border border-amber-300 bg-amber-50 px-3.5 py-2 text-xs font-extrabold text-amber-950 hover:bg-amber-100"
              >
                <Sparkles className="h-3.5 w-3.5 text-amber-600" />
                Redondear a {formatSoles(floorTotal)} (-
                {formatSoles(roundingDiff)})
              </button>
            )}

            <button
              type="button"
              onClick={() => setShowCustomBox((prev) => !prev)}
              className="inline-flex items-center gap-1.5 rounded-xl border border-zinc-300 bg-white px-3.5 py-2 text-xs font-extrabold text-zinc-800 hover:bg-zinc-50"
            >
              <Plus className="h-3.5 w-3.5" />
              Rebaja o monto suelto
            </button>
          </div>

          {showCustomBox && (
            <form
              onSubmit={handleAddCustom}
              className="space-y-3 rounded-2xl border border-[#E8E5DC] bg-white p-4"
            >
              <div className="grid grid-cols-2 rounded-xl bg-zinc-100 p-1">
                <button
                  type="button"
                  onClick={() => setCustomMode("discount")}
                  className={`rounded-lg py-2 text-xs font-extrabold transition ${
                    customMode === "discount"
                      ? "bg-white text-amber-800 shadow-2xs"
                      : "text-zinc-600"
                  }`}
                >
                  − Hacer rebaja
                </button>
                <button
                  type="button"
                  onClick={() => setCustomMode("charge")}
                  className={`rounded-lg py-2 text-xs font-extrabold transition ${
                    customMode === "charge"
                      ? "bg-white text-teal-800 shadow-2xs"
                      : "text-zinc-600"
                  }`}
                >
                  + Sumar monto suelto
                </button>
              </div>

              <div className="flex gap-2">
                <input
                  type="text"
                  value={customLabel}
                  onChange={(e) => setCustomLabel(e.target.value)}
                  placeholder={
                    customMode === "discount"
                      ? "Motivo (ej. Rebaja casera)"
                      : "Concepto (ej. Pan, bolsa...)"
                  }
                  className="min-w-0 flex-1 rounded-xl border border-zinc-300 px-3 py-2.5 text-sm font-medium text-zinc-900 focus:border-teal-600 focus:outline-none"
                />
                <div className="relative w-28 shrink-0">
                  <span className="pointer-events-none absolute top-1/2 left-2.5 -translate-y-1/2 text-xs font-extrabold text-zinc-500">
                    S/
                  </span>
                  <input
                    type="text"
                    inputMode="decimal"
                    required
                    value={customAmountText}
                    onChange={(e) => setCustomAmountText(e.target.value)}
                    placeholder="0.50"
                    className="tabular-nums w-full rounded-xl border border-zinc-300 py-2.5 pr-2.5 pl-7 text-sm font-extrabold text-zinc-900 focus:border-teal-600 focus:outline-none"
                  />
                </div>
              </div>

              <button
                type="submit"
                className="w-full rounded-xl bg-teal-700 py-2.5 text-xs font-extrabold text-white hover:bg-teal-800"
              >
                {customMode === "discount"
                  ? "Aplicar rebaja a esta cuenta"
                  : "Sumar a esta cuenta"}
              </button>
            </form>
          )}

          {/* Total a cobrar */}
          <div className="rounded-2xl bg-teal-900 p-5 text-white shadow-sm">
            <div className="flex items-baseline justify-between">
              <span className="text-sm font-bold text-teal-200">
                TOTAL A COBRAR
              </span>
              <span className="tabular-nums text-3xl font-black tracking-tight">
                {formatSoles(total)}
              </span>
            </div>
          </div>

          {/* Calculadora de vuelto */}
          <div className="rounded-2xl border border-[#E8E5DC] bg-white p-5 shadow-2xs">
            <div className="mb-3 flex items-center gap-2">
              <Banknote className="h-5 w-5 text-teal-700" />
              <h3 className="text-base font-extrabold text-zinc-900">
                Calculadora de vuelto
              </h3>
            </div>

            <div className="mb-3 flex flex-wrap gap-1.5">
              <button
                type="button"
                onClick={() => setPaidInput(total.toFixed(2))}
                className="rounded-lg border border-teal-200 bg-teal-50 px-3 py-1.5 text-xs font-extrabold text-teal-800 hover:bg-teal-100"
              >
                Exacto ({formatSoles(total)})
              </button>
              {PERU_BILL_PRESETS.map((bill) => (
                <button
                  key={bill}
                  type="button"
                  onClick={() => setPaidInput(String(bill))}
                  className={`tabular-nums rounded-lg px-3 py-1.5 text-sm font-bold transition ${
                    paidAmount === bill
                      ? "bg-teal-700 text-white"
                      : "border border-zinc-300 bg-[#FAFAF7] text-zinc-800 hover:border-teal-600"
                  }`}
                >
                  S/ {bill}
                </button>
              ))}
            </div>

            <div className="relative">
              <span className="pointer-events-none absolute top-1/2 left-4 -translate-y-1/2 text-lg font-extrabold text-zinc-500">
                S/
              </span>
              <input
                type="text"
                inputMode="decimal"
                value={paidInput}
                onChange={(e) => setPaidInput(e.target.value)}
                placeholder="¿Con cuánto paga el cliente?"
                className="tabular-nums w-full rounded-xl border border-zinc-300 bg-[#FAFAF7] py-3 pr-4 pl-12 text-xl font-extrabold text-zinc-900 placeholder:text-sm placeholder:font-medium placeholder:text-zinc-400 focus:border-teal-600 focus:bg-white focus:ring-2 focus:ring-teal-600/20 focus:outline-none"
              />
            </div>

            {paidAmount > 0 && (
              <div
                className={`mt-4 rounded-xl px-4 py-3.5 ${
                  changeAmount >= 0
                    ? "border border-emerald-200 bg-emerald-50 text-emerald-950"
                    : "border border-amber-200 bg-amber-50 text-amber-950"
                }`}
              >
                <span className="block text-xs font-bold uppercase">
                  {changeAmount >= 0 ? "Vuelto a entregar" : "Todavía falta"}
                </span>
                <span className="tabular-nums mt-0.5 block text-2xl font-black">
                  {formatSoles(Math.abs(changeAmount))}
                </span>
              </div>
            )}
          </div>

          <button
            type="button"
            onClick={onGoToCatalog}
            className="flex w-full items-center justify-center gap-2 rounded-xl border border-zinc-300 bg-white py-3 text-sm font-extrabold text-zinc-700 hover:bg-zinc-50"
          >
            <Plus className="h-4 w-4" />
            Seguir agregando productos
          </button>
        </div>
      )}
    </div>
  );
}
