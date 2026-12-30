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
  Recycle,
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
import { BottleDepositsPanel } from "./BottleDepositsPanel";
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
    bottleDeposits,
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
  const [section, setSection] = useState<"fiados" | "envases">("fiados");
  const [tab, setTab] = useState<"active" | "settled">("active");
  const [search, setSearch] = useState("");

  const [showNewPerson, setShowNewPerson] = useState(false);
  const [newName, setNewName] = useState("");
  const [newNotes, setNewNotes] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);

  const [activeSheetForm, setActiveSheetForm] = useState<
    | "none"
    | "add_item"
    | "add_payment"
    | "edit_person"
    | "confirm_settle"
    | "confirm_delete"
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

  const suggestedProducts = useMemo(() => {
    const q = itemDesc.trim();
    if (q.length < 2) return [];
    return products.filter((p) => matchesProductQuery(p, q)).slice(0, 4);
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
          `[Abono ${dateStr}] ${entry.description}: *- ${formatSoles(entry.amount)}*`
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

  // VISTA 2: LA HOJA DE CUADERNO DE UNA PERSONA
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
          className="mb-3 inline-flex items-center gap-1.5 rounded-xl border border-zinc-300 bg-white px-3.5 py-2 text-xs font-extrabold text-zinc-800 hover:bg-zinc-50 dark:border-[#2B3B4B] dark:bg-[#131C24] dark:text-slate-200"
        >
          <ArrowLeft className="h-4 w-4" />
          Volver a la lista de deudores
        </button>

        <div className="overflow-hidden rounded-3xl border-2 border-amber-300 bg-white shadow-sm dark:border-amber-700/70 dark:bg-[#131C24]">
          <div className="border-b-2 border-dashed border-amber-200 bg-amber-50/80 p-5 dark:border-amber-800/60 dark:bg-amber-950/30">
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0 flex-1">
                <span className="inline-flex items-center gap-1 text-[11px] font-extrabold tracking-wide text-amber-900 uppercase dark:text-amber-300">
                  <Calendar className="h-3.5 w-3.5" />
                  Cuenta desde: {formatShortDate(debtor.started_at)}
                </span>
                <h2 className="mt-1 text-2xl leading-tight font-black text-zinc-950 dark:text-slate-100">
                  {debtor.name}
                </h2>
                {debtor.notes && (
                  <p className="mt-1 text-xs font-semibold text-zinc-600 dark:text-slate-400">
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
                className="rounded-xl border border-amber-300 bg-white p-2 text-zinc-700 hover:bg-amber-100 dark:border-amber-700/60 dark:bg-[#1A2631] dark:text-slate-200"
              >
                <Pencil className="h-4 w-4" />
              </button>
            </div>

            <div className="mt-4 flex items-baseline justify-between rounded-2xl bg-zinc-900 px-4 py-3.5 text-white dark:border dark:border-[#2B3B4B] dark:bg-[#0B1116]">
              <span className="text-xs font-extrabold tracking-wide text-zinc-300 uppercase dark:text-slate-400">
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
                    className="flex items-center justify-center gap-1.5 rounded-xl bg-teal-700 py-2.5 text-xs font-extrabold text-white hover:bg-teal-800 dark:bg-teal-600 dark:hover:bg-teal-500"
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
                    className="flex items-center justify-center gap-1.5 rounded-xl border border-emerald-700 bg-emerald-50 py-2.5 text-xs font-extrabold text-emerald-950 hover:bg-emerald-100 dark:border-emerald-600 dark:bg-emerald-950/60 dark:text-emerald-200"
                  >
                    <Banknote className="h-4 w-4" />
                    Dejó abono
                  </button>

                  <button
                    type="button"
                    onClick={() => setActiveSheetForm("confirm_settle")}
                    className="col-span-2 flex items-center justify-center gap-1.5 rounded-xl border border-zinc-300 bg-white py-2.5 text-xs font-extrabold text-zinc-900 hover:bg-zinc-100 sm:col-span-1 dark:border-[#2B3B4B] dark:bg-[#1A2631] dark:text-slate-200"
                  >
                    <CheckCircle2 className="h-4 w-4 text-emerald-700 dark:text-emerald-400" />
                    Canceló todo
                  </button>
                </>
              ) : (
                <button
                  type="button"
                  onClick={() => void reopenDebtorAccount(debtor.id)}
                  className="col-span-2 rounded-xl bg-teal-700 py-2.5 text-xs font-extrabold text-white dark:bg-teal-600"
                >
                  Reabrir esta hoja
                </button>
              )}
            </div>
          </div>

          {activeSheetForm === "edit_person" && (
            <form
              onSubmit={handleSavePersonInfo}
              className="space-y-2.5 border-b border-amber-200 bg-[#FAFAF7] p-4 dark:border-[#243240] dark:bg-[#1A2631]"
            >
              <p className="text-xs font-extrabold text-zinc-800 dark:text-slate-200">
                Editar datos de la persona
              </p>
              <input
                type="text"
                required
                value={editPersonName}
                onChange={(e) => setEditPersonName(e.target.value)}
                placeholder="Nombre"
                className="w-full rounded-xl border border-zinc-300 bg-white px-3.5 py-2.5 text-sm font-bold text-zinc-900 focus:border-teal-600 focus:outline-none dark:border-[#2B3B4B] dark:bg-[#131C24] dark:text-slate-100"
              />
              <input
                type="text"
                value={editPersonNotes}
                onChange={(e) => setEditPersonNotes(e.target.value)}
                placeholder="Referencia (ej. vecina casa verde)"
                className="w-full rounded-xl border border-zinc-300 bg-white px-3.5 py-2 text-xs text-zinc-900 focus:border-teal-600 focus:outline-none dark:border-[#2B3B4B] dark:bg-[#131C24] dark:text-slate-100"
              />
              <div className="flex justify-between pt-1">
                <button
                  type="button"
                  onClick={() => setActiveSheetForm("confirm_delete")}
                  className="text-xs font-bold text-red-600 hover:underline dark:text-red-400"
                >
                  Eliminar hoja completa
                </button>
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => setActiveSheetForm("none")}
                    className="rounded-lg bg-white px-3 py-1.5 text-xs font-bold text-zinc-700 dark:bg-[#131C24] dark:text-slate-300"
                  >
                    Cancelar
                  </button>
                  <button
                    type="submit"
                    disabled={submitting}
                    className="rounded-lg bg-teal-700 px-3.5 py-1.5 text-xs font-extrabold text-white dark:bg-teal-600"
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
              className="space-y-2.5 border-b border-teal-200 bg-teal-50/60 p-4 dark:border-teal-800/60 dark:bg-teal-950/35"
            >
              <div className="flex items-center justify-between">
                <p className="text-xs font-extrabold text-teal-950 dark:text-teal-200">
                  Apuntar producto en la lista de {debtor.name}
                </p>
                <button
                  type="button"
                  onClick={() => setActiveSheetForm("none")}
                  className="text-xs font-bold text-zinc-500 dark:text-slate-400"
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
                  className="min-w-0 flex-1 rounded-xl border border-zinc-300 bg-white px-3.5 py-2.5 text-sm font-semibold text-zinc-900 focus:border-teal-600 focus:outline-none dark:border-[#2B3B4B] dark:bg-[#1A2631] dark:text-slate-100"
                />
                <div className="relative w-28 shrink-0">
                  <span className="pointer-events-none absolute top-1/2 left-2.5 -translate-y-1/2 text-xs font-extrabold text-zinc-500 dark:text-slate-400">
                    S/
                  </span>
                  <input
                    type="text"
                    inputMode="decimal"
                    required
                    value={itemPriceText}
                    onChange={(e) => setItemPriceText(e.target.value)}
                    placeholder="0.00"
                    className="tabular-nums w-full rounded-xl border border-zinc-300 bg-white py-2.5 pr-2.5 pl-7 text-sm font-extrabold text-zinc-900 focus:border-teal-600 focus:outline-none dark:border-[#2B3B4B] dark:bg-[#1A2631] dark:text-slate-100"
                  />
                </div>
              </div>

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
                      className="rounded-lg border border-teal-300 bg-white px-2.5 py-1 text-xs font-bold text-teal-900 hover:bg-teal-100 dark:border-teal-700 dark:bg-[#131C24] dark:text-teal-300"
                    >
                      {p.name} · {formatSoles(p.display_price)}
                    </button>
                  ))}
                </div>
              )}

              <button
                type="submit"
                disabled={submitting}
                className="flex w-full items-center justify-center gap-1.5 rounded-xl bg-teal-700 py-2.5 text-xs font-extrabold text-white hover:bg-teal-800 dark:bg-teal-600"
              >
                {submitting && <Loader2 className="h-4 w-4 animate-spin" />}
                Añadir a su lista
              </button>
            </form>
          )}

          {activeSheetForm === "add_payment" && (
            <form
              onSubmit={handleAddPaymentToSheet}
              className="space-y-2.5 border-b border-emerald-200 bg-emerald-50/70 p-4 dark:border-emerald-800/60 dark:bg-emerald-950/35"
            >
              <div className="flex items-center justify-between">
                <p className="text-xs font-extrabold text-emerald-950 dark:text-emerald-200">
                  Registrar pago parcial / abono
                </p>
                <button
                  type="button"
                  onClick={() => setActiveSheetForm("none")}
                  className="text-xs font-bold text-zinc-500 dark:text-slate-400"
                >
                  Cerrar
                </button>
              </div>
              <div className="flex gap-2">
                <div className="relative w-32 shrink-0">
                  <span className="pointer-events-none absolute top-1/2 left-2.5 -translate-y-1/2 text-xs font-extrabold text-zinc-500 dark:text-slate-400">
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
                    className="tabular-nums w-full rounded-xl border border-zinc-300 bg-white py-2.5 pr-2.5 pl-7 text-sm font-extrabold text-zinc-900 focus:border-emerald-600 focus:outline-none dark:border-[#2B3B4B] dark:bg-[#1A2631] dark:text-slate-100"
                  />
                </div>
                <input
                  type="text"
                  value={paymentNote}
                  onChange={(e) => setPaymentNote(e.target.value)}
                  placeholder="Nota (ej. Efectivo, Yape...)"
                  className="min-w-0 flex-1 rounded-xl border border-zinc-300 bg-white px-3 py-2.5 text-sm text-zinc-900 focus:border-emerald-600 focus:outline-none dark:border-[#2B3B4B] dark:bg-[#1A2631] dark:text-slate-100"
                />
              </div>
              <button
                type="submit"
                disabled={submitting}
                className="flex w-full items-center justify-center gap-1.5 rounded-xl bg-emerald-700 py-2.5 text-xs font-extrabold text-white hover:bg-emerald-800 dark:bg-emerald-600"
              >
                {submitting && <Loader2 className="h-4 w-4 animate-spin" />}
                Descontar abono de su deuda
              </button>
            </form>
          )}

          {activeSheetForm === "confirm_settle" && (
            <div className="flex items-center justify-between gap-3 border-b border-emerald-200 bg-emerald-50 p-4 dark:border-emerald-800/60 dark:bg-emerald-950/50">
              <span className="text-xs font-bold text-emerald-950 dark:text-emerald-200">
                ¿Marcar toda la deuda ({formatSoles(balance)}) de{" "}
                <strong>{debtor.name}</strong> como pagada?
              </span>
              <div className="flex shrink-0 gap-2">
                <button
                  type="button"
                  onClick={() => setActiveSheetForm("none")}
                  className="rounded-lg bg-white px-3 py-1.5 text-xs font-bold text-zinc-700 dark:bg-[#131C24] dark:text-slate-200"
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
            <div className="flex items-center justify-between gap-3 border-b border-red-200 bg-red-50 p-4 dark:border-red-800 dark:bg-red-950/60">
              <span className="text-xs font-bold text-red-950 dark:text-red-200">
                ¿Eliminar por completo la hoja de <strong>{debtor.name}</strong>?
              </span>
              <div className="flex shrink-0 gap-2">
                <button
                  type="button"
                  onClick={() => setActiveSheetForm("none")}
                  className="rounded-lg bg-white px-3 py-1.5 text-xs font-bold text-zinc-700 dark:bg-[#131C24] dark:text-slate-200"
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
            <div className="border-b border-red-200 bg-red-50 px-4 py-2.5 text-xs font-bold text-red-700 dark:border-red-800 dark:bg-red-950/60 dark:text-red-300">
              {actionError}
            </div>
          )}

          {/* LA LISTA GRANDOTA DE PRODUCTO - PRECIO Y FECHA */}
          <div className="bg-white dark:bg-[#131C24]">
            <div className="flex items-center justify-between border-b border-zinc-200 bg-zinc-50 px-5 py-2 text-[11px] font-extrabold tracking-wide text-zinc-500 uppercase dark:border-[#243240] dark:bg-[#1A2631] dark:text-slate-400">
              <span>Fecha · Producto</span>
              <span>Precio</span>
            </div>

            {entries.length === 0 ? (
              <div className="px-6 py-10 text-center text-sm font-medium text-zinc-500 dark:text-slate-400">
                Todavía no hay productos apuntados en esta hoja. Toca{" "}
                <strong>“Apuntar producto”</strong> arriba o guarda una venta
                como <strong>Fiado</strong> desde la pestaña Cuenta.
              </div>
            ) : (
              <div className="divide-y divide-zinc-200/80 dark:divide-[#202D3A]">
                {entries.map((entry) => {
                  const isPayment = entry.entry_type === "payment";
                  const confirmingRow = deletingEntryId === entry.id;

                  return (
                    <div
                      key={entry.id}
                      className={`flex items-center justify-between gap-3 px-5 py-3 ${
                        isPayment
                          ? "bg-emerald-50/60 dark:bg-emerald-950/25"
                          : "bg-white dark:bg-[#131C24]"
                      }`}
                    >
                      <div className="min-w-0 flex-1">
                        <span className="block text-[11px] font-bold text-zinc-500 dark:text-slate-400">
                          {formatRowDateTime(entry.acquired_at)}
                        </span>
                        <p
                          className={`text-[15px] leading-snug font-extrabold ${
                            isPayment
                              ? "text-emerald-900 dark:text-emerald-300"
                              : "text-zinc-950 dark:text-slate-100"
                          }`}
                        >
                          {entry.description}
                        </p>
                      </div>

                      <div className="flex shrink-0 items-center gap-2">
                        <span
                          className={`tabular-nums text-base font-black ${
                            isPayment
                              ? "text-emerald-700 dark:text-emerald-400"
                              : "text-zinc-950 dark:text-slate-100"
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
                            className="rounded-lg p-1 text-zinc-300 hover:bg-red-50 hover:text-red-600 dark:text-slate-600 dark:hover:bg-red-950/50 dark:hover:text-red-400"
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
                              className="rounded bg-zinc-100 px-1.5 py-1 text-[11px] font-bold text-zinc-600 dark:bg-[#1A2631] dark:text-slate-300"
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

            {entries.length > 0 && (
              <div className="space-y-1 border-t-2 border-zinc-200 bg-[#FAFAF7] px-5 py-4 text-sm dark:border-[#243240] dark:bg-[#1A2631]">
                <div className="flex justify-between font-semibold text-zinc-600 dark:text-slate-400">
                  <span>Suma de productos ({selectedSummary.itemsCount}):</span>
                  <span className="tabular-nums font-bold text-zinc-900 dark:text-slate-100">
                    {formatSoles(totalItems)}
                  </span>
                </div>
                {totalPaid > 0 && (
                  <div className="flex justify-between font-semibold text-emerald-800 dark:text-emerald-400">
                    <span>Abonos / pagos recibidos:</span>
                    <span className="tabular-nums font-bold">
                      - {formatSoles(totalPaid)}
                    </span>
                  </div>
                )}
                <div className="flex justify-between border-t border-zinc-200 pt-2 text-base font-black text-zinc-950 dark:border-[#2B3B4B] dark:text-white">
                  <span>SALDO PENDIENTE:</span>
                  <span className="tabular-nums text-teal-800 dark:text-teal-300">
                    {formatSoles(balance)}
                  </span>
                </div>
              </div>
            )}
          </div>
        </div>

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

  // VISTA 1: LISTA GENERAL DE DEUDORES + ENVASES EN GARANTÍA
  const pendingDepositsCount = bottleDeposits.filter(
    (b) => b.status === "pending"
  ).length;

  return (
    <div className="mx-auto max-w-2xl px-4 pt-4 pb-28 md:pb-10">
      {/* Selector superior: Fiados vs Envases retornables */}
      <div className="mb-4 grid grid-cols-2 rounded-2xl border border-[#E2DDD0] bg-white p-1 shadow-2xs dark:border-[#243240] dark:bg-[#131C24]">
        <button
          type="button"
          onClick={() => setSection("fiados")}
          className={`inline-flex items-center justify-center gap-1.5 rounded-xl py-2.5 text-xs font-extrabold transition ${
            section === "fiados"
              ? "bg-amber-600 text-white shadow-2xs"
              : "text-zinc-700 dark:text-slate-300"
          }`}
        >
          <BookUser className="h-4 w-4" />
          Fiados ({activeSummaries.length})
        </button>
        <button
          type="button"
          onClick={() => setSection("envases")}
          className={`inline-flex items-center justify-center gap-1.5 rounded-xl py-2.5 text-xs font-extrabold transition ${
            section === "envases"
              ? "bg-sky-700 text-white shadow-2xs dark:bg-sky-600"
              : "text-zinc-700 dark:text-slate-300"
          }`}
        >
          <Recycle className="h-4 w-4" />
          Envases ({pendingDepositsCount})
        </button>
      </div>

      {section === "envases" ? (
        <BottleDepositsPanel />
      ) : (
        <>
          <div className="mb-3 flex items-center justify-between gap-2">
            <div>
              <h2 className="text-xl font-extrabold text-zinc-950 dark:text-slate-100">
                Cuaderno de Fiados
              </h2>
              <p className="text-xs font-medium text-zinc-600 dark:text-slate-400">
                Toca a cualquier persona para ver su lista completa de productos y fechas
              </p>
            </div>
            <button
              type="button"
              onClick={() => {
                setShowNewPerson((prev) => !prev);
                setActionError(null);
              }}
              className="inline-flex shrink-0 items-center gap-1.5 rounded-xl bg-teal-700 px-3.5 py-2.5 text-xs font-extrabold text-white shadow-2xs hover:bg-teal-800 dark:bg-teal-600 dark:hover:bg-teal-500"
            >
              <UserPlus className="h-4 w-4" />
              Nueva persona
            </button>
          </div>

      {showNewPerson && (
        <form
          onSubmit={handleCreatePerson}
          className="mb-4 space-y-3 rounded-2xl border-2 border-teal-600 bg-white p-4 shadow-sm dark:border-teal-500 dark:bg-[#131C24]"
        >
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-extrabold text-zinc-950 dark:text-slate-100">
              Abrir hoja de fiado para una persona
            </h3>
            <button
              type="button"
              onClick={() => setShowNewPerson(false)}
              className="rounded-lg p-1 text-zinc-400 hover:text-zinc-700 dark:text-slate-400"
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
            className="w-full rounded-xl border border-zinc-300 bg-white px-3.5 py-3 text-base font-semibold text-zinc-900 focus:border-teal-600 focus:outline-none dark:border-[#2B3B4B] dark:bg-[#1A2631] dark:text-slate-100"
          />
          <input
            type="text"
            value={newNotes}
            onChange={(e) => setNewNotes(e.target.value)}
            placeholder="Nota opcional (ej. vecina esquina, teléfono...)"
            className="w-full rounded-xl border border-zinc-300 bg-white px-3.5 py-2.5 text-sm text-zinc-900 focus:border-teal-600 focus:outline-none dark:border-[#2B3B4B] dark:bg-[#1A2631] dark:text-slate-100"
          />
          {actionError && (
            <p className="text-xs font-bold text-red-600 dark:text-red-400">
              {actionError}
            </p>
          )}
          <button
            type="submit"
            disabled={submitting}
            className="flex w-full items-center justify-center gap-2 rounded-xl bg-teal-700 py-3 text-sm font-extrabold text-white hover:bg-teal-800 dark:bg-teal-600"
          >
            {submitting && <Loader2 className="h-4 w-4 animate-spin" />}
            Crear hoja de fiado
          </button>
        </form>
      )}

      <div className="mb-4 flex items-center justify-between rounded-2xl border border-amber-300 bg-amber-50 px-4 py-3.5 dark:border-amber-700/60 dark:bg-amber-950/40">
        <div>
          <span className="block text-[11px] font-extrabold tracking-wide text-amber-900 uppercase dark:text-amber-300">
            Deudores activos
          </span>
          <span className="text-lg font-black text-zinc-950 dark:text-slate-100">
            {activeSummaries.length}{" "}
            {activeSummaries.length === 1 ? "persona" : "personas"}
          </span>
        </div>
        <div className="text-right">
          <span className="block text-[11px] font-extrabold tracking-wide text-amber-900 uppercase dark:text-amber-300">
            Total por cobrar
          </span>
          <span className="tabular-nums text-2xl font-black text-amber-900 dark:text-amber-300">
            {formatSoles(totalStreetDebt)}
          </span>
        </div>
      </div>

      <div className="mb-3 flex flex-col gap-2 sm:flex-row">
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-zinc-500 dark:text-slate-400" />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Buscar persona..."
            className="w-full rounded-xl border border-[#D6D1C4] bg-white py-2.5 pr-8 pl-10 text-sm font-semibold text-zinc-900 focus:border-teal-700 focus:outline-none dark:border-[#2B3B4B] dark:bg-[#131C24] dark:text-slate-100"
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

        <div className="grid shrink-0 grid-cols-2 rounded-xl border border-[#DCD7CA] bg-white p-0.5 dark:border-[#243240] dark:bg-[#131C24]">
          <button
            type="button"
            onClick={() => setTab("active")}
            className={`rounded-lg px-3 py-2 text-xs font-extrabold transition ${
              tab === "active"
                ? "bg-amber-600 text-white"
                : "text-zinc-700 dark:text-slate-300"
            }`}
          >
            Deben ({activeSummaries.length})
          </button>
          <button
            type="button"
            onClick={() => setTab("settled")}
            className={`rounded-lg px-3 py-2 text-xs font-extrabold transition ${
              tab === "settled"
                ? "bg-teal-700 text-white dark:bg-teal-600"
                : "text-zinc-700 dark:text-slate-300"
            }`}
          >
            Pagados ({settledSummaries.length})
          </button>
        </div>
      </div>

      {visibleList.length === 0 ? (
        <div className="rounded-2xl border-2 border-dashed border-zinc-300 bg-white px-6 py-12 text-center dark:border-[#2B3B4B] dark:bg-[#131C24]">
          <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-2xl bg-amber-50 text-amber-700 dark:bg-amber-950/60 dark:text-amber-300">
            <BookUser className="h-6 w-6" />
          </div>
          <p className="text-base font-extrabold text-zinc-900 dark:text-slate-100">
            {tab === "active"
              ? "No hay personas con fiado pendiente"
              : "Aún no hay hojas cerradas"}
          </p>
          <p className="mt-1 text-sm text-zinc-500 dark:text-slate-400">
            Cuando guardes una compra como <strong>Fiado</strong> en la pestaña
            Cuenta (o toques <strong>“Nueva persona”</strong> arriba), aparecerá
            aquí su hoja con todos sus productos y fechas.
          </p>
        </div>
      ) : (
        <div className="space-y-2.5">
          {visibleList.map((summary) => (
            <button
              key={summary.debtor.id}
              type="button"
              onClick={() => setSelectedDebtorId(summary.debtor.id)}
              className="flex w-full items-center justify-between gap-3 rounded-2xl border border-[#E2DDD0] bg-white p-4 text-left shadow-2xs transition hover:border-amber-500 active:scale-[0.995] dark:border-[#243240] dark:bg-[#131C24] dark:hover:border-amber-500"
            >
              <div className="min-w-0 flex-1">
                <h3 className="truncate text-lg font-black text-zinc-950 dark:text-slate-100">
                  {summary.debtor.name}
                </h3>
                <p className="mt-0.5 text-xs font-semibold text-zinc-600 dark:text-slate-400">
                  Desde {formatShortDate(summary.debtor.started_at)} ·{" "}
                  {summary.itemsCount}{" "}
                  {summary.itemsCount === 1 ? "producto" : "productos"}
                </p>
                {summary.debtor.notes && (
                  <p className="mt-0.5 truncate text-xs text-zinc-500 dark:text-slate-400">
                    {summary.debtor.notes}
                  </p>
                )}
              </div>

              <div className="shrink-0 text-right">
                <span className="block text-[11px] font-extrabold text-zinc-500 uppercase dark:text-slate-400">
                  {summary.debtor.is_settled ? "Pagado" : "Debe"}
                </span>
                <span
                  className={`tabular-nums text-2xl font-black ${
                    summary.debtor.is_settled
                      ? "text-emerald-700 dark:text-emerald-400"
                      : "text-amber-700 dark:text-amber-300"
                  }`}
                >
                  {formatSoles(summary.balance)}
                </span>
                <span className="mt-0.5 block text-xs font-extrabold text-teal-800 dark:text-teal-300">
                  Abrir hoja →
                </span>
              </div>
            </button>
          ))}
        </div>
      )}
        </>
      )}
    </div>
  );
}
