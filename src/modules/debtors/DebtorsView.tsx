"use client";

import React, { useEffect, useMemo, useState } from "react";
import {
  ArrowLeft,
  Banknote,
  BookUser,
  Calendar,
  CheckCircle2,
  Loader2,
  Pencil,
  Plus,
  Search,
  Share2,
  UserPlus,
  X,
} from "lucide-react";
import {
  UNIT_LABELS,
  formatSoles,
  matchesProductQuery,
  normalizeSearch,
  parseSolesInput,
  roundMoney,
} from "@/lib/pricing";
import { useStore } from "@/modules/store/StoreContext";
import type { Debtor, DebtorEntry } from "@/types/database";

function formatShortDate(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  return d.toLocaleDateString("es-PE", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  });
}

function formatRowDateTime(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  const dayMonth = d.toLocaleDateString("es-PE", {
    day: "2-digit",
    month: "short",
  });
  const time = d.toLocaleTimeString("es-PE", {
    hour: "2-digit",
    minute: "2-digit",
    hour12: true,
  });
  return `${dayMonth} · ${time}`;
}

interface DebtorSummary {
  debtor: Debtor;
  entries: DebtorEntry[];
  itemsCount: number;
  totalItems: number;
  totalPaid: number;
  balance: number;
}

interface DebtorsViewProps {
  initialDebtorId?: string | null;
  onClearInitialDebtor?: () => void;
}

