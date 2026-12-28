"use client";

import React, { useMemo, useState } from "react";
import {
  ArrowLeft,
  Banknote,
  Minus,
  Plus,
  Receipt,
  RotateCcw,
  Trash2,
} from "lucide-react";
import { PERU_BILL_PRESETS, formatSoles, roundMoney } from "@/lib/pricing";
import { useCart } from "./CartContext";

interface CartViewProps {
  onGoToCatalog: () => void;
}

export function CartView({ onGoToCatalog }: CartViewProps) {
  const {
    items,
    total,
    incrementItem,
    decrementItem,
    removeItem,
    clearCart,
  } = useCart();

  const [paidInput, setPaidInput] = useState("");
  const [confirmClear, setConfirmClear] = useState(false);

  const paidAmount = useMemo(() => {
    const num = parseFloat(paidInput.replace(",", "."));
    return Number.isFinite(num) && num > 0 ? roundMoney(num) : 0;
  }, [paidInput]);

  const changeAmount = useMemo(
    () => roundMoney(paidAmount - total),
    [paidAmount, total]
  );

  function handleClear() {
    clearCart();
    setPaidInput("");
    setConfirmClear(false);
  }

  return (
    <div className="mx-auto max-w-2xl px-4 pt-4 pb-28 md:pb-10">
      <div className="mb-4 flex items-center justify-between">
        <div>
          <h2 className="text-xl font-extrabold text-zinc-900">
            Cuenta del cliente
          </h2>
          <p className="text-xs font-medium text-zinc-500">
            Suma los productos y calcula el vuelto al instante
          </p>
        </div>

        {items.length > 0 && (
          <button
            type="button"
            onClick={() => setConfirmClear(true)}
            className="inline-flex items-center gap-1.5 rounded-xl border border-zinc-300 bg-white px-3 py-2 text-xs font-bold text-zinc-700 hover:bg-zinc-50"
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
            Busca productos en el catálogo y agrégalos para calcular el total y
            el vuelto del cliente.
          </p>
          <button
            type="button"
            onClick={onGoToCatalog}
            className="mt-5 inline-flex items-center gap-2 rounded-xl bg-teal-700 px-5 py-3 text-sm font-bold text-white hover:bg-teal-800"
          >
            <ArrowLeft className="h-4 w-4" />
            Ir al catálogo
          </button>
        </div>
      ) : (
        <div className="space-y-4">
          {/* Lista de ítems */}
          <div className="divide-y divide-zinc-100 overflow-hidden rounded-2xl border border-[#E8E5DC] bg-white shadow-2xs">
            {items.map((item) => (
              <div
                key={item.lineId}
                className="flex items-center justify-between gap-3 p-4"
              >
                <div className="min-w-0 flex-1">
                  <p className="truncate text-base font-extrabold text-zinc-900">
                    {item.name}
                  </p>
                  <p className="mt-0.5 text-xs font-semibold text-zinc-500">
                    {item.detailLabel}
                    {item.brandOrNote ? ` · ${item.brandOrNote}` : ""}
                  </p>
                </div>

                <div className="flex shrink-0 items-center gap-2.5">
                  {item.saleType !== "weight" ? (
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
                      aria-label="Quitar ítem"
                      className="rounded-xl p-2 text-zinc-400 hover:bg-red-50 hover:text-red-600"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  )}

                  <span className="tabular-nums min-w-[74px] text-right text-base font-extrabold text-teal-800">
                    {formatSoles(item.subtotal)}
                  </span>
                </div>
              </div>
            ))}
          </div>

          {/* Total a cobrar */}
          <div className="rounded-2xl bg-teal-900 p-5 text-white shadow-sm">
            <div className="flex items-baseline justify-between">
              <span className="text-sm font-semibold text-teal-200">
                TOTAL A COBRAR
              </span>
              <span className="tabular-nums text-3xl font-extrabold tracking-tight">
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
                <span className="tabular-nums mt-0.5 block text-2xl font-extrabold">
                  {formatSoles(Math.abs(changeAmount))}
                </span>
              </div>
            )}
          </div>

          <button
            type="button"
            onClick={onGoToCatalog}
            className="flex w-full items-center justify-center gap-2 rounded-xl border border-zinc-300 bg-white py-3 text-sm font-bold text-zinc-700 hover:bg-zinc-50"
          >
            <Plus className="h-4 w-4" />
            Seguir agregando productos
          </button>
        </div>
      )}
    </div>
  );
}
