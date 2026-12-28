"use client";

import React, { useState } from "react";
import {
  Check,
  Clock,
  Loader2,
  Pencil,
  Share2,
  Store,
  Trash2,
  User,
  X,
} from "lucide-react";
import { formatSoles } from "@/lib/pricing";
import type { PaymentMethod, SaleRecord } from "@/types/database";

export const PAYMENT_LABELS: Record<
  PaymentMethod,
  { label: string; badgeClass: string }
> = {
  cash: {
    label: "Efectivo",
    badgeClass:
      "bg-emerald-100 text-emerald-900 border-emerald-200 dark:bg-emerald-950/70 dark:text-emerald-300 dark:border-emerald-800/60",
  },
  yape_plin: {
    label: "Yape / Plin",
    badgeClass:
      "bg-purple-100 text-purple-900 border-purple-200 dark:bg-purple-950/70 dark:text-purple-300 dark:border-purple-800/60",
  },
  credit: {
    label: "Fiado (Pendiente)",
    badgeClass:
      "bg-amber-100 text-amber-950 border-amber-300 dark:bg-amber-950/70 dark:text-amber-300 dark:border-amber-700/60",
  },
};

export function formatPeruDateTime(iso: string): {
  dateLabel: string;
  timeLabel: string;
  fullLabel: string;
} {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) {
    return { dateLabel: "", timeLabel: "", fullLabel: "" };
  }

  const dateLabel = d.toLocaleDateString("es-PE", {
    weekday: "short",
    day: "2-digit",
    month: "short",
    year: "numeric",
  });

  const timeLabel = d.toLocaleTimeString("es-PE", {
    hour: "2-digit",
    minute: "2-digit",
    hour12: true,
  });

  return {
    dateLabel,
    timeLabel,
    fullLabel: `${dateLabel} · ${timeLabel}`,
  };
}

interface SaleReceiptModalProps {
  sale: SaleRecord;
  storeName: string;
  onClose: () => void;
  onUpdateDetails?: (
    id: string,
    updates: {
      customer_name?: string | null;
      payment_method?: PaymentMethod;
      notes?: string | null;
    }
  ) => Promise<SaleRecord>;
  onDeleteSale?: (id: string) => Promise<void>;
}

