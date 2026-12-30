"use client";

import React, { useMemo, useState } from "react";
import {
  CheckCircle2,
  Loader2,
  Plus,
  Recycle,
  Trash2,
  X,
} from "lucide-react";
import { formatSoles, parseSolesInput, roundMoney } from "@/lib/pricing";
import { useStore } from "@/modules/store/StoreContext";

function formatDateTime(iso: string): string {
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

export function BottleDepositsPanel() {
  const {
    bottleDeposits,
    createBottleDeposit,
    returnBottleDeposit,
    deleteBottleDeposit,
  } = useStore();

  const [subTab, setSubTab] = useState<"pending" | "returned">("pending");
  const [showAddForm, setShowAddForm] = useState(false);
  const [customerName, setCustomerName] = useState("");
  const [productName, setProductName] = useState("Gaseosa Retornable 2 L");
  const [qtyText, setQtyText] = useState("1");
  const [depositText, setDepositText] = useState("2");
  const [notes, setNotes] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const pendingList = useMemo(
    () => bottleDeposits.filter((b) => b.status === "pending"),
    [bottleDeposits]
  );

  const returnedList = useMemo(
    () => bottleDeposits.filter((b) => b.status === "returned"),
    [bottleDeposits]
  );

  const { totalHeldMoney, totalPendingBottles } = useMemo(() => {
    let money = 0;
    let bottles = 0;
    for (const b of pendingList) {
      const remaining = Math.max(0, b.quantity - b.returned_quantity);
      bottles += remaining;
      money += remaining * b.deposit_per_bottle;
    }
    return {
      totalHeldMoney: roundMoney(money),
      totalPendingBottles: bottles,
    };
  }, [pendingList]);

  async function handleAddManual(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    const qty = Math.max(1, Math.round(Number(qtyText) || 1));
    const perBottle = parseSolesInput(depositText);
    if (!Number.isFinite(perBottle) || perBottle <= 0) {
      setError("Escribe un monto válido (S/ 1 o S/ 2).");
      return;
    }
    setSubmitting(true);
    try {
      await createBottleDeposit({
        customer_name: customerName.trim() || "Cliente mostrador",
        product_name: productName.trim() || "Envase retornable",
        quantity: qty,
        deposit_per_bottle: perBottle,
        notes: notes.trim() || undefined,
      });
      setCustomerName("");
      setQtyText("1");
      setNotes("");
      setShowAddForm(false);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "No se pudo anotar el envase."
      );
    } finally {
      setSubmitting(false);
    }
  }

  async function handleReturn(id: string, qty: number) {
    setBusyId(id);
    setError(null);
    try {
      await returnBottleDeposit(id, qty);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "No se pudo marcar devolución."
      );
    } finally {
      setBusyId(null);
    }
  }

  const visibleList = subTab === "pending" ? pendingList : returnedList;

  return (
    <div className="space-y-4">
      {/* Resumen de garantías retenidas */}
      <div className="flex items-center justify-between gap-3 rounded-2xl border border-sky-300 bg-sky-50 px-4 py-3.5 dark:border-sky-800/60 dark:bg-sky-950/40">
        <div>
          <span className="block text-[11px] font-extrabold tracking-wide text-sky-900 uppercase dark:text-sky-300">
            Botellas prestadas
          </span>
          <span className="text-lg font-black text-zinc-950 dark:text-slate-100">
            {totalPendingBottles}{" "}
            {totalPendingBottles === 1 ? "envase" : "envases"}
          </span>
        </div>

        <div className="text-right">
          <span className="block text-[11px] font-extrabold tracking-wide text-sky-900 uppercase dark:text-sky-300">
            Garantía retenida
          </span>
          <span className="tabular-nums text-2xl font-black text-sky-800 dark:text-sky-300">
            {formatSoles(totalHeldMoney)}
          </span>
        </div>
      </div>

      {/* Controles y filtro */}
      <div className="flex items-center justify-between gap-2">
        <div className="grid flex-1 grid-cols-2 rounded-xl border border-[#E2DDD0] bg-white p-1 dark:border-[#243240] dark:bg-[#131C24]">
          <button
            type="button"
            onClick={() => setSubTab("pending")}
            className={`rounded-lg py-2 text-xs font-extrabold transition ${
              subTab === "pending"
                ? "bg-sky-700 text-white dark:bg-sky-600"
                : "text-zinc-600 dark:text-slate-400"
            }`}
          >
            Por devolver ({pendingList.length})
          </button>
          <button
            type="button"
            onClick={() => setSubTab("returned")}
            className={`rounded-lg py-2 text-xs font-extrabold transition ${
              subTab === "returned"
                ? "bg-emerald-700 text-white dark:bg-emerald-600"
                : "text-zinc-600 dark:text-slate-400"
            }`}
          >
            Devueltos ({returnedList.length})
          </button>
        </div>

        <button
          type="button"
          onClick={() => setShowAddForm((prev) => !prev)}
          className="inline-flex shrink-0 items-center gap-1 rounded-xl bg-sky-700 px-3 py-2.5 text-xs font-extrabold text-white hover:bg-sky-800 dark:bg-sky-600"
        >
          <Plus className="h-4 w-4" />
          Anotar
        </button>
      </div>

      {error && (
        <div className="rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs font-bold text-red-700 dark:border-red-800 dark:bg-red-950/60 dark:text-red-300">
          {error}
        </div>
      )}

      {/* Formulario rápido manual */}
      {showAddForm && (
        <form
          onSubmit={handleAddManual}
          className="space-y-3 rounded-2xl border-2 border-sky-600 bg-white p-4 shadow-sm dark:border-sky-500 dark:bg-[#131C24]"
        >
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-extrabold text-zinc-950 dark:text-slate-100">
              Anotar garantía de envase
            </h3>
            <button
              type="button"
              onClick={() => setShowAddForm(false)}
              className="rounded-lg p-1 text-zinc-400"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          <input
            type="text"
            autoCapitalize="words"
            value={customerName}
            onChange={(e) => setCustomerName(e.target.value)}
            placeholder="Nombre del cliente (opcional — ej. Sra. Rosa)"
            className="w-full rounded-xl border border-zinc-300 bg-white px-3.5 py-2.5 text-sm font-semibold text-zinc-900 focus:border-sky-600 focus:outline-none dark:border-[#2B3B4B] dark:bg-[#1A2631] dark:text-slate-100"
          />

          <input
            type="text"
            autoCapitalize="words"
            value={productName}
            onChange={(e) => setProductName(e.target.value)}
            placeholder="Tipo de botella (ej. Gaseosa Retornable 2 L)"
            className="w-full rounded-xl border border-zinc-300 bg-white px-3.5 py-2.5 text-sm font-semibold text-zinc-900 focus:border-sky-600 focus:outline-none dark:border-[#2B3B4B] dark:bg-[#1A2631] dark:text-slate-100"
          />

          <div className="grid grid-cols-2 gap-2">
            <div>
              <label className="mb-1 block text-xs font-bold text-zinc-700 dark:text-slate-300">
                Cantidad de botellas
              </label>
              <input
                type="number"
                min={1}
                value={qtyText}
                onChange={(e) => setQtyText(e.target.value)}
                className="tabular-nums w-full rounded-xl border border-zinc-300 bg-white px-3 py-2 text-sm font-extrabold text-zinc-900 dark:border-[#2B3B4B] dark:bg-[#1A2631] dark:text-slate-100"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-bold text-zinc-700 dark:text-slate-300">
                Garantía c/u
              </label>
              <div className="flex gap-1.5">
                {["1", "2"].map((val) => (
                  <button
                    key={val}
                    type="button"
                    onClick={() => setDepositText(val)}
                    className={`flex-1 rounded-xl border py-2 text-xs font-extrabold ${
                      depositText === val
                        ? "border-sky-700 bg-sky-700 text-white"
                        : "border-zinc-300 bg-[#FAFAF7] text-zinc-800 dark:border-[#2B3B4B] dark:bg-[#1A2631] dark:text-slate-200"
                    }`}
                  >
                    S/ {val}
                  </button>
                ))}
              </div>
            </div>
          </div>

          <input
            type="text"
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder="Nota opcional (ej. vidrio chiquito)"
            className="w-full rounded-xl border border-zinc-200 bg-white px-3.5 py-2 text-xs text-zinc-900 dark:border-[#2B3B4B] dark:bg-[#1A2631] dark:text-slate-100"
          />

          <button
            type="submit"
            disabled={submitting}
            className="flex w-full items-center justify-center gap-2 rounded-xl bg-sky-700 py-3 text-sm font-extrabold text-white hover:bg-sky-800 disabled:opacity-60"
          >
            {submitting && <Loader2 className="h-4 w-4 animate-spin" />}
            Guardar garantía de envase
          </button>
        </form>
      )}

      {/* Lista de envases */}
      {visibleList.length === 0 ? (
        <div className="rounded-2xl border-2 border-dashed border-zinc-200 bg-white px-6 py-10 text-center dark:border-[#2B3B4B] dark:bg-[#131C24]">
          <Recycle className="mx-auto mb-2.5 h-8 w-8 text-sky-600 dark:text-sky-400" />
          <p className="text-sm font-extrabold text-zinc-900 dark:text-slate-100">
            {subTab === "pending"
              ? "No hay envases pendientes de devolución"
              : "Aún no hay envases marcados como devueltos"}
          </p>
          <p className="mt-1 text-xs text-zinc-500 dark:text-slate-400">
            Cuando cobres una gaseosa retornable sin envase en Cuenta, aparecerá
            aquí automáticamente para que sepas cuánto devolver al cliente.
          </p>
        </div>
      ) : (
        <div className="space-y-2.5">
          {visibleList.map((dep) => {
            const remaining = Math.max(0, dep.quantity - dep.returned_quantity);
            const pendingAmount = roundMoney(remaining * dep.deposit_per_bottle);
            const totalOriginal = roundMoney(
              dep.quantity * dep.deposit_per_bottle
            );

            return (
              <div
                key={dep.id}
                className="rounded-2xl border border-[#E2DDD0] bg-white p-4 shadow-2xs dark:border-[#243240] dark:bg-[#131C24]"
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <h4 className="text-base font-extrabold text-zinc-950 dark:text-slate-100">
                        {dep.customer_name}
                      </h4>
                      <span className="text-[11px] font-bold text-zinc-500 dark:text-slate-400">
                        {formatDateTime(dep.created_at)}
                      </span>
                    </div>
                    <p className="mt-0.5 text-sm font-bold text-sky-900 dark:text-sky-300">
                      {dep.product_name}
                    </p>
                    <p className="mt-0.5 text-xs font-semibold text-zinc-600 dark:text-slate-400">
                      {dep.status === "pending"
                        ? `Faltan ${remaining} de ${dep.quantity} ${
                            dep.quantity === 1 ? "botella" : "botellas"
                          } · ${formatSoles(dep.deposit_per_bottle)} c/u`
                        : `Devueltas ${dep.quantity} ${
                            dep.quantity === 1 ? "botella" : "botellas"
                          } · Entregado ${formatSoles(totalOriginal)}`}
                    </p>
                    {dep.notes && (
                      <p className="mt-1 text-xs text-zinc-500 dark:text-slate-400">
                        Nota: {dep.notes}
                      </p>
                    )}
                  </div>

                  <div className="shrink-0 text-right">
                    <span
                      className={`tabular-nums block text-xl font-black ${
                        dep.status === "pending"
                          ? "text-sky-800 dark:text-sky-300"
                          : "text-emerald-700 dark:text-emerald-400"
                      }`}
                    >
                      {formatSoles(
                        dep.status === "pending" ? pendingAmount : totalOriginal
                      )}
                    </span>
                    <span className="text-[10px] font-extrabold uppercase text-zinc-500 dark:text-slate-400">
                      {dep.status === "pending" ? "Por devolver" : "Devuelto"}
                    </span>
                  </div>
                </div>

                <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-zinc-100 pt-3 dark:border-[#202D3A]">
                  {dep.status === "pending" ? (
                    <div className="flex flex-1 flex-wrap gap-2">
                      <button
                        type="button"
                        disabled={busyId === dep.id}
                        onClick={() => void handleReturn(dep.id, remaining)}
                        className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl bg-emerald-600 px-3 py-2.5 text-xs font-extrabold text-white hover:bg-emerald-700 disabled:opacity-60"
                      >
                        <CheckCircle2 className="h-4 w-4" />
                        Trajo {remaining === 1 ? "envase" : `todos (${remaining})`} → Devolver{" "}
                        {formatSoles(pendingAmount)}
                      </button>

                      {remaining > 1 && (
                        <button
                          type="button"
                          disabled={busyId === dep.id}
                          onClick={() => void handleReturn(dep.id, 1)}
                          className="rounded-xl border border-emerald-600 bg-emerald-50 px-3 py-2.5 text-xs font-extrabold text-emerald-900 hover:bg-emerald-100 dark:border-emerald-500 dark:bg-emerald-950/60 dark:text-emerald-200"
                        >
                          Trajo 1 ({formatSoles(dep.deposit_per_bottle)})
                        </button>
                      )}
                    </div>
                  ) : (
                    <span className="text-xs font-bold text-emerald-700 dark:text-emerald-400">
                      {dep.returned_at
                        ? `Devuelto el ${formatDateTime(dep.returned_at)}`
                        : "Garantía devuelta"}
                    </span>
                  )}

                  <button
                    type="button"
                    onClick={() => void deleteBottleDeposit(dep.id)}
                    aria-label="Eliminar registro"
                    className="rounded-xl p-2 text-zinc-400 hover:bg-red-50 hover:text-red-600 dark:text-slate-500 dark:hover:bg-red-950/50 dark:hover:text-red-400"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
