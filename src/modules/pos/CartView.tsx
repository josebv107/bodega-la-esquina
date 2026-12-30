"use client";

import React, { useMemo, useState } from "react";
import {
  ArrowLeft,
  Banknote,
  BookUser,
  Check,
  CheckCircle2,
  Loader2,
  Minus,
  Pencil,
  Plus,
  Receipt,
  Recycle,
  RotateCcw,
  Save,
  ScanBarcode,
  Smartphone,
  Sparkles,
  Trash2,
  User,
  X,
} from "lucide-react";
import {
  PERU_BILL_PRESETS,
  formatSoles,
  parseSolesInput,
  roundMoney,
} from "@/lib/pricing";
import { useStore } from "@/modules/store/StoreContext";
import { BarcodeScannerModal } from "@/modules/catalog/BarcodeScannerModal";
import { WeightCalculatorModal } from "@/modules/catalog/WeightCalculatorModal";
import { ProductFormModal } from "@/modules/catalog/ProductFormModal";
import { SaleReceiptModal } from "@/modules/sales/SaleReceiptModal";
import { useCart } from "./CartContext";
import type {
  PaymentMethod,
  Product,
  ProductInput,
  SaleRecord,
} from "@/types/database";

interface CartViewProps {
  onGoToCatalog: () => void;
  onGoToHistory: () => void;
  onOpenDebtorSheet: (debtorId: string) => void;
}