export function SaleReceiptModal({
  sale,
  storeName,
  onClose,
  onUpdateDetails,
  onDeleteSale,
}: SaleReceiptModalProps) {
  const { fullLabel } = formatPeruDateTime(sale.created_at);
  const payment = PAYMENT_LABELS[sale.payment_method] ?? PAYMENT_LABELS.cash;

  const [editingMeta, setEditingMeta] = useState(false);
  const [customerName, setCustomerName] = useState(sale.customer_name ?? "");
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>(
    sale.payment_method
  );
  const [notes, setNotes] = useState(sale.notes ?? "");
  const [saving, setSaving] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);

  function handleShareWhatsApp() {
    const lines: string[] = [
      `*${storeName} — Detalle de cuenta*`,
      `Fecha: ${fullLabel}`,
      `Cliente: ${sale.customer_name || "Mostrador"}`,
      `Pago: ${payment.label}`,
      `------------------------`,
    ];

    for (const item of sale.items) {
      const priceText =
        item.subtotal < 0
          ? `- ${formatSoles(Math.abs(item.subtotal))}`
          : formatSoles(item.subtotal);
      lines.push(`• ${item.name} (${item.detailLabel}): *${priceText}*`);
    }

    lines.push(`------------------------`);
    lines.push(`*TOTAL: ${formatSoles(sale.total)}*`);

    if (sale.amount_paid !== null && sale.amount_paid > 0) {
      lines.push(`Pagó con: ${formatSoles(sale.amount_paid)}`);
      if (sale.change_given !== null) {
        lines.push(`Vuelto entregado: ${formatSoles(sale.change_given)}`);
      }
    }
    if (sale.notes) {
      lines.push(`Nota: ${sale.notes}`);
    }

    window.open(
      `https://wa.me/?text=${encodeURIComponent(lines.join("\n"))}`,
      "_blank",
      "noopener,noreferrer"
    );
  }

  async function handleSaveMeta(e: React.FormEvent) {
    e.preventDefault();
    if (!onUpdateDetails) return;
    setSaving(true);
    try {
      await onUpdateDetails(sale.id, {
        customer_name: customerName,
        payment_method: paymentMethod,
        notes,
      });
      setEditingMeta(false);
    } finally {
      setSaving(false);
    }
  }

  async function handleDelete() {
    if (!onDeleteSale) return;
    setSaving(true);
    try {
      await onDeleteSale(sale.id);
      onClose();
    } finally {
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
        aria-label="Detalle de cuenta guardada"
        className="max-h-[93dvh] w-full max-w-md overflow-y-auto rounded-t-3xl bg-white shadow-2xl sm:rounded-3xl dark:border dark:border-[#243240] dark:bg-[#131C24]"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="sticky top-0 z-10 flex items-start justify-between border-b border-[#E8E5DC] bg-white px-5 py-4 dark:border-[#243240] dark:bg-[#131C24]">
          <div>
            <div className="flex items-center gap-1.5 text-xs font-extrabold tracking-wide text-teal-800 uppercase dark:text-teal-400">
              <Store className="h-3.5 w-3.5" />
              {storeName}
            </div>
            <h2 className="mt-0.5 text-lg font-black text-zinc-950 dark:text-slate-100">
              Comprobante de Cuenta
            </h2>
            <p className="mt-0.5 flex items-center gap-1 text-xs font-semibold text-zinc-600 dark:text-slate-400">
              <Clock className="h-3.5 w-3.5 text-zinc-400 dark:text-slate-500" />
              {fullLabel}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar comprobante"
            className="rounded-xl p-2 text-zinc-500 hover:bg-zinc-100 hover:text-zinc-900 dark:text-slate-400 dark:hover:bg-[#1A2631] dark:hover:text-white"
          >
            <X className="h-6 w-6" />
          </button>
        </div>

        <div className="space-y-4 p-5">
          {!editingMeta ? (
            <div className="flex items-center justify-between gap-2 rounded-2xl border border-[#E8E5DC] bg-[#FAFAF7] p-3.5 dark:border-[#243240] dark:bg-[#1A2631]">
              <div className="min-w-0">
                <div className="flex items-center gap-1.5 text-sm font-extrabold text-zinc-950 dark:text-slate-100">
                  <User className="h-4 w-4 shrink-0 text-teal-700 dark:text-teal-400" />
                  <span className="truncate">
                    {sale.customer_name || "Cliente mostrador"}
                  </span>
                </div>
                <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
                  <span
                    className={`rounded-full border px-2.5 py-0.5 text-xs font-extrabold ${payment.badgeClass}`}
                  >
                    {payment.label}
                  </span>
                  {sale.notes && (
                    <span className="text-xs font-medium text-zinc-600 dark:text-slate-400">
                      · {sale.notes}
                    </span>
                  )}
                </div>
              </div>
              {onUpdateDetails && (
                <button
                  type="button"
                  onClick={() => setEditingMeta(true)}
                  className="inline-flex shrink-0 items-center gap-1 rounded-xl border border-zinc-300 bg-white px-2.5 py-1.5 text-xs font-extrabold text-zinc-700 hover:bg-zinc-50 dark:border-[#2B3B4B] dark:bg-[#131C24] dark:text-slate-200"
                >
                  <Pencil className="h-3.5 w-3.5" />
                  Editar
                </button>
              )}
            </div>
          ) : (
            <form
              onSubmit={handleSaveMeta}
              className="space-y-3 rounded-2xl border border-teal-200 bg-teal-50/50 p-3.5 dark:border-teal-800/60 dark:bg-teal-950/35"
            >
              <div>
                <label className="mb-1 block text-xs font-bold text-zinc-800 dark:text-slate-200">
                  Nombre del cliente (opcional)
                </label>
                <input
                  type="text"
                  value={customerName}
                  onChange={(e) => setCustomerName(e.target.value)}
                  placeholder="Ej. Sra. Carmen"
                  className="w-full rounded-xl border border-zinc-300 bg-white px-3 py-2 text-sm font-semibold text-zinc-900 focus:border-teal-600 focus:outline-none dark:border-[#2B3B4B] dark:bg-[#1A2631] dark:text-slate-100"
                />
              </div>
              <div>
                <span className="mb-1 block text-xs font-bold text-zinc-800 dark:text-slate-200">
                  Estado / Medio de pago
                </span>
                <div className="grid grid-cols-3 gap-1.5">
                  {(["cash", "yape_plin", "credit"] as PaymentMethod[]).map(
                    (pm) => (
                      <button
                        key={pm}
                        type="button"
                        onClick={() => setPaymentMethod(pm)}
                        className={`rounded-xl border py-2 text-xs font-extrabold ${
                          paymentMethod === pm
                            ? "border-teal-700 bg-teal-700 text-white dark:border-teal-500 dark:bg-teal-600"
                            : "border-zinc-300 bg-white text-zinc-700 dark:border-[#2B3B4B] dark:bg-[#1A2631] dark:text-slate-300"
                        }`}
                      >
                        {pm === "cash"
                          ? "Efectivo"
                          : pm === "yape_plin"
                            ? "Yape/Plin"
                            : "Fiado"}
                      </button>
                    )
                  )}
                </div>
              </div>
              <div>
                <label className="mb-1 block text-xs font-bold text-zinc-800 dark:text-slate-200">
                  Nota (opcional)
                </label>
                <input
                  type="text"
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="Ej. Ya canceló el fiado, llevó envase..."
                  className="w-full rounded-xl border border-zinc-300 bg-white px-3 py-2 text-sm text-zinc-900 focus:border-teal-600 focus:outline-none dark:border-[#2B3B4B] dark:bg-[#1A2631] dark:text-slate-100"
                />
              </div>
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setEditingMeta(false)}
                  className="rounded-xl bg-white px-3 py-1.5 text-xs font-bold text-zinc-700 dark:bg-[#131C24] dark:text-slate-300"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="inline-flex items-center gap-1 rounded-xl bg-teal-700 px-3.5 py-1.5 text-xs font-extrabold text-white dark:bg-teal-600"
                >
                  {saving ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <Check className="h-3.5 w-3.5" />
                  )}
                  Guardar
                </button>
              </div>
            </form>
          )}

          <div className="divide-y divide-zinc-100 overflow-hidden rounded-2xl border border-[#E8E5DC] bg-white dark:divide-[#202D3A] dark:border-[#243240] dark:bg-[#1A2631]">
            {sale.items.map((item, idx) => (
              <div
                key={`${item.lineId}-${idx}`}
                className="flex items-start justify-between gap-3 px-4 py-3"
              >
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-extrabold text-zinc-950 dark:text-slate-100">
                    {item.name}
                  </p>
                  <p className="mt-0.5 text-xs font-semibold text-zinc-600 dark:text-slate-400">
                    {item.detailLabel}
                    {item.brandOrNote ? ` · ${item.brandOrNote}` : ""}
                  </p>
                </div>
                <div className="shrink-0 text-right">
                  {item.originalSubtotal !== undefined && (
                    <span className="tabular-nums block text-[11px] text-zinc-400 line-through dark:text-slate-500">
                      {formatSoles(item.originalSubtotal)}
                    </span>
                  )}
                  <span
                    className={`tabular-nums text-sm font-black ${
                      item.subtotal < 0
                        ? "text-amber-700 dark:text-amber-400"
                        : "text-zinc-950 dark:text-slate-100"
                    }`}
                  >
                    {item.subtotal < 0
                      ? `- ${formatSoles(Math.abs(item.subtotal))}`
                      : formatSoles(item.subtotal)}
                  </span>
                </div>
              </div>
            ))}
          </div>

          <div className="rounded-2xl bg-teal-900 p-4 text-white dark:border dark:border-teal-700/60 dark:bg-teal-950">
            <div className="flex items-baseline justify-between">
              <span className="text-xs font-bold tracking-wide text-teal-200 uppercase">
                Total cobrado
              </span>
              <span className="tabular-nums text-2xl font-black dark:text-teal-300">
                {formatSoles(sale.total)}
              </span>
            </div>

            {sale.amount_paid !== null && sale.amount_paid > 0 && (
              <div className="mt-2.5 space-y-1 border-t border-teal-800 pt-2.5 text-xs">
                <div className="flex justify-between text-teal-100">
                  <span>Pagó con:</span>
                  <span className="tabular-nums font-bold">
                    {formatSoles(sale.amount_paid)}
                  </span>
                </div>
                {sale.change_given !== null && (
                  <div className="flex justify-between text-emerald-300">
                    <span className="font-bold">Vuelto entregado:</span>
                    <span className="tabular-nums font-extrabold">
                      {formatSoles(sale.change_given)}
                    </span>
                  </div>
                )}
              </div>
            )}
          </div>

          <button
            type="button"
            onClick={handleShareWhatsApp}
            className="flex w-full items-center justify-center gap-2 rounded-xl bg-emerald-600 py-3.5 text-sm font-extrabold text-white transition hover:bg-emerald-700"
          >
            <Share2 className="h-4 w-4" />
            Enviar cuenta por WhatsApp
          </button>

          {onDeleteSale && (
            <div className="pt-1">
              {!confirmDelete ? (
                <button
                  type="button"
                  onClick={() => setConfirmDelete(true)}
                  className="flex w-full items-center justify-center gap-1.5 rounded-xl py-2 text-xs font-bold text-red-600 hover:bg-red-50 dark:text-red-400 dark:hover:bg-red-950/50"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  Eliminar este registro
                </button>
              ) : (
                <div className="flex items-center gap-2 rounded-xl border border-red-200 bg-red-50 p-3 dark:border-red-800 dark:bg-red-950/60">
                  <span className="flex-1 text-xs font-bold text-red-900 dark:text-red-200">
                    ¿Borrar esta cuenta del historial?
                  </span>
                  <button
                    type="button"
                    onClick={() => setConfirmDelete(false)}
                    className="rounded-lg bg-white px-3 py-1.5 text-xs font-bold text-zinc-700 dark:bg-[#131C24] dark:text-slate-200"
                  >
                    No
                  </button>
                  <button
                    type="button"
                    disabled={saving}
                    onClick={() => void handleDelete()}
                    className="rounded-lg bg-red-600 px-3 py-1.5 text-xs font-bold text-white"
                  >
                    Sí, borrar
                  </button>
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