export function DebtorsView({
  initialDebtorId,
  onClearInitialDebtor,
}: DebtorsViewProps) {
  const {
    store,
    products,
    debtors,
    debtorEntries,
    createDebtor,
    updateDebtorInfo,
    addDebtorItem,
    addDebtorPayment,
    settleDebtorAccount,
    reopenDebtorAccount,
    deleteDebtorEntry,
    deleteDebtor,
  } = useStore();

  const [selectedDebtorId, setSelectedDebtorId] = useState<string | null>(
    initialDebtorId ?? null
  );
  const [tab, setTab] = useState<"active" | "settled">("active");
  const [search, setSearch] = useState("");

  // Crear nueva persona
  const [showNewPerson, setShowNewPerson] = useState(false);
  const [newName, setNewName] = useState("");
  const [newNotes, setNewNotes] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);

  // Acciones dentro de la hoja de una persona
  const [activeSheetForm, setActiveSheetForm] = useState<
    "none" | "add_item" | "add_payment" | "edit_person" | "confirm_settle" | "confirm_delete"
  >("none");
  const [itemDesc, setItemDesc] = useState("");
  const [itemPriceText, setItemPriceText] = useState("");
  const [paymentAmountText, setPaymentAmountText] = useState("");
  const [paymentNote, setPaymentNote] = useState("");
  const [editPersonName, setEditPersonName] = useState("");
  const [editPersonNotes, setEditPersonNotes] = useState("");
  const [deletingEntryId, setDeletingEntryId] = useState<string | null>(null);

  useEffect(() => {
    if (initialDebtorId) {
      setSelectedDebtorId(initialDebtorId);
      onClearInitialDebtor?.();
    }
  }, [initialDebtorId, onClearInitialDebtor]);

  // Agrupar renglones por deudor
  const summaries = useMemo<DebtorSummary[]>(() => {
    const byDebtor = new Map<string, DebtorEntry[]>();
    for (const entry of debtorEntries) {
      const arr = byDebtor.get(entry.debtor_id) ?? [];
      arr.push(entry);
      byDebtor.set(entry.debtor_id, arr);
    }

    return debtors.map((debtor) => {
      const entries = byDebtor.get(debtor.id) ?? [];
      let totalItems = 0;
      let totalPaid = 0;
      let itemsCount = 0;
      for (const e of entries) {
        if (e.entry_type === "payment") {
          totalPaid += e.amount;
        } else {
          totalItems += e.amount;
          itemsCount += 1;
        }
      }
      const balance = Math.max(0, roundMoney(totalItems - totalPaid));
      return {
        debtor,
        entries,
        itemsCount,
        totalItems: roundMoney(totalItems),
        totalPaid: roundMoney(totalPaid),
        balance,
      };
    });
  }, [debtors, debtorEntries]);

  const activeSummaries = useMemo(
    () =>
      summaries
        .filter((s) => !s.debtor.is_settled)
        .sort((a, b) => b.balance - a.balance),
    [summaries]
  );

  const settledSummaries = useMemo(
    () => summaries.filter((s) => s.debtor.is_settled),
    [summaries]
  );

  const totalStreetDebt = useMemo(
    () => roundMoney(activeSummaries.reduce((acc, s) => acc + s.balance, 0)),
    [activeSummaries]
  );

  const visibleList = useMemo(() => {
    const source = tab === "active" ? activeSummaries : settledSummaries;
    const norm = normalizeSearch(search);
    if (!norm) return source;
    return source.filter((s) =>
      normalizeSearch(`${s.debtor.name} ${s.debtor.notes ?? ""}`).includes(norm)
    );
  }, [tab, activeSummaries, settledSummaries, search]);

  const selectedSummary = useMemo(
    () => summaries.find((s) => s.debtor.id === selectedDebtorId) ?? null,
    [summaries, selectedDebtorId]
  );

  // Autocompletado de productos del catálogo al escribir en "+ Apuntar producto"
  const suggestedProducts = useMemo(() => {
    const q = itemDesc.trim();
    if (q.length < 2) return [];
    return products
      .filter((p) => matchesProductQuery(p, q))
      .slice(0, 4);
  }, [itemDesc, products]);

  async function handleCreatePerson(e: React.FormEvent) {
    e.preventDefault();
    if (!newName.trim()) return;
    setActionError(null);
    setSubmitting(true);
    try {
      const created = await createDebtor(newName, undefined, newNotes);
      setNewName("");
      setNewNotes("");
      setShowNewPerson(false);
      setSelectedDebtorId(created.id);
      setActiveSheetForm("add_item");
    } catch (err) {
      setActionError(
        err instanceof Error ? err.message : "No se pudo crear la hoja."
      );
    } finally {
      setSubmitting(false);
    }
  }

  async function handleAddItemToSheet(e: React.FormEvent) {
    e.preventDefault();
    if (!selectedSummary) return;
    const price = parseSolesInput(itemPriceText);
    if (!itemDesc.trim() || !Number.isFinite(price) || price <= 0) {
      setActionError("Escribe el producto y su precio en soles.");
      return;
    }
    setActionError(null);
    setSubmitting(true);
    try {
      await addDebtorItem(selectedSummary.debtor.id, itemDesc, price);
      setItemDesc("");
      setItemPriceText("");
    } catch (err) {
      setActionError(
        err instanceof Error ? err.message : "No se pudo apuntar el producto."
      );
    } finally {
      setSubmitting(false);
    }
  }

  async function handleAddPaymentToSheet(e: React.FormEvent) {
    e.preventDefault();
    if (!selectedSummary) return;
    const amount = parseSolesInput(paymentAmountText);
    if (!Number.isFinite(amount) || amount <= 0) {
      setActionError("Escribe cuánto dinero dejó a cuenta.");
      return;
    }
    setActionError(null);
    setSubmitting(true);
    try {
      await addDebtorPayment(
        selectedSummary.debtor.id,
        amount,
        paymentNote.trim() || "Abono a cuenta"
      );
      setPaymentAmountText("");
      setPaymentNote("");
      setActiveSheetForm("none");
    } catch (err) {
      setActionError(
        err instanceof Error ? err.message : "No se pudo registrar el abono."
      );
    } finally {
      setSubmitting(false);
    }
  }

  async function handleSavePersonInfo(e: React.FormEvent) {
    e.preventDefault();
    if (!selectedSummary || !editPersonName.trim()) return;
    setActionError(null);
    setSubmitting(true);
    try {
      await updateDebtorInfo(selectedSummary.debtor.id, {
        name: editPersonName,
        notes: editPersonNotes,
      });
      setActiveSheetForm("none");
    } catch (err) {
      setActionError(
        err instanceof Error ? err.message : "No se pudo guardar."
      );
    } finally {
      setSubmitting(false);
    }
  }

  async function handleSettleAll() {
    if (!selectedSummary) return;
    setActionError(null);
    setSubmitting(true);
    try {
      await settleDebtorAccount(
        selectedSummary.debtor.id,
        selectedSummary.balance
      );
      setActiveSheetForm("none");
    } catch (err) {
      setActionError(
        err instanceof Error ? err.message : "No se pudo cerrar la cuenta."
      );
    } finally {
      setSubmitting(false);
    }
  }

  function handleShareDebtorWhatsApp(summary: DebtorSummary) {
    const lines: string[] = [
      `*${store?.name ?? "Bodega La Esquina"} — Cuenta de Fiado*`,
      `*Cliente:* ${summary.debtor.name}`,
      `*Fecha inicio:* ${formatShortDate(summary.debtor.started_at)}`,
      `------------------------`,
    ];

    for (const entry of summary.entries) {
      const dateStr = formatRowDateTime(entry.acquired_at);
      if (entry.entry_type === "payment") {
        lines.push(
          `✓ [${dateStr}] ${entry.description}: *- ${formatSoles(entry.amount)}*`
        );
      } else {
        lines.push(
          `• [${dateStr}] ${entry.description}: *${formatSoles(entry.amount)}*`
        );
      }
    }

    lines.push(`------------------------`);
    if (summary.totalPaid > 0) {
      lines.push(`Total productos: ${formatSoles(summary.totalItems)}`);
      lines.push(`Total abonado: - ${formatSoles(summary.totalPaid)}`);
    }
    lines.push(`*SALDO PENDIENTE: ${formatSoles(summary.balance)}*`);

    window.open(
      `https://wa.me/?text=${encodeURIComponent(lines.join("\n"))}`,
      "_blank",
      "noopener,noreferrer"
    );
  }

  // ===========================================================================
  // VISTA 2: LA HOJA DE CUADERNO DE UNA PERSONA (Nombre + Fecha arriba, Lista corrida abajo)
  // ===========================================================================
  if (selectedSummary) {
    const { debtor, entries, totalItems, totalPaid, balance } = selectedSummary;

    return (
      <div className="mx-auto max-w-2xl px-4 pt-3 pb-28 md:pb-10">
        <button
          type="button"
          onClick={() => {
            setSelectedDebtorId(null);
            setActiveSheetForm("none");
            setActionError(null);
          }}
          className="mb-3 inline-flex items-center gap-1.5 rounded-xl border border-zinc-300 bg-white px-3.5 py-2 text-xs font-extrabold text-zinc-800 hover:bg-zinc-50"
        >
          <ArrowLeft className="h-4 w-4" />
          Volver a la lista de deudores
        </button>

        {/* ENCABEZADO DE LA HOJA (Nombre arriba del todo + Fecha + Saldo total) */}
        <div className="overflow-hidden rounded-3xl border-2 border-amber-300 bg-white shadow-sm">
          <div className="border-b-2 border-dashed border-amber-200 bg-amber-50/80 p-5">
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0 flex-1">
                <span className="inline-flex items-center gap-1 text-[11px] font-extrabold tracking-wide text-amber-900 uppercase">
                  <Calendar className="h-3.5 w-3.5" />
                  Cuenta desde: {formatShortDate(debtor.started_at)}
                </span>
                <h2 className="mt-1 text-2xl leading-tight font-black text-zinc-950">
                  {debtor.name}
                </h2>
                {debtor.notes && (
                  <p className="mt-1 text-xs font-semibold text-zinc-600">
                    {debtor.notes}
                  </p>
                )}
              </div>

              <button
                type="button"
                onClick={() => {
                  setEditPersonName(debtor.name);
                  setEditPersonNotes(debtor.notes ?? "");
                  setActiveSheetForm(
                    activeSheetForm === "edit_person" ? "none" : "edit_person"
                  );
                }}
                aria-label="Editar nombre o nota"
                className="rounded-xl border border-amber-300 bg-white p-2 text-zinc-700 hover:bg-amber-100"
              >
                <Pencil className="h-4 w-4" />
              </button>
            </div>

            {/* Saldo total que debe */}
            <div className="mt-4 flex items-baseline justify-between rounded-2xl bg-zinc-900 px-4 py-3.5 text-white">
              <span className="text-xs font-extrabold tracking-wide text-zinc-300 uppercase">
                {debtor.is_settled ? "Cuenta cancelada" : "Total que debe"}
              </span>
              <span
                className={`tabular-nums text-3xl font-black ${
                  debtor.is_settled || balance === 0
                    ? "text-emerald-400"
                    : "text-amber-300"
                }`}
              >
                {formatSoles(balance)}
              </span>
            </div>

            {/* Botones claros de acción en la hoja */}
            <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-3">
              {!debtor.is_settled ? (
                <>
                  <button
                    type="button"
                    onClick={() => {
                      setActionError(null);
                      setActiveSheetForm(
                        activeSheetForm === "add_item" ? "none" : "add_item"
                      );
                    }}
                    className="flex items-center justify-center gap-1.5 rounded-xl bg-teal-700 py-2.5 text-xs font-extrabold text-white hover:bg-teal-800"
                  >
                    <Plus className="h-4 w-4 stroke-[2.5]" />
                    Apuntar producto
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setActionError(null);
                      setActiveSheetForm(
                        activeSheetForm === "add_payment"
                          ? "none"
                          : "add_payment"
                      );
                    }}
                    className="flex items-center justify-center gap-1.5 rounded-xl border border-emerald-700 bg-emerald-50 py-2.5 text-xs font-extrabold text-emerald-950 hover:bg-emerald-100"
                  >
                    <Banknote className="h-4 w-4" />
                    Dejó abono
                  </button>

                  <button
                    type="button"
                    onClick={() => setActiveSheetForm("confirm_settle")}
                    className="col-span-2 flex items-center justify-center gap-1.5 rounded-xl border border-zinc-300 bg-white py-2.5 text-xs font-extrabold text-zinc-900 hover:bg-zinc-100 sm:col-span-1"
                  >
                    <CheckCircle2 className="h-4 w-4 text-emerald-700" />
                    Canceló todo
                  </button>
                </>
              ) : (
                <button
                  type="button"
                  onClick={() => void reopenDebtorAccount(debtor.id)}
                  className="col-span-2 rounded-xl bg-teal-700 py-2.5 text-xs font-extrabold text-white"
                >
                  Reabrir esta hoja
                </button>
              )}
            </div>
          </div>

          {/* Formularios desplegables dentro de la hoja */}
          {activeSheetForm === "edit_person" && (
            <form
              onSubmit={handleSavePersonInfo}
              className="space-y-2.5 border-b border-amber-200 bg-[#FAFAF7] p-4"
            >
              <p className="text-xs font-extrabold text-zinc-800">
                Editar datos de la persona
              </p>
              <input
                type="text"
                required
                value={editPersonName}
                onChange={(e) => setEditPersonName(e.target.value)}
                placeholder="Nombre"
                className="w-full rounded-xl border border-zinc-300 bg-white px-3.5 py-2.5 text-sm font-bold text-zinc-900 focus:border-teal-600 focus:outline-none"
              />
              <input
                type="text"
                value={editPersonNotes}
                onChange={(e) => setEditPersonNotes(e.target.value)}
                placeholder="Referencia (ej. vecina casa verde)"
                className="w-full rounded-xl border border-zinc-300 bg-white px-3.5 py-2 text-xs text-zinc-900 focus:border-teal-600 focus:outline-none"
              />
              <div className="flex justify-between pt-1">
                <button
                  type="button"
                  onClick={() => setActiveSheetForm("confirm_delete")}
                  className="text-xs font-bold text-red-600 hover:underline"
                >
                  Eliminar hoja completa
                </button>
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => setActiveSheetForm("none")}
                    className="rounded-lg bg-white px-3 py-1.5 text-xs font-bold text-zinc-700"
                  >
                    Cancelar
                  </button>
                  <button
                    type="submit"
                    disabled={submitting}
                    className="rounded-lg bg-teal-700 px-3.5 py-1.5 text-xs font-extrabold text-white"
                  >
                    Guardar
                  </button>
                </div>
              </div>
            </form>
          )}

          {activeSheetForm === "add_item" && (
            <form
              onSubmit={handleAddItemToSheet}
              className="space-y-2.5 border-b border-teal-200 bg-teal-50/60 p-4"
            >
              <div className="flex items-center justify-between">
                <p className="text-xs font-extrabold text-teal-950">
                  Apuntar producto en la lista de {debtor.name}
                </p>
                <button
                  type="button"
                  onClick={() => setActiveSheetForm("none")}
                  className="text-xs font-bold text-zinc-500"
                >
                  Cerrar
                </button>
              </div>

              <div className="flex gap-2">
                <input
                  type="text"
                  required
                  autoFocus
                  value={itemDesc}
                  onChange={(e) => setItemDesc(e.target.value)}
                  placeholder="Producto (ej. Leche Gloria, Pan...)"
                  className="min-w-0 flex-1 rounded-xl border border-zinc-300 bg-white px-3.5 py-2.5 text-sm font-semibold text-zinc-900 focus:border-teal-600 focus:outline-none"
                />
                <div className="relative w-28 shrink-0">
                  <span className="pointer-events-none absolute top-1/2 left-2.5 -translate-y-1/2 text-xs font-extrabold text-zinc-500">
                    S/
                  </span>
                  <input
                    type="text"
                    inputMode="decimal"
                    required
                    value={itemPriceText}
                    onChange={(e) => setItemPriceText(e.target.value)}
                    placeholder="0.00"
                    className="tabular-nums w-full rounded-xl border border-zinc-300 bg-white py-2.5 pr-2.5 pl-7 text-sm font-extrabold text-zinc-900 focus:border-teal-600 focus:outline-none"
                  />
                </div>
              </div>

              {/* Sugerencias rápidas del catálogo al escribir */}
              {suggestedProducts.length > 0 && (
                <div className="flex flex-wrap gap-1.5">
                  {suggestedProducts.map((p) => (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() => {
                        setItemDesc(
                          `${p.name} (${UNIT_LABELS[p.display_unit].short})`
                        );
                        setItemPriceText(p.display_price.toFixed(2));
                      }}
                      className="rounded-lg border border-teal-300 bg-white px-2.5 py-1 text-xs font-bold text-teal-900 hover:bg-teal-100"
                    >
                      {p.name} · {formatSoles(p.display_price)}
                    </button>
                  ))}
                </div>
              )}

              <button
                type="submit"
                disabled={submitting}
                className="flex w-full items-center justify-center gap-1.5 rounded-xl bg-teal-700 py-2.5 text-xs font-extrabold text-white hover:bg-teal-800"
              >
                {submitting && <Loader2 className="h-4 w-4 animate-spin" />}
                Anadir a su lista
              </button>
            </form>
          )}

          {activeSheetForm === "add_payment" && (
            <form
              onSubmit={handleAddPaymentToSheet}
              className="space-y-2.5 border-b border-emerald-200 bg-emerald-50/70 p-4"
            >
              <div className="flex items-center justify-between">
                <p className="text-xs font-extrabold text-emerald-950">
                  Registrar pago parcial / abono
                </p>
                <button
                  type="button"
                  onClick={() => setActiveSheetForm("none")}
                  className="text-xs font-bold text-zinc-500"
                >
                  Cerrar
                </button>
              </div>
              <div className="flex gap-2">
                <div className="relative w-32 shrink-0">
                  <span className="pointer-events-none absolute top-1/2 left-2.5 -translate-y-1/2 text-xs font-extrabold text-zinc-500">
                    S/
                  </span>
                  <input
                    type="text"
                    inputMode="decimal"
                    required
                    autoFocus
                    value={paymentAmountText}
                    onChange={(e) => setPaymentAmountText(e.target.value)}
                    placeholder="10.00"
                    className="tabular-nums w-full rounded-xl border border-zinc-300 bg-white py-2.5 pr-2.5 pl-7 text-sm font-extrabold text-zinc-900 focus:border-emerald-600 focus:outline-none"
                  />
                </div>
                <input
                  type="text"
                  value={paymentNote}
                  onChange={(e) => setPaymentNote(e.target.value)}
                  placeholder="Nota (ej. Efectivo, Yape...)"
                  className="min-w-0 flex-1 rounded-xl border border-zinc-300 bg-white px-3 py-2.5 text-sm text-zinc-900 focus:border-emerald-600 focus:outline-none"
                />
              </div>
              <button
                type="submit"
                disabled={submitting}
                className="flex w-full items-center justify-center gap-1.5 rounded-xl bg-emerald-700 py-2.5 text-xs font-extrabold text-white hover:bg-emerald-800"
              >
                {submitting && <Loader2 className="h-4 w-4 animate-spin" />}
                Descontar abono de su deuda
              </button>
            </form>
          )}

          {activeSheetForm === "confirm_settle" && (
            <div className="flex items-center justify-between gap-3 border-b border-emerald-200 bg-emerald-50 p-4">
              <span className="text-xs font-bold text-emerald-950">
                ¿Marcar toda la deuda ({formatSoles(balance)}) de{" "}
                <strong>{debtor.name}</strong> como pagada?
              </span>
              <div className="flex shrink-0 gap-2">
                <button
                  type="button"
                  onClick={() => setActiveSheetForm("none")}
                  className="rounded-lg bg-white px-3 py-1.5 text-xs font-bold text-zinc-700"
                >
                  No
                </button>
                <button
                  type="button"
                  disabled={submitting}
                  onClick={() => void handleSettleAll()}
                  className="rounded-lg bg-emerald-700 px-3 py-1.5 text-xs font-extrabold text-white"
                >
                  Sí, ya pagó
                </button>
              </div>
            </div>
          )}

          {activeSheetForm === "confirm_delete" && (
            <div className="flex items-center justify-between gap-3 border-b border-red-200 bg-red-50 p-4">
              <span className="text-xs font-bold text-red-950">
                ¿Eliminar por completo la hoja de <strong>{debtor.name}</strong>?
              </span>
              <div className="flex shrink-0 gap-2">
                <button
                  type="button"
                  onClick={() => setActiveSheetForm("none")}
                  className="rounded-lg bg-white px-3 py-1.5 text-xs font-bold text-zinc-700"
                >
                  Cancelar
                </button>
                <button
                  type="button"
                  disabled={submitting}
                  onClick={async () => {
                    setSubmitting(true);
                    await deleteDebtor(debtor.id);
                    setSubmitting(false);
                    setSelectedDebtorId(null);
                  }}
                  className="rounded-lg bg-red-600 px-3 py-1.5 text-xs font-extrabold text-white"
                >
                  Sí, eliminar
                </button>
              </div>
            </div>
          )}

          {actionError && (
            <div className="border-b border-red-200 bg-red-50 px-4 py-2.5 text-xs font-bold text-red-700">
              {actionError}
            </div>
          )}

          {/* LA LISTA GRANDOTA DE PRODUCTO - PRECIO Y FECHA (estilo hoja de cuaderno) */}
          <div className="bg-white">
            <div className="flex items-center justify-between border-b border-zinc-200 bg-zinc-50 px-5 py-2 text-[11px] font-extrabold tracking-wide text-zinc-500 uppercase">
              <span>Fecha · Producto</span>
              <span>Precio</span>
            </div>

            {entries.length === 0 ? (
              <div className="px-6 py-10 text-center text-sm font-medium text-zinc-500">
                Todavía no hay productos apuntados en esta hoja. Toca{" "}
                <strong>“Apuntar producto”</strong> arriba o guarda una venta
                como <strong>Fiado</strong> desde la pestaña Cuenta.
              </div>
            ) : (
              <div className="divide-y divide-zinc-200/80">
                {entries.map((entry) => {
                  const isPayment = entry.entry_type === "payment";
                  const confirmingRow = deletingEntryId === entry.id;

                  return (
                    <div
                      key={entry.id}
                      className={`flex items-center justify-between gap-3 px-5 py-3 ${
                        isPayment ? "bg-emerald-50/60" : "bg-white"
                      }`}
                    >
                      <div className="min-w-0 flex-1">
                        <span className="block text-[11px] font-bold text-zinc-500">
                          {formatRowDateTime(entry.acquired_at)}
                        </span>
                        <p
                          className={`text-[15px] leading-snug font-extrabold ${
                            isPayment ? "text-emerald-900" : "text-zinc-950"
                          }`}
                        >
                          {entry.description}
                        </p>
                      </div>

                      <div className="flex shrink-0 items-center gap-2">
                        <span
                          className={`tabular-nums text-base font-black ${
                            isPayment ? "text-emerald-700" : "text-zinc-950"
                          }`}
                        >
                          {isPayment
                            ? `- ${formatSoles(entry.amount)}`
                            : formatSoles(entry.amount)}
                        </span>

                        {!confirmingRow ? (
                          <button
                            type="button"
                            onClick={() => setDeletingEntryId(entry.id)}
                            aria-label="Borrar este renglón"
                            className="rounded-lg p-1 text-zinc-300 hover:bg-red-50 hover:text-red-600"
                          >
                            <X className="h-4 w-4" />
                          </button>
                        ) : (
                          <div className="flex items-center gap-1">
                            <button
                              type="button"
                              onClick={async () => {
                                await deleteDebtorEntry(entry.id);
                                setDeletingEntryId(null);
                              }}
                              className="rounded bg-red-600 px-2 py-1 text-[11px] font-extrabold text-white"
                            >
                              Borrar
                            </button>
                            <button
                              type="button"
                              onClick={() => setDeletingEntryId(null)}
                              className="rounded bg-zinc-100 px-1.5 py-1 text-[11px] font-bold text-zinc-600"
                            >
                              No
                            </button>
                          </div>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}

            {/* Pie de suma total de la hoja */}
            {entries.length > 0 && (
              <div className="space-y-1 border-t-2 border-zinc-200 bg-[#FAFAF7] px-5 py-4 text-sm">
                <div className="flex justify-between font-semibold text-zinc-600">
                  <span>Suma de productos ({selectedSummary.itemsCount}):</span>
                  <span className="tabular-nums font-bold text-zinc-900">
                    {formatSoles(totalItems)}
                  </span>
                </div>
                {totalPaid > 0 && (
                  <div className="flex justify-between font-semibold text-emerald-800">
                    <span>Abonos / pagos recibidos:</span>
                    <span className="tabular-nums font-bold">
                      - {formatSoles(totalPaid)}
                    </span>
                  </div>
                )}
                <div className="flex justify-between border-t border-zinc-200 pt-2 text-base font-black text-zinc-950">
                  <span>SALDO PENDIENTE:</span>
                  <span className="tabular-nums text-teal-800">
                    {formatSoles(balance)}
                  </span>
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Enviar toda su lista por WhatsApp */}
        <button
          type="button"
          onClick={() => handleShareDebtorWhatsApp(selectedSummary)}
          className="mt-4 flex w-full items-center justify-center gap-2 rounded-2xl bg-emerald-600 py-3.5 text-sm font-extrabold text-white shadow-xs transition hover:bg-emerald-700"
        >
          <Share2 className="h-4 w-4" />
          Enviar su lista completa por WhatsApp
        </button>
      </div>
    );
  }

  // ===========================================================================
  // VISTA 1: LISTA GENERAL DE DEUDORES (CUADERNO DE FIADOS)
  // ===========================================================================
  return (
    <div className="mx-auto max-w-2xl px-4 pt-4 pb-28 md:pb-10">
      <div className="mb-3 flex items-center justify-between gap-2">
        <div>
          <h2 className="text-xl font-extrabold text-zinc-950">
            Cuaderno de Fiados
          </h2>
          <p className="text-xs font-medium text-zinc-600">
            Toca a cualquier persona para ver su lista completa de productos y fechas
          </p>
        </div>
        <button
          type="button"
          onClick={() => {
            setShowNewPerson((prev) => !prev);
            setActionError(null);
          }}
          className="inline-flex shrink-0 items-center gap-1.5 rounded-xl bg-teal-700 px-3.5 py-2.5 text-xs font-extrabold text-white shadow-2xs hover:bg-teal-800"
        >
          <UserPlus className="h-4 w-4" />
          Nueva persona
        </button>
      </div>

      {/* Formulario rápido para abrir hoja a una persona nueva */}
      {showNewPerson && (
        <form
          onSubmit={handleCreatePerson}
          className="mb-4 space-y-3 rounded-2xl border-2 border-teal-600 bg-white p-4 shadow-sm"
        >
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-extrabold text-zinc-950">
              Abrir hoja de fiado para una persona
            </h3>
            <button
              type="button"
              onClick={() => setShowNewPerson(false)}
              className="rounded-lg p-1 text-zinc-400 hover:text-zinc-700"
            >
              <X className="h-5 w-5" />
            </button>
          </div>
          <input
            type="text"
            required
            autoFocus
            value={newName}
            onChange={(e) => setNewName(e.target.value)}
            placeholder="Nombre de la persona (ej. Sra. Carmen)"
            className="w-full rounded-xl border border-zinc-300 px-3.5 py-3 text-base font-semibold text-zinc-900 focus:border-teal-600 focus:outline-none"
          />
          <input
            type="text"
            value={newNotes}
            onChange={(e) => setNewNotes(e.target.value)}
            placeholder="Nota opcional (ej. vecina esquina, teléfono...)"
            className="w-full rounded-xl border border-zinc-300 px-3.5 py-2.5 text-sm text-zinc-900 focus:border-teal-600 focus:outline-none"
          />
          {actionError && (
            <p className="text-xs font-bold text-red-600">{actionError}</p>
          )}
          <button
            type="submit"
            disabled={submitting}
            className="flex w-full items-center justify-center gap-2 rounded-xl bg-teal-700 py-3 text-sm font-extrabold text-white hover:bg-teal-800"
          >
            {submitting && <Loader2 className="h-4 w-4 animate-spin" />}
            Crear hoja de fiado
          </button>
        </form>
      )}

      {/* Resumen general de deuda en la calle */}
      <div className="mb-4 flex items-center justify-between rounded-2xl border border-amber-300 bg-amber-50 px-4 py-3.5">
        <div>
          <span className="block text-[11px] font-extrabold tracking-wide text-amber-900 uppercase">
            Deudores activos
          </span>
          <span className="text-lg font-black text-zinc-950">
            {activeSummaries.length}{" "}
            {activeSummaries.length === 1 ? "persona" : "personas"}
          </span>
        </div>
        <div className="text-right">
          <span className="block text-[11px] font-extrabold tracking-wide text-amber-900 uppercase">
            Total por cobrar
          </span>
          <span className="tabular-nums text-2xl font-black text-amber-900">
            {formatSoles(totalStreetDebt)}
          </span>
        </div>
      </div>

      {/* Buscador y pestañas Activos / Ya pagaron */}
      <div className="mb-3 flex flex-col gap-2 sm:flex-row">
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-zinc-500" />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Buscar persona..."
            className="w-full rounded-xl border border-[#D6D1C4] bg-white py-2.5 pr-8 pl-10 text-sm font-semibold text-zinc-900 focus:border-teal-700 focus:outline-none"
          />
          {search && (
            <button
              type="button"
              onClick={() => setSearch("")}
              className="absolute top-1/2 right-2.5 -translate-y-1/2 text-zinc-400"
            >
              <X className="h-4 w-4" />
            </button>
          )}
        </div>

        <div className="grid shrink-0 grid-cols-2 rounded-xl border border-[#DCD7CA] bg-white p-0.5">
          <button
            type="button"
            onClick={() => setTab("active")}
            className={`rounded-lg px-3 py-2 text-xs font-extrabold transition ${
              tab === "active"
                ? "bg-amber-600 text-white"
                : "text-zinc-700"
            }`}
          >
            Deben ({activeSummaries.length})
          </button>
          <button
            type="button"
            onClick={() => setTab("settled")}
            className={`rounded-lg px-3 py-2 text-xs font-extrabold transition ${
              tab === "settled"
                ? "bg-teal-700 text-white"
                : "text-zinc-700"
            }`}
          >
            Pagados ({settledSummaries.length})
          </button>
        </div>
      </div>

      {visibleList.length === 0 ? (
        <div className="rounded-2xl border-2 border-dashed border-zinc-300 bg-white px-6 py-12 text-center">
          <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-2xl bg-amber-50 text-amber-700">
            <BookUser className="h-6 w-6" />
          </div>
          <p className="text-base font-extrabold text-zinc-900">
            {tab === "active"
              ? "No hay personas con fiado pendiente"
              : "Aún no hay hojas cerradas"}
          </p>
          <p className="mt-1 text-sm text-zinc-500">
            Cuando guardes una compra como <strong>📝 Fiado</strong> en la
            pestaña Cuenta (o toques <strong>“Nueva persona”</strong> arriba),
            aparecerá aquí su hoja con todos sus productos y fechas.
          </p>
        </div>
      ) : (
        <div className="space-y-2.5">
          {visibleList.map((summary) => (
            <button
              key={summary.debtor.id}
              type="button"
              onClick={() => setSelectedDebtorId(summary.debtor.id)}
              className="flex w-full items-center justify-between gap-3 rounded-2xl border border-[#E2DDD0] bg-white p-4 text-left shadow-2xs transition hover:border-amber-500 active:scale-[0.995]"
            >
              <div className="min-w-0 flex-1">
                <h3 className="truncate text-lg font-black text-zinc-950">
                  {summary.debtor.name}
                </h3>
                <p className="mt-0.5 text-xs font-semibold text-zinc-600">
                  Desde {formatShortDate(summary.debtor.started_at)} ·{" "}
                  {summary.itemsCount}{" "}
                  {summary.itemsCount === 1 ? "producto" : "productos"}
                </p>
                {summary.debtor.notes && (
                  <p className="mt-0.5 truncate text-xs text-zinc-500">
                    {summary.debtor.notes}
                  </p>
                )}
              </div>

              <div className="shrink-0 text-right">
                <span className="block text-[11px] font-extrabold text-zinc-500 uppercase">
                  {summary.debtor.is_settled ? "Pagado" : "Debe"}
                </span>
                <span
                  className={`tabular-nums text-2xl font-black ${
                    summary.debtor.is_settled
                      ? "text-emerald-700"
                      : "text-amber-700"
                  }`}
                >
                  {formatSoles(summary.balance)}
                </span>
                <span className="mt-0.5 block text-xs font-extrabold text-teal-800">
                  Abrir hoja →
                </span>
              </div>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