export function CartView({
  onGoToCatalog,
  onGoToHistory,
  onOpenDebtorSheet,
}: CartViewProps) {
  const {
    store,
    products,
    categories,
    debtors,
    createProduct,
    updateProduct,
    deleteProduct,
    recordSale,
    updateSaleDetails,
    deleteSale,
  } = useStore();
  const {
    items,
    total,
    addWeightProduct,
    addCustomLine,
    setLineMissingBottles,
    overrideLineSubtotal,
    resetLineSubtotal,
    incrementItem,
    decrementItem,
    removeItem,
    clearCart,
  } = useCart();

  const [paidInput, setPaidInput] = useState("");
  const [customerName, setCustomerName] = useState("");
  const [selectedDebtorId, setSelectedDebtorId] = useState<string | null>(null);
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>("cash");
  const [saleNote, setSaleNote] = useState("");
  const [savingSale, setSavingSale] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [lastSavedSale, setLastSavedSale] = useState<SaleRecord | null>(null);
  const [lastSavedDebtorId, setLastSavedDebtorId] = useState<string | null>(
    null
  );
  const [showSavedModal, setShowSavedModal] = useState(false);
  const [showScannerModal, setShowScannerModal] = useState(false);
  const [scannerWeightProduct, setScannerWeightProduct] =
    useState<Product | null>(null);
  const [scannerEditProduct, setScannerEditProduct] =
    useState<Product | null>(null);
  const [scannerNewBarcode, setScannerNewBarcode] = useState<string | null>(
    null
  );

  const [confirmClear, setConfirmClear] = useState(false);

  const [editingLineId, setEditingLineId] = useState<string | null>(null);
  const [editingPriceText, setEditingPriceText] = useState("");

  const [showCustomBox, setShowCustomBox] = useState(false);
  const [customMode, setCustomMode] = useState<"charge" | "discount">(
    "discount"
  );
  const [customLabel, setCustomLabel] = useState("");
  const [customAmountText, setCustomAmountText] = useState("");

  const activeDebtors = useMemo(
    () => debtors.filter((d) => !d.is_settled),
    [debtors]
  );

  const paidAmount = useMemo(() => {
    const num = parseSolesInput(paidInput);
    return Number.isFinite(num) && num > 0 ? num : 0;
  }, [paidInput]);

  const changeAmount = useMemo(
    () => roundMoney(paidAmount - total),
    [paidAmount, total]
  );

  const floorTotal = Math.floor(total);
  const roundingDiff = roundMoney(total - floorTotal);
  const canSuggestRounding =
    total > 1 && roundingDiff > 0 && roundingDiff <= 0.9;

  function handleClear() {
    clearCart();
    setPaidInput("");
    setCustomerName("");
    setSelectedDebtorId(null);
    setSaleNote("");
    setPaymentMethod("cash");
    setConfirmClear(false);
    setEditingLineId(null);
    setSaveError(null);
  }

  async function handleSaveSale() {
    if (items.length === 0) return;
    setSaveError(null);

    if (paymentMethod === "credit" && !customerName.trim() && !selectedDebtorId) {
      setSaveError(
        "Para guardar como Fiado, escribe o toca el nombre de la persona."
      );
      return;
    }

    setSavingSale(true);
    try {
      const { sale, debtorId } = await recordSale({
        customer_name: customerName.trim() || null,
        debtor_id: paymentMethod === "credit" ? selectedDebtorId : null,
        payment_method: paymentMethod,
        items,
        total,
        amount_paid: paidAmount > 0 ? paidAmount : null,
        change_given:
          paidAmount >= total && paidAmount > 0 ? changeAmount : null,
        notes: saleNote.trim() || null,
      });

      setLastSavedSale(sale);
      setLastSavedDebtorId(debtorId);
      clearCart();
      setPaidInput("");
      setCustomerName("");
      setSelectedDebtorId(null);
      setSaleNote("");
      setPaymentMethod("cash");
      setEditingLineId(null);
    } catch (err) {
      setSaveError(
        err instanceof Error
          ? err.message
          : "No se pudo guardar la cuenta. Intenta nuevamente."
      );
    } finally {
      setSavingSale(false);
    }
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
      <div className="mb-4 flex items-center justify-between gap-2">
        <div>
          <h2 className="text-xl font-extrabold text-zinc-900 dark:text-slate-100">
            Cuenta del cliente
          </h2>
          <p className="text-xs font-medium text-zinc-600 dark:text-slate-400">
            Toca cualquier precio si necesitas rebajarlo solo para esta venta
          </p>
        </div>

        <div className="flex shrink-0 items-center gap-1.5">
          <button
            type="button"
            onClick={() => setShowScannerModal(true)}
            className="inline-flex items-center gap-1.5 rounded-xl bg-teal-700 px-3 py-2 text-xs font-extrabold text-white hover:bg-teal-800 dark:bg-teal-600 dark:hover:bg-teal-500"
          >
            <ScanBarcode className="h-4 w-4" />
            Escanear
          </button>

          {items.length > 0 && (
            <button
              type="button"
              onClick={() => setConfirmClear(true)}
              className="inline-flex items-center gap-1.5 rounded-xl border border-zinc-300 bg-white px-3 py-2 text-xs font-extrabold text-zinc-700 hover:bg-zinc-50 dark:border-[#2B3B4B] dark:bg-[#131C24] dark:text-slate-200 dark:hover:bg-[#1A2631]"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              Vaciar
            </button>
          )}
        </div>
      </div>

      {/* Confirmación tras guardar venta o fiado */}
      {lastSavedSale && items.length === 0 && (
        <div
          className={`mb-4 rounded-2xl border p-4 ${
            lastSavedDebtorId
              ? "border-amber-300 bg-amber-50 dark:border-amber-700/60 dark:bg-amber-950/50"
              : "border-emerald-300 bg-emerald-50 dark:border-emerald-800/60 dark:bg-emerald-950/50"
          }`}
        >
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-start gap-2.5">
              <CheckCircle2
                className={`mt-0.5 h-5 w-5 shrink-0 ${
                  lastSavedDebtorId
                    ? "text-amber-700 dark:text-amber-400"
                    : "text-emerald-700 dark:text-emerald-400"
                }`}
              />
              <div>
                <p className="text-sm font-extrabold text-zinc-950 dark:text-slate-100">
                  {lastSavedDebtorId
                    ? `¡Productos apuntados en la hoja de fiado de ${lastSavedSale.customer_name}!`
                    : "¡Cuenta guardada en el historial!"}
                </p>
                <p className="mt-0.5 text-xs font-semibold text-zinc-700 dark:text-slate-300">
                  Total registrado:{" "}
                  <strong>{formatSoles(lastSavedSale.total)}</strong>
                </p>
              </div>
            </div>

            {lastSavedDebtorId ? (
              <button
                type="button"
                onClick={() => onOpenDebtorSheet(lastSavedDebtorId)}
                className="inline-flex shrink-0 items-center gap-1.5 rounded-xl bg-amber-600 px-3.5 py-2 text-xs font-extrabold text-white hover:bg-amber-700"
              >
                <BookUser className="h-4 w-4" />
                Abrir su hoja de fiado
              </button>
            ) : (
              <button
                type="button"
                onClick={() => setShowSavedModal(true)}
                className="shrink-0 rounded-xl bg-emerald-700 px-3.5 py-2 text-xs font-extrabold text-white hover:bg-emerald-800 dark:bg-emerald-600"
              >
                Ver boleta
              </button>
            )}
          </div>
        </div>
      )}

      {confirmClear && (
        <div className="mb-4 flex items-center justify-between gap-3 rounded-2xl border border-amber-300 bg-amber-50 p-3.5 dark:border-amber-700/60 dark:bg-amber-950/60">
          <span className="text-sm font-bold text-amber-950 dark:text-amber-200">
            ¿Vaciar la cuenta sin guardarla?
          </span>
          <div className="flex shrink-0 gap-2">
            <button
              type="button"
              onClick={() => setConfirmClear(false)}
              className="rounded-lg bg-white px-3 py-1.5 text-xs font-bold text-zinc-700 dark:bg-[#131C24] dark:text-slate-200"
            >
              No
            </button>
            <button
              type="button"
              onClick={handleClear}
              className="rounded-lg bg-amber-700 px-3 py-1.5 text-xs font-bold text-white"
            >
              Sí, vaciar
            </button>
          </div>
        </div>
      )}

      {items.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-zinc-300 bg-white px-6 py-12 text-center dark:border-[#2B3B4B] dark:bg-[#131C24]">
          <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-2xl bg-teal-50 text-teal-700 dark:bg-teal-950 dark:text-teal-400">
            <Receipt className="h-6 w-6" />
          </div>
          <p className="text-base font-bold text-zinc-800 dark:text-slate-100">
            Lista para una nueva cuenta
          </p>
          <p className="mt-1 text-sm text-zinc-500 dark:text-slate-400">
            Suma productos desde Precios o revisa tus cuentas y fiados.
          </p>
          <div className="mt-5 flex flex-wrap justify-center gap-2.5">
            <button
              type="button"
              onClick={onGoToCatalog}
              className="inline-flex items-center gap-2 rounded-xl bg-teal-700 px-5 py-3 text-sm font-extrabold text-white hover:bg-teal-800 dark:bg-teal-600 dark:hover:bg-teal-500"
            >
              <ArrowLeft className="h-4 w-4" />
              Ir a buscar precios
            </button>
            <button
              type="button"
              onClick={onGoToHistory}
              className="inline-flex items-center gap-2 rounded-xl border border-zinc-300 bg-white px-4 py-3 text-sm font-extrabold text-zinc-800 hover:bg-zinc-50 dark:border-[#2B3B4B] dark:bg-[#1A2631] dark:text-slate-200"
            >
              Ver cuentas pasadas
            </button>
          </div>
        </div>
      ) : (
        <div className="space-y-4">
          {/* Lista de ítems */}
          <div className="divide-y divide-zinc-100 overflow-hidden rounded-2xl border border-[#E8E5DC] bg-white shadow-2xs dark:divide-[#202D3A] dark:border-[#243240] dark:bg-[#131C24]">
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
                          isDiscountLine
                            ? "text-amber-800 dark:text-amber-300"
                            : "text-zinc-950 dark:text-slate-100"
                        }`}
                      >
                        {item.name}
                      </p>
                      <div className="mt-0.5 flex flex-wrap items-center gap-2 text-xs font-semibold text-zinc-500 dark:text-slate-400">
                        <span>
                          {item.detailLabel}
                          {item.brandOrNote ? ` · ${item.brandOrNote}` : ""}
                        </span>
                        {item.originalSubtotal !== undefined && (
                          <button
                            type="button"
                            onClick={() => resetLineSubtotal(item.lineId)}
                            className="font-bold text-amber-700 underline underline-offset-2 dark:text-amber-400"
                          >
                            Restaurar ({formatSoles(item.originalSubtotal)})
                          </button>
                        )}
                      </div>
                    </div>

                    <div className="flex shrink-0 items-center gap-2">
                      {canIncrement ? (
                        <div className="flex items-center rounded-xl border border-zinc-200 bg-[#FAFAF7] dark:border-[#2B3B4B] dark:bg-[#1A2631]">
                          <button
                            type="button"
                            onClick={() => decrementItem(item.lineId)}
                            aria-label="Restar 1"
                            className="p-2 text-zinc-700 hover:text-teal-800 dark:text-slate-300 dark:hover:text-teal-300"
                          >
                            <Minus className="h-4 w-4" />
                          </button>
                          <span className="tabular-nums min-w-[26px] text-center text-sm font-extrabold text-zinc-900 dark:text-slate-100">
                            {item.quantity}
                          </span>
                          <button
                            type="button"
                            onClick={() => incrementItem(item.lineId)}
                            aria-label="Sumar 1"
                            className="p-2 text-zinc-700 hover:text-teal-800 dark:text-slate-300 dark:hover:text-teal-300"
                          >
                            <Plus className="h-4 w-4" />
                          </button>
                        </div>
                      ) : (
                        <button
                          type="button"
                          onClick={() => removeItem(item.lineId)}
                          aria-label="Quitar de la cuenta"
                          className="rounded-xl p-2 text-zinc-400 hover:bg-red-50 hover:text-red-600 dark:text-slate-500 dark:hover:bg-red-950/50 dark:hover:text-red-400"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      )}

                      {item.saleType !== "custom" ? (
                        <button
                          type="button"
                          onClick={() =>
                            startEditPrice(item.lineId, item.subtotal)
                          }
                          title="Toca para ajustar el precio solo en esta venta"
                          className="group flex flex-col items-end rounded-xl px-2 py-1 text-right transition hover:bg-amber-50 dark:hover:bg-amber-950/40"
                        >
                          {item.originalSubtotal !== undefined && (
                            <span className="tabular-nums text-[11px] font-semibold text-zinc-400 line-through dark:text-slate-500">
                              {formatSoles(item.originalSubtotal)}
                            </span>
                          )}
                          <span className="tabular-nums inline-flex items-center gap-1 text-base font-black text-teal-800 dark:text-teal-300">
                            {formatSoles(item.subtotal)}
                            <Pencil className="h-3 w-3 text-zinc-400 group-hover:text-amber-700 dark:text-slate-500 dark:group-hover:text-amber-400" />
                          </span>
                        </button>
                      ) : (
                        <span
                          className={`tabular-nums min-w-[78px] text-right text-base font-black ${
                            isDiscountLine
                              ? "text-amber-700 dark:text-amber-400"
                              : "text-teal-800 dark:text-teal-300"
                          }`}
                        >
                          {item.subtotal < 0
                            ? `- ${formatSoles(Math.abs(item.subtotal))}`
                            : formatSoles(item.subtotal)}
                        </span>
                      )}
                    </div>
                  </div>

                  {item.bottleDepositUnit &&
                    item.bottleDepositUnit > 0 &&
                    item.saleType !== "custom" && (
                      <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-sky-200 bg-sky-50/70 px-3 py-2 dark:border-sky-800/60 dark:bg-sky-950/40">
                        <div className="flex items-center gap-1.5 text-xs font-extrabold text-sky-950 dark:text-sky-200">
                          <Recycle className="h-3.5 w-3.5 shrink-0 text-sky-700 dark:text-sky-400" />
                          <span>
                            Envase ({formatSoles(item.bottleDepositUnit)} c/u):
                          </span>
                        </div>

                        {item.quantity === 1 ? (
                          <div className="flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() =>
                                setLineMissingBottles(item.lineId, 0)
                              }
                              className={`rounded-lg px-2.5 py-1 text-[11px] font-extrabold transition ${
                                (item.missingBottles ?? 0) === 0
                                  ? "bg-emerald-600 text-white"
                                  : "border border-zinc-300 bg-white text-zinc-700 dark:border-[#2B3B4B] dark:bg-[#131C24] dark:text-slate-300"
                              }`}
                            >
                              Sí trajo
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                setLineMissingBottles(item.lineId, 1)
                              }
                              className={`rounded-lg px-2.5 py-1 text-[11px] font-extrabold transition ${
                                (item.missingBottles ?? 0) === 1
                                  ? "bg-sky-700 text-white dark:bg-sky-600"
                                  : "border border-sky-300 bg-white text-sky-900 dark:border-sky-700 dark:bg-[#131C24] dark:text-sky-200"
                              }`}
                            >
                              Sin envase (+
                              {formatSoles(item.bottleDepositUnit)})
                            </button>
                          </div>
                        ) : (
                          <div className="flex items-center gap-1.5">
                            <span className="text-[11px] font-bold text-sky-900 dark:text-sky-300">
                              Sin envase:
                            </span>
                            <div className="inline-flex items-center rounded-lg border border-sky-300 bg-white dark:border-sky-700 dark:bg-[#131C24]">
                              <button
                                type="button"
                                onClick={() =>
                                  setLineMissingBottles(
                                    item.lineId,
                                    (item.missingBottles ?? 0) - 1
                                  )
                                }
                                aria-label="Menos botellas sin envase"
                                className="px-2 py-1 text-xs font-black text-sky-900 dark:text-sky-200"
                              >
                                −
                              </button>
                              <span className="tabular-nums min-w-[44px] text-center text-xs font-black text-sky-950 dark:text-white">
                                {item.missingBottles ?? 0} / {item.quantity}
                              </span>
                              <button
                                type="button"
                                onClick={() =>
                                  setLineMissingBottles(
                                    item.lineId,
                                    (item.missingBottles ?? 0) + 1
                                  )
                                }
                                aria-label="Más botellas sin envase"
                                className="px-2 py-1 text-xs font-black text-sky-900 dark:text-sky-200"
                              >
                                +
                              </button>
                            </div>
                          </div>
                        )}
                      </div>
                    )}

                  {isEditingThis && (
                    <div className="mt-3 flex items-center gap-2 rounded-xl border border-amber-300 bg-amber-50 p-2.5 dark:border-amber-700/60 dark:bg-amber-950/50">
                      <span className="text-xs font-bold text-amber-950 dark:text-amber-200">
                        Cobrar solo hoy:
                      </span>
                      <div className="relative flex-1">
                        <span className="pointer-events-none absolute top-1/2 left-2.5 -translate-y-1/2 text-xs font-extrabold text-zinc-500 dark:text-slate-400">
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
                          className="tabular-nums w-full rounded-lg border border-amber-400 bg-white py-1.5 pr-2 pl-7 text-sm font-extrabold text-zinc-900 focus:outline-none dark:bg-[#131C24] dark:text-slate-100"
                        />
                      </div>
                      <button
                        type="button"
                        onClick={() => saveEditPrice(item.lineId)}
                        className="inline-flex items-center gap-1 rounded-lg bg-teal-700 px-3 py-1.5 text-xs font-extrabold text-white dark:bg-teal-600"
                      >
                        <Check className="h-3.5 w-3.5" />
                        Aplicar
                      </button>
                      <button
                        type="button"
                        onClick={() => setEditingLineId(null)}
                        aria-label="Cancelar"
                        className="rounded-lg bg-white p-1.5 text-zinc-600 dark:bg-[#1A2631] dark:text-slate-300"
                      >
                        <X className="h-4 w-4" />
                      </button>
                    </div>
                  )}
                </div>
              );
            })}
          </div>

          {/* Redondeo / Monto suelto */}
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
                className="inline-flex items-center gap-1.5 rounded-xl border border-amber-300 bg-amber-50 px-3.5 py-2 text-xs font-extrabold text-amber-950 hover:bg-amber-100 dark:border-amber-700/60 dark:bg-amber-950/50 dark:text-amber-200"
              >
                <Sparkles className="h-3.5 w-3.5 text-amber-600 dark:text-amber-400" />
                Redondear a {formatSoles(floorTotal)} (-
                {formatSoles(roundingDiff)})
              </button>
            )}

            <button
              type="button"
              onClick={() => setShowCustomBox((prev) => !prev)}
              className="inline-flex items-center gap-1.5 rounded-xl border border-zinc-300 bg-white px-3.5 py-2 text-xs font-extrabold text-zinc-800 hover:bg-zinc-50 dark:border-[#2B3B4B] dark:bg-[#131C24] dark:text-slate-200"
            >
              <Plus className="h-3.5 w-3.5" />
              Rebaja o monto suelto
            </button>
          </div>

          {showCustomBox && (
            <form
              onSubmit={handleAddCustom}
              className="space-y-3 rounded-2xl border border-[#E8E5DC] bg-white p-4 dark:border-[#243240] dark:bg-[#131C24]"
            >
              <div className="grid grid-cols-2 rounded-xl bg-zinc-100 p-1 dark:bg-[#0B1116]">
                <button
                  type="button"
                  onClick={() => setCustomMode("discount")}
                  className={`rounded-lg py-2 text-xs font-extrabold transition ${
                    customMode === "discount"
                      ? "bg-white text-amber-800 shadow-2xs dark:bg-[#1A2631] dark:text-amber-300"
                      : "text-zinc-600 dark:text-slate-400"
                  }`}
                >
                  − Hacer rebaja
                </button>
                <button
                  type="button"
                  onClick={() => setCustomMode("charge")}
                  className={`rounded-lg py-2 text-xs font-extrabold transition ${
                    customMode === "charge"
                      ? "bg-white text-teal-800 shadow-2xs dark:bg-[#1A2631] dark:text-teal-300"
                      : "text-zinc-600 dark:text-slate-400"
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
                  className="min-w-0 flex-1 rounded-xl border border-zinc-300 bg-white px-3 py-2.5 text-sm font-medium text-zinc-900 focus:border-teal-600 focus:outline-none dark:border-[#2B3B4B] dark:bg-[#1A2631] dark:text-slate-100"
                />
                <div className="relative w-28 shrink-0">
                  <span className="pointer-events-none absolute top-1/2 left-2.5 -translate-y-1/2 text-xs font-extrabold text-zinc-500 dark:text-slate-400">
                    S/
                  </span>
                  <input
                    type="text"
                    inputMode="decimal"
                    required
                    value={customAmountText}
                    onChange={(e) => setCustomAmountText(e.target.value)}
                    placeholder="0.50"
                    className="tabular-nums w-full rounded-xl border border-zinc-300 bg-white py-2.5 pr-2.5 pl-7 text-sm font-extrabold text-zinc-900 focus:border-teal-600 focus:outline-none dark:border-[#2B3B4B] dark:bg-[#1A2631] dark:text-slate-100"
                  />
                </div>
              </div>

              <button
                type="submit"
                className="w-full rounded-xl bg-teal-700 py-2.5 text-xs font-extrabold text-white hover:bg-teal-800 dark:bg-teal-600"
              >
                {customMode === "discount"
                  ? "Aplicar rebaja a esta cuenta"
                  : "Sumar a esta cuenta"}
              </button>
            </form>
          )}

          {/* Total a cobrar */}
          <div className="rounded-2xl bg-teal-900 p-5 text-white shadow-sm dark:border dark:border-teal-700/60 dark:bg-teal-950">
            <div className="flex items-baseline justify-between">
              <span className="text-sm font-bold text-teal-200">
                TOTAL A COBRAR
              </span>
              <span className="tabular-nums text-3xl font-black tracking-tight text-white dark:text-teal-300">
                {formatSoles(total)}
              </span>
            </div>
          </div>

          {/* Calculadora de vuelto */}
          {paymentMethod !== "credit" && (
            <div className="rounded-2xl border border-[#E8E5DC] bg-white p-5 shadow-2xs dark:border-[#243240] dark:bg-[#131C24]">
              <div className="mb-3 flex items-center gap-2">
                <Banknote className="h-5 w-5 text-teal-700 dark:text-teal-400" />
                <h3 className="text-base font-extrabold text-zinc-900 dark:text-slate-100">
                  Calculadora de vuelto{" "}
                  <span className="text-xs font-normal text-zinc-500 dark:text-slate-400">
                    (queda registrado en la boleta)
                  </span>
                </h3>
              </div>

              <div className="mb-3 flex flex-wrap gap-1.5">
                <button
                  type="button"
                  onClick={() => setPaidInput(total.toFixed(2))}
                  className="rounded-lg border border-teal-200 bg-teal-50 px-3 py-1.5 text-xs font-extrabold text-teal-800 hover:bg-teal-100 dark:border-teal-700 dark:bg-teal-950/60 dark:text-teal-300"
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
                        ? "bg-teal-700 text-white dark:bg-teal-600"
                        : "border border-zinc-300 bg-[#FAFAF7] text-zinc-800 hover:border-teal-600 dark:border-[#2B3B4B] dark:bg-[#1A2631] dark:text-slate-200"
                    }`}
                  >
                    S/ {bill}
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
                  value={paidInput}
                  onChange={(e) => setPaidInput(e.target.value)}
                  placeholder="¿Con cuánto paga el cliente? (opcional)"
                  className="tabular-nums w-full rounded-xl border border-zinc-300 bg-[#FAFAF7] py-3 pr-4 pl-12 text-xl font-extrabold text-zinc-900 placeholder:text-sm placeholder:font-medium placeholder:text-zinc-400 focus:border-teal-600 focus:bg-white focus:ring-2 focus:ring-teal-600/20 focus:outline-none dark:border-[#2B3B4B] dark:bg-[#1A2631] dark:text-slate-100 dark:placeholder:text-slate-500"
                />
              </div>

              {paidAmount > 0 && (
                <div
                  className={`mt-4 rounded-xl px-4 py-3.5 ${
                    changeAmount >= 0
                      ? "border border-emerald-200 bg-emerald-50 text-emerald-950 dark:border-emerald-800/60 dark:bg-emerald-950/60 dark:text-emerald-200"
                      : "border border-amber-200 bg-amber-50 text-amber-950 dark:border-amber-800/60 dark:bg-amber-950/60 dark:text-amber-200"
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
          )}

          {/* Guardar cuenta / enviar a Fiados con íconos SVG */}
          <div
            className={`space-y-3 rounded-2xl border p-5 shadow-2xs ${
              paymentMethod === "credit"
                ? "border-amber-400 bg-amber-50/55 dark:border-amber-700/70 dark:bg-amber-950/30"
                : "border-teal-200 bg-white dark:border-[#243240] dark:bg-[#131C24]"
            }`}
          >
            <h3 className="text-base font-extrabold text-zinc-950 dark:text-slate-100">
              Guardar cuenta realizada
            </h3>

            <div className="grid grid-cols-3 gap-1.5">
              <button
                type="button"
                onClick={() => setPaymentMethod("cash")}
                className={`inline-flex items-center justify-center gap-1.5 rounded-xl border py-2.5 text-xs font-extrabold transition ${
                  paymentMethod === "cash"
                    ? "border-teal-700 bg-teal-700 text-white dark:border-teal-500 dark:bg-teal-600"
                    : "border-zinc-300 bg-white text-zinc-800 dark:border-[#2B3B4B] dark:bg-[#1A2631] dark:text-slate-200"
                }`}
              >
                <Banknote className="h-4 w-4" />
                Efectivo
              </button>
              <button
                type="button"
                onClick={() => setPaymentMethod("yape_plin")}
                className={`inline-flex items-center justify-center gap-1.5 rounded-xl border py-2.5 text-xs font-extrabold transition ${
                  paymentMethod === "yape_plin"
                    ? "border-purple-700 bg-purple-700 text-white dark:border-purple-500 dark:bg-purple-600"
                    : "border-zinc-300 bg-white text-zinc-800 dark:border-[#2B3B4B] dark:bg-[#1A2631] dark:text-slate-200"
                }`}
              >
                <Smartphone className="h-4 w-4" />
                Yape / Plin
              </button>
              <button
                type="button"
                onClick={() => setPaymentMethod("credit")}
                className={`inline-flex items-center justify-center gap-1.5 rounded-xl border py-2.5 text-xs font-extrabold transition ${
                  paymentMethod === "credit"
                    ? "border-amber-600 bg-amber-600 text-white"
                    : "border-zinc-300 bg-white text-zinc-800 dark:border-[#2B3B4B] dark:bg-[#1A2631] dark:text-slate-200"
                }`}
              >
                <BookUser className="h-4 w-4" />
                Fiado
              </button>
            </div>

            {paymentMethod === "credit" && activeDebtors.length > 0 && (
              <div>
                <span className="mb-1.5 block text-xs font-extrabold text-amber-950 dark:text-amber-200">
                  Toca una persona que ya tiene cuenta o escribe una nueva:
                </span>
                <div className="flex flex-wrap gap-1.5">
                  {activeDebtors.map((d) => {
                    const selected = selectedDebtorId === d.id;
                    return (
                      <button
                        key={d.id}
                        type="button"
                        onClick={() => {
                          setSelectedDebtorId(d.id);
                          setCustomerName(d.name);
                        }}
                        className={`rounded-full border px-3 py-1.5 text-xs font-extrabold transition ${
                          selected
                            ? "border-amber-700 bg-amber-700 text-white"
                            : "border-amber-300 bg-white text-amber-950 hover:bg-amber-100 dark:border-amber-700/60 dark:bg-[#1A2631] dark:text-amber-200"
                        }`}
                      >
                        {d.name}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            <div className="relative">
              <User className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-zinc-400 dark:text-slate-500" />
              <input
                type="text"
                value={customerName}
                onChange={(e) => {
                  setCustomerName(e.target.value);
                  setSelectedDebtorId(null);
                }}
                placeholder={
                  paymentMethod === "credit"
                    ? "Nombre de la persona (obligatorio para Fiado) *"
                    : "Nombre del cliente (opcional — ej. Sra. Carmen)"
                }
                className={`w-full rounded-xl border bg-white py-2.5 pr-3.5 pl-10 text-sm font-semibold text-zinc-900 placeholder:font-normal placeholder:text-zinc-400 focus:outline-none dark:bg-[#1A2631] dark:text-slate-100 dark:placeholder:text-slate-500 ${
                  paymentMethod === "credit"
                    ? "border-amber-400 focus:border-amber-600 dark:border-amber-600"
                    : "border-zinc-300 focus:border-teal-600 dark:border-[#2B3B4B]"
                }`}
              />
            </div>

            {paymentMethod === "credit" && (
              <div>
                <label className="mb-1 block text-xs font-bold text-amber-950 dark:text-amber-200">
                  ¿Dejó una parte pagada ahorita? (opcional)
                </label>
                <div className="relative">
                  <span className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-xs font-extrabold text-zinc-500 dark:text-slate-400">
                    S/
                  </span>
                  <input
                    type="text"
                    inputMode="decimal"
                    value={paidInput}
                    onChange={(e) => setPaidInput(e.target.value)}
                    placeholder="0.00 (si todo queda fiado, déjalo vacío)"
                    className="tabular-nums w-full rounded-xl border border-amber-300 bg-white py-2 pr-3 pl-8 text-sm font-bold text-zinc-900 placeholder:font-normal placeholder:text-zinc-400 focus:border-amber-600 focus:outline-none dark:border-amber-700/60 dark:bg-[#1A2631] dark:text-slate-100"
                  />
                </div>
              </div>
            )}

            <input
              type="text"
              value={saleNote}
              onChange={(e) => setSaleNote(e.target.value)}
              placeholder="Nota opcional (ej. mandó a su hijo, llevó envase...)"
              className="w-full rounded-xl border border-zinc-200 bg-white px-3.5 py-2 text-xs font-medium text-zinc-900 placeholder:text-zinc-400 focus:border-teal-600 focus:outline-none dark:border-[#2B3B4B] dark:bg-[#1A2631] dark:text-slate-100 dark:placeholder:text-slate-500"
            />

            {saveError && (
              <div className="rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs font-semibold text-red-700 dark:border-red-800 dark:bg-red-950/60 dark:text-red-300">
                {saveError}
              </div>
            )}

            <button
              type="button"
              disabled={savingSale}
              onClick={() => void handleSaveSale()}
              className={`flex w-full items-center justify-center gap-2 rounded-xl py-4 text-base font-black text-white shadow-sm transition active:scale-[0.99] disabled:opacity-60 ${
                paymentMethod === "credit"
                  ? "bg-amber-600 hover:bg-amber-700"
                  : "bg-teal-700 hover:bg-teal-800 dark:bg-teal-600 dark:hover:bg-teal-500"
              }`}
            >
              {savingSale ? (
                <Loader2 className="h-5 w-5 animate-spin" />
              ) : paymentMethod === "credit" ? (
                <BookUser className="h-5 w-5" />
              ) : (
                <Save className="h-5 w-5" />
              )}
              {paymentMethod === "credit"
                ? `Anotar en Cuaderno de Fiados · ${formatSoles(total)}`
                : `Guardar cuenta · ${formatSoles(total)}`}
            </button>
          </div>

          <button
            type="button"
            onClick={onGoToCatalog}
            className="flex w-full items-center justify-center gap-2 rounded-xl border border-zinc-300 bg-white py-3 text-sm font-extrabold text-zinc-700 hover:bg-zinc-50 dark:border-[#2B3B4B] dark:bg-[#131C24] dark:text-slate-200"
          >
            <Plus className="h-4 w-4" />
            Seguir agregando productos
          </button>
        </div>
      )}

      {showSavedModal && lastSavedSale && (
        <SaleReceiptModal
          sale={lastSavedSale}
          storeName={store?.name ?? "Bodega La Esquina"}
          onClose={() => setShowSavedModal(false)}
          onUpdateDetails={async (id, updates) => {
            const updated = await updateSaleDetails(id, updates);
            setLastSavedSale(updated);
            return updated;
          }}
          onDeleteSale={async (id) => {
            await deleteSale(id);
            setLastSavedSale(null);
          }}
        />
      )}

      {showScannerModal && (
        <BarcodeScannerModal
          mode="counter"
          onClose={() => setShowScannerModal(false)}
          onCreateNewWithBarcode={(code) => setScannerNewBarcode(code)}
          onEditProduct={(prod) => setScannerEditProduct(prod)}
          onOpenWeightCalculator={(prod) => setScannerWeightProduct(prod)}
        />
      )}

      {scannerWeightProduct && (
        <WeightCalculatorModal
          product={scannerWeightProduct}
          onClose={() => setScannerWeightProduct(null)}
          onAddToCart={(grams, explicitAmount) => {
            addWeightProduct(scannerWeightProduct, grams, explicitAmount);
          }}
          onEditProduct={() => setScannerEditProduct(scannerWeightProduct)}
        />
      )}

      {scannerNewBarcode !== null && (
        <ProductFormModal
          categories={categories}
          existingProducts={products}
          defaultBarcode={scannerNewBarcode}
          onClose={() => setScannerNewBarcode(null)}
          onSwitchToEdit={(existing) => {
            setScannerNewBarcode(null);
            setScannerEditProduct(existing);
          }}
          onSave={async (input: ProductInput, existingId?: string) => {
            if (existingId) {
              await updateProduct(existingId, input);
            } else {
              await createProduct(input);
            }
          }}
        />
      )}

      {scannerEditProduct && (
        <ProductFormModal
          product={scannerEditProduct}
          categories={categories}
          existingProducts={products}
          onClose={() => setScannerEditProduct(null)}
          onSwitchToEdit={(existing) => setScannerEditProduct(existing)}
          onSave={async (input: ProductInput, existingId?: string) => {
            if (existingId) {
              await updateProduct(existingId, input);
            } else {
              await createProduct(input);
            }
          }}
          onDelete={async (id) => {
            await deleteProduct(id);
          }}
        />
      )}
    </div>
  );
}
