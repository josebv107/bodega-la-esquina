"use client";

import React, { useMemo, useState } from "react";
import {
  ChevronLeft,
  ChevronRight,
  Clock,
  History,
  Search,
  User,
  X,
} from "lucide-react";
import { formatSoles, normalizeSearch, roundMoney } from "@/lib/pricing";
import { useStore } from "@/modules/store/StoreContext";
import {
  PAYMENT_LABELS,
  SaleReceiptModal,
  formatPeruDateTime,
} from "./SaleReceiptModal";
import type { SaleRecord } from "@/types/database";

type DateFilter = "today" | "yesterday" | "week" | "all" | "credit";

const PAGE_SIZE = 15;

function isSameLocalDay(d1: Date, d2: Date): boolean {
  return (
    d1.getFullYear() === d2.getFullYear() &&
    d1.getMonth() === d2.getMonth() &&
    d1.getDate() === d2.getDate()
  );
}

export function SalesHistoryView() {
  const { store, sales, updateSaleDetails, deleteSale } = useStore();

  const [dateFilter, setDateFilter] = useState<DateFilter>("today");
  const [query, setQuery] = useState("");
  const [page, setPage] = useState(1);
  const [selectedSaleId, setSelectedSaleId] = useState<string | null>(null);

  const selectedSale = useMemo(
    () => sales.find((s) => s.id === selectedSaleId) ?? null,
    [sales, selectedSaleId]
  );

  const filteredSales = useMemo(() => {
    const now = new Date();
    const yesterday = new Date(now);
    yesterday.setDate(now.getDate() - 1);
    const weekAgo = new Date(now);
    weekAgo.setDate(now.getDate() - 7);

    const normQuery = normalizeSearch(query);

    return sales.filter((sale) => {
      const saleDate = new Date(sale.created_at);

      if (dateFilter === "credit") {
        if (sale.payment_method !== "credit") return false;
      } else if (dateFilter === "today") {
        if (!isSameLocalDay(saleDate, now)) return false;
      } else if (dateFilter === "yesterday") {
        if (!isSameLocalDay(saleDate, yesterday)) return false;
      } else if (dateFilter === "week") {
        if (saleDate < weekAgo) return false;
      }

      if (!normQuery) return true;

      // Buscar por nombre de cliente, nota o cualquier producto vendido en esa cuenta
      const haystack = normalizeSearch(
        [
          sale.customer_name ?? "cliente mostrador",
          sale.notes ?? "",
          ...sale.items.map((i) => `${i.name} ${i.brandOrNote ?? ""}`),
        ].join(" ")
      );
      const compactHaystack = haystack.replace(/\s+/g, "");
      const tokens = normQuery.split(/\s+/).filter(Boolean);
      return tokens.every(
        (t) => haystack.includes(t) || compactHaystack.includes(t)
      );
    });
  }, [sales, dateFilter, query]);

  const periodTotal = useMemo(
    () => roundMoney(filteredSales.reduce((acc, s) => acc + s.total, 0)),
    [filteredSales]
  );

  const creditCount = useMemo(
    () => sales.filter((s) => s.payment_method === "credit").length,
    [sales]
  );

  const totalPages = Math.max(1, Math.ceil(filteredSales.length / PAGE_SIZE));
  const safePage = Math.min(page, totalPages);

  const paginatedSales = useMemo(() => {
    const start = (safePage - 1) * PAGE_SIZE;
    return filteredSales.slice(start, start + PAGE_SIZE);
  }, [filteredSales, safePage]);

  function summarizeItems(sale: SaleRecord): string {
    const positiveItems = sale.items.filter((i) => i.subtotal >= 0);
    if (positiveItems.length === 0) return `${sale.items.length} ítem(s)`;
    const firstTwo = positiveItems.slice(0, 2).map((i) => i.name);
    const remaining = positiveItems.length - firstTwo.length;
    return remaining > 0
      ? `${firstTwo.join(", ")} y ${remaining} más`
      : firstTwo.join(", ");
  }

  return (
    <div className="mx-auto max-w-2xl px-4 pt-4 pb-28 md:pb-10">
      <div className="mb-3">
        <h2 className="text-xl font-extrabold text-zinc-950">
          Historial de cuentas
        </h2>
        <p className="text-xs font-medium text-zinc-600">
          Revisa cualquier venta pasada por hora, nombre del cliente o producto
        </p>
      </div>

      {/* Buscador de cuentas */}
      <div className="relative mb-3 flex items-center">
        <Search className="pointer-events-none absolute left-3.5 h-5 w-5 text-zinc-500" />
        <input
          type="search"
          value={query}
          onChange={(e) => {
            setQuery(e.target.value);
            setPage(1);
          }}
          placeholder="Buscar por cliente o producto que compró..."
          className="w-full rounded-2xl border-2 border-[#D6D1C4] bg-white py-3 pr-16 pl-11 text-base font-semibold text-zinc-950 placeholder:font-normal placeholder:text-zinc-400 focus:border-teal-700 focus:outline-none"
        />
        {query && (
          <button
            type="button"
            onClick={() => {
              setQuery("");
              setPage(1);
            }}
            className="absolute right-2 rounded-xl bg-zinc-100 px-2.5 py-1 text-xs font-extrabold text-zinc-700"
          >
            <X className="h-4 w-4" />
          </button>
        )}
      </div>

      {/* Filtros rápidos de fecha / fiados */}
      <div className="no-scrollbar mb-4 flex items-center gap-1.5 overflow-x-auto pb-1">
        {(
          [
            { key: "today", label: "Hoy" },
            { key: "yesterday", label: "Ayer" },
            { key: "week", label: "Últimos 7 días" },
            { key: "all", label: "Todas" },
          ] as { key: DateFilter; label: string }[]
        ).map((tab) => (
          <button
            key={tab.key}
            type="button"
            onClick={() => {
              setDateFilter(tab.key);
              setPage(1);
            }}
            className={`shrink-0 rounded-full px-3.5 py-2 text-xs font-extrabold transition ${
              dateFilter === tab.key
                ? "bg-teal-800 text-white"
                : "border border-[#DCD7CA] bg-white text-zinc-800"
            }`}
          >
            {tab.label}
          </button>
        ))}

        {creditCount > 0 && (
          <button
            type="button"
            onClick={() => {
              setDateFilter("credit");
              setPage(1);
            }}
            className={`shrink-0 rounded-full px-3.5 py-2 text-xs font-extrabold transition ${
              dateFilter === "credit"
                ? "bg-amber-600 text-white"
                : "border border-amber-300 bg-amber-50 text-amber-950"
            }`}
          >
            📝 Fiados ({creditCount})
          </button>
        )}
      </div>

      {/* Resumen del filtro actual */}
      <div className="mb-4 flex items-center justify-between rounded-2xl border border-teal-200 bg-teal-50/70 px-4 py-3">
        <div>
          <span className="block text-[11px] font-extrabold tracking-wide text-teal-900 uppercase">
            Cuentas encontradas
          </span>
          <span className="text-base font-black text-zinc-950">
            {filteredSales.length}{" "}
            {filteredSales.length === 1 ? "cuenta" : "cuentas"}
          </span>
        </div>
        <div className="text-right">
          <span className="block text-[11px] font-extrabold tracking-wide text-teal-900 uppercase">
            Suma total
          </span>
          <span className="tabular-nums text-xl font-black text-teal-900">
            {formatSoles(periodTotal)}
          </span>
        </div>
      </div>

      {/* Lista de cuentas */}
      {filteredSales.length === 0 ? (
        <div className="rounded-2xl border-2 border-dashed border-zinc-300 bg-white px-6 py-12 text-center">
          <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-2xl bg-zinc-100 text-zinc-500">
            <History className="h-6 w-6" />
          </div>
          <p className="text-base font-extrabold text-zinc-800">
            No hay cuentas registradas en este filtro
          </p>
          <p className="mt-1 text-sm text-zinc-500">
            {dateFilter === "today" && sales.length > 0
              ? "Toca “Todas” arriba para ver cuentas de días anteriores."
              : "Cuando guardes una cuenta en la pestaña Cuenta, quedará archivada aquí con su fecha, hora y detalle."}
          </p>
        </div>
      ) : (
        <div className="space-y-2.5">
          {paginatedSales.map((sale) => {
            const { dateLabel, timeLabel } = formatPeruDateTime(sale.created_at);
            const payment =
              PAYMENT_LABELS[sale.payment_method] ?? PAYMENT_LABELS.cash;

            return (
              <button
                key={sale.id}
                type="button"
                onClick={() => setSelectedSaleId(sale.id)}
                className="flex w-full flex-col gap-2 rounded-2xl border border-[#E2DDD0] bg-white p-4 text-left shadow-2xs transition hover:border-teal-600 active:scale-[0.995]"
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="inline-flex items-center gap-1 text-sm font-black text-zinc-950">
                        <User className="h-3.5 w-3.5 text-teal-700" />
                        {sale.customer_name || "Cliente mostrador"}
                      </span>
                      <span
                        className={`rounded-full border px-2 py-0.5 text-[11px] font-extrabold ${payment.badgeClass}`}
                      >
                        {payment.label}
                      </span>
                    </div>

                    <p className="mt-1 flex items-center gap-1 text-xs font-bold text-zinc-500">
                      <Clock className="h-3.5 w-3.5" />
                      {timeLabel} · {dateLabel}
                    </p>
                  </div>

                  <div className="shrink-0 text-right">
                    <span className="tabular-nums block text-xl font-black text-teal-800">
                      {formatSoles(sale.total)}
                    </span>
                    {sale.change_given !== null && sale.change_given > 0 && (
                      <span className="tabular-nums block text-[11px] font-bold text-zinc-500">
                        Vuelto: {formatSoles(sale.change_given)}
                      </span>
                    )}
                  </div>
                </div>

                <div className="flex items-center justify-between border-t border-zinc-100 pt-2 text-xs">
                  <span className="line-clamp-1 font-medium text-zinc-600">
                    {summarizeItems(sale)}
                  </span>
                  <span className="ml-2 shrink-0 font-extrabold text-teal-800">
                    Ver detalle →
                  </span>
                </div>
              </button>
            );
          })}

          {totalPages > 1 && (
            <nav className="mt-4 flex items-center justify-between gap-2 rounded-2xl border border-[#E2DDD0] bg-white p-2.5">
              <button
                type="button"
                disabled={safePage <= 1}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                className="inline-flex min-h-[42px] items-center gap-1 rounded-xl border border-zinc-300 bg-[#FAFAF7] px-3 py-2 text-xs font-extrabold text-zinc-800 disabled:opacity-40"
              >
                <ChevronLeft className="h-4 w-4" />
                Anterior
              </button>
              <span className="tabular-nums text-xs font-extrabold text-zinc-700">
                Pág. {safePage} de {totalPages}
              </span>
              <button
                type="button"
                disabled={safePage >= totalPages}
                onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                className="inline-flex min-h-[42px] items-center gap-1 rounded-xl border border-zinc-300 bg-[#FAFAF7] px-3 py-2 text-xs font-extrabold text-zinc-800 disabled:opacity-40"
              >
                Siguiente
                <ChevronRight className="h-4 w-4" />
              </button>
            </nav>
          )}
        </div>
      )}

      {selectedSale && (
        <SaleReceiptModal
          sale={selectedSale}
          storeName={store?.name ?? "Bodega La Esquina"}
          onClose={() => setSelectedSaleId(null)}
          onUpdateDetails={updateSaleDetails}
          onDeleteSale={deleteSale}
        />
      )}
    </div>
  );
}
