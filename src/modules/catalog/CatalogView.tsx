"use client";

import React, { useDeferredValue, useEffect, useMemo, useState } from "react";
import {
  ChevronLeft,
  ChevronRight,
  LayoutGrid,
  ListPlus,
  Minus,
  Package,
  Pencil,
  Plus,
  Scale,
  ScanBarcode,
  Search,
  Tag,
  WifiOff,
  X,
} from "lucide-react";
import {
  UNIT_LABELS,
  formatSoles,
  getEffectivePricePerKg,
  matchesProductQuery,
} from "@/lib/pricing";
import { CategoryIcon } from "@/components/CategoryIcon";
import { useStore } from "@/modules/store/StoreContext";
import { useCart } from "@/modules/pos/CartContext";
import { WeightCalculatorModal } from "./WeightCalculatorModal";
import { ProductFormModal } from "./ProductFormModal";
import { BulkAddModal } from "./BulkAddModal";
import { BarcodeScannerModal } from "./BarcodeScannerModal";
import type { PriceTier, Product, ProductInput } from "@/types/database";

const PAGE_SIZE = 18;

type SaleFilter = "all" | "weight" | "unit";
type SortOrder = "az" | "recent" | "price_asc";

interface CatalogViewProps {
  onGoToCart?: () => void;
}

export function CatalogView({ onGoToCart }: CatalogViewProps) {
  const {
    products,
    categories,
    isOnline,
    error,
    createProduct,
    createBulkProducts,
    updateProduct,
    deleteProduct,
  } = useStore();
  const {
    items: cartItems,
    addUnitProduct,
    addTierProduct,
    addWeightProduct,
    incrementItem,
    decrementItem,
  } = useCart();

  const [query, setQuery] = useState("");
  const deferredQuery = useDeferredValue(query);

  const [selectedCategory, setSelectedCategory] = useState<string>("all");
  const [saleFilter, setSaleFilter] = useState<SaleFilter>("all");
  const [sortOrder, setSortOrder] = useState<SortOrder>("az");
  const [page, setPage] = useState(1);

  const [weightProduct, setWeightProduct] = useState<Product | null>(null);
  const [editingProduct, setEditingProduct] = useState<Product | null>(null);
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [defaultNewBarcode, setDefaultNewBarcode] = useState("");
  const [showBulkModal, setShowBulkModal] = useState(false);
  const [showScannerModal, setShowScannerModal] = useState(false);
  const [toast, setToast] = useState<string | null>(null);

  const categoryMap = useMemo(() => {
    const map = new Map<string, { name: string }>();
    for (const c of categories) {
      map.set(c.id, { name: c.name });
    }
    return map;
  }, [categories]);

  const categoryCounts = useMemo(() => {
    const counts = new Map<string, number>();
    for (const p of products) {
      if (p.category_id) {
        counts.set(p.category_id, (counts.get(p.category_id) ?? 0) + 1);
      }
    }
    return counts;
  }, [products]);

  const visibleCategories = useMemo(
    () =>
      categories.filter(
        (c) => (categoryCounts.get(c.id) ?? 0) > 0 || selectedCategory === c.id
      ),
    [categories, categoryCounts, selectedCategory]
  );

  const unitCartMap = useMemo(() => {
    const map = new Map<string, { lineId: string; quantity: number }>();
    for (const item of cartItems) {
      if (item.saleType === "unit" || item.saleType === "pack") {
        map.set(item.productId, {
          lineId: item.lineId,
          quantity: item.quantity,
        });
      }
    }
    return map;
  }, [cartItems]);

  const filteredProducts = useMemo(() => {
    const list = products.filter((p) => {
      if (selectedCategory !== "all" && p.category_id !== selectedCategory) {
        return false;
      }
      if (saleFilter === "weight" && p.sale_type !== "weight") return false;
      if (saleFilter === "unit" && p.sale_type === "weight") return false;
      return matchesProductQuery(p, deferredQuery);
    });

    if (sortOrder === "recent") {
      return [...list].sort((a, b) =>
        b.created_at.localeCompare(a.created_at)
      );
    }
    if (sortOrder === "price_asc") {
      return [...list].sort((a, b) => a.display_price - b.display_price);
    }
    return list;
  }, [products, selectedCategory, saleFilter, deferredQuery, sortOrder]);

  const totalPages = Math.max(1, Math.ceil(filteredProducts.length / PAGE_SIZE));
  const safePage = Math.min(page, totalPages);

  useEffect(() => {
    setPage(1);
  }, [deferredQuery, selectedCategory, saleFilter, sortOrder]);

  const paginatedProducts = useMemo(() => {
    const start = (safePage - 1) * PAGE_SIZE;
    return filteredProducts.slice(start, start + PAGE_SIZE);
  }, [filteredProducts, safePage]);

  function changePage(nextPage: number) {
    const target = Math.max(1, Math.min(totalPages, nextPage));
    setPage(target);
    if (typeof window !== "undefined") {
      window.scrollTo({ top: 0, behavior: "smooth" });
    }
  }

  function flashToast(message: string) {
    setToast(message);
    window.setTimeout(() => {
      setToast((prev) => (prev === message ? null : prev));
    }, 2200);
  }

  function handleAddTier(product: Product, tier: PriceTier) {
    addTierProduct(product, tier);
    flashToast(`+${product.name} (${tier.label} · ${formatSoles(tier.price)})`);
  }

  async function handleSaveProduct(input: ProductInput, existingId?: string) {
    if (existingId) {
      await updateProduct(existingId, input);
      flashToast(`Actualizado: ${input.name}`);
    } else {
      await createProduct(input);
      flashToast(`Guardado: ${input.name}`);
    }
  }

  async function handleSaveBulk(inputs: ProductInput[]) {
    const count = await createBulkProducts(inputs);
    flashToast(`Se agregaron ${count} productos`);
    return count;
  }

  async function handleDeleteProduct(id: string) {
    await deleteProduct(id);
    flashToast("Producto eliminado");
  }

  const hasActiveFilters =
    query.trim() !== "" || selectedCategory !== "all" || saleFilter !== "all";

  return (
    <div className="pb-40 md:pb-12">
      {/* Cabecera fija con buscador */}
      <div className="sticky top-0 z-20 border-b border-[#E4E0D5] bg-[#FAFAF7]/95 px-3.5 pt-3 pb-2.5 backdrop-blur-md dark:border-[#243240] dark:bg-[#0B1116]/95">
        <div className="mx-auto max-w-3xl space-y-2.5">
          <div className="flex items-stretch gap-2">
            <div className="relative flex min-w-0 flex-1 items-center">
              <Search className="pointer-events-none absolute left-3.5 h-5 w-5 text-zinc-500 dark:text-slate-400" />
              <input
                type="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Buscar producto (ej. Hot dog, limón, Pepsi...)"
                aria-label="Buscar producto"
                className="w-full rounded-2xl border-2 border-[#D6D1C4] bg-white py-3.5 pr-11 pl-11 text-base font-semibold text-zinc-950 shadow-2xs placeholder:font-normal placeholder:text-zinc-400 focus:border-teal-700 focus:ring-2 focus:ring-teal-700/20 focus:outline-none dark:border-[#2B3B4B] dark:bg-[#131C24] dark:text-slate-100 dark:placeholder:text-slate-500 dark:focus:border-teal-500"
              />
              {query && (
                <button
                  type="button"
                  onClick={() => setQuery("")}
                  aria-label="Borrar búsqueda"
                  className="absolute right-2 rounded-xl bg-zinc-100 p-1.5 text-zinc-700 hover:bg-zinc-200 dark:bg-[#1A2631] dark:text-slate-200 dark:hover:bg-[#243240]"
                >
                  <X className="h-4 w-4" />
                </button>
              )}
            </div>

            <button
              type="button"
              onClick={() => setShowScannerModal(true)}
              aria-label="Escanear código de barras con la cámara"
              className="inline-flex shrink-0 items-center justify-center gap-1.5 rounded-2xl bg-teal-700 px-3.5 py-3 text-xs font-extrabold text-white shadow-2xs transition hover:bg-teal-800 active:scale-95 dark:bg-teal-600 dark:hover:bg-teal-500"
            >
              <ScanBarcode className="h-5 w-5" />
              <span>Escanear</span>
            </button>
          </div>

          <div
            className="no-scrollbar flex items-center gap-1.5 overflow-x-auto pb-0.5"
            role="tablist"
            aria-label="Filtrar por categoría"
          >
            <button
              type="button"
              onClick={() => setSelectedCategory("all")}
              className={`inline-flex shrink-0 items-center gap-1.5 rounded-full px-3.5 py-2 text-xs font-extrabold transition ${
                selectedCategory === "all"
                  ? "bg-teal-800 text-white shadow-2xs dark:bg-teal-600"
                  : "border border-[#DCD7CA] bg-white text-zinc-800 hover:border-zinc-400 dark:border-[#243240] dark:bg-[#131C24] dark:text-slate-200"
              }`}
            >
              <LayoutGrid className="h-3.5 w-3.5" />
              Todos ({products.length})
            </button>
            {visibleCategories.map((cat) => {
              const active = selectedCategory === cat.id;
              const count = categoryCounts.get(cat.id) ?? 0;
              return (
                <button
                  key={cat.id}
                  type="button"
                  onClick={() => setSelectedCategory(cat.id)}
                  className={`inline-flex shrink-0 items-center gap-1.5 rounded-full px-3.5 py-2 text-xs font-extrabold transition ${
                    active
                      ? "bg-teal-800 text-white shadow-2xs dark:bg-teal-600"
                      : "border border-[#DCD7CA] bg-white text-zinc-800 hover:border-zinc-400 dark:border-[#243240] dark:bg-[#131C24] dark:text-slate-200"
                  }`}
                >
                  <CategoryIcon name={cat.name} className="h-3.5 w-3.5" />
                  {cat.name} ({count})
                </button>
              );
            })}
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5">
            <div className="inline-flex rounded-xl border border-[#DCD7CA] bg-white p-0.5 dark:border-[#243240] dark:bg-[#131C24]">
              <button
                type="button"
                onClick={() => setSaleFilter("all")}
                className={`rounded-lg px-2.5 py-1.5 text-xs font-extrabold transition ${
                  saleFilter === "all"
                    ? "bg-zinc-900 text-white dark:bg-slate-200 dark:text-slate-950"
                    : "text-zinc-700 dark:text-slate-300"
                }`}
              >
                Todos
              </button>
              <button
                type="button"
                onClick={() => setSaleFilter("weight")}
                className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-xs font-extrabold transition ${
                  saleFilter === "weight"
                    ? "bg-amber-600 text-white"
                    : "text-zinc-700 dark:text-slate-300"
                }`}
              >
                <Scale className="h-3.5 w-3.5" />
                Granel
              </button>
              <button
                type="button"
                onClick={() => setSaleFilter("unit")}
                className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-xs font-extrabold transition ${
                  saleFilter === "unit"
                    ? "bg-teal-700 text-white dark:bg-teal-600"
                    : "text-zinc-700 dark:text-slate-300"
                }`}
              >
                <Package className="h-3.5 w-3.5" />
                Unidad
              </button>
            </div>

            <div className="flex items-center gap-1.5">
              <select
                aria-label="Ordenar productos"
                value={sortOrder}
                onChange={(e) => setSortOrder(e.target.value as SortOrder)}
                className="rounded-xl border border-[#DCD7CA] bg-white px-2.5 py-1.5 text-xs font-bold text-zinc-800 focus:border-teal-700 focus:outline-none dark:border-[#243240] dark:bg-[#131C24] dark:text-slate-200"
              >
                <option value="az">Orden: A–Z</option>
                <option value="recent">Más recientes</option>
                <option value="price_asc">Menor precio</option>
              </select>

              <button
                type="button"
                onClick={() => setShowBulkModal(true)}
                className="inline-flex items-center gap-1 rounded-xl border border-teal-700 bg-teal-50 px-2.5 py-1.5 text-xs font-extrabold text-teal-900 hover:bg-teal-100 dark:border-teal-500/60 dark:bg-teal-950/60 dark:text-teal-300 dark:hover:bg-teal-900/60"
              >
                <ListPlus className="h-3.5 w-3.5" />
                Por lista
              </button>
            </div>
          </div>

          {(!isOnline || error) && (
            <div className="flex items-center gap-2 rounded-xl border border-amber-300 bg-amber-50 px-3 py-2 text-xs font-bold text-amber-950 dark:border-amber-700/60 dark:bg-amber-950/60 dark:text-amber-200">
              <WifiOff className="h-4 w-4 shrink-0" />
              <span>
                {error ||
                  "Sin internet: puedes seguir consultando los precios guardados."}
              </span>
            </div>
          )}
        </div>
      </div>

      {/* Contenido de productos */}
      <div className="mx-auto max-w-3xl px-3.5 pt-3">
        <div className="mb-2.5 flex items-center justify-between text-xs font-semibold text-zinc-600 dark:text-slate-400">
          <span>
            {filteredProducts.length === 0
              ? "0 resultados"
              : totalPages > 1
                ? `Mostrando ${(safePage - 1) * PAGE_SIZE + 1}–${Math.min(
                    safePage * PAGE_SIZE,
                    filteredProducts.length
                  )} de ${filteredProducts.length} productos`
                : `${filteredProducts.length} ${
                    filteredProducts.length === 1 ? "producto" : "productos"
                  }`}
          </span>
          {hasActiveFilters && (
            <button
              type="button"
              onClick={() => {
                setQuery("");
                setSelectedCategory("all");
                setSaleFilter("all");
              }}
              className="font-extrabold text-teal-800 underline underline-offset-2 dark:text-teal-400"
            >
              Ver todos
            </button>
          )}
        </div>

        {filteredProducts.length === 0 ? (
          <div className="rounded-2xl border-2 border-dashed border-zinc-300 bg-white px-6 py-10 text-center dark:border-[#2B3B4B] dark:bg-[#131C24]">
            <p className="text-lg font-extrabold text-zinc-900 dark:text-slate-100">
              {query
                ? `No está registrado “${query.trim()}”`
                : "No hay productos con este filtro"}
            </p>
            <p className="mt-1 text-sm text-zinc-600 dark:text-slate-400">
              Agrégalo ahora; la categoría se detectará automáticamente.
            </p>
            <button
              type="button"
              onClick={() => setShowCreateModal(true)}
              className="mt-4 inline-flex items-center gap-2 rounded-xl bg-teal-700 px-5 py-3.5 text-sm font-extrabold text-white shadow-xs transition hover:bg-teal-800 dark:bg-teal-600 dark:hover:bg-teal-500"
            >
              <Plus className="h-5 w-5" />
              {query ? `Agregar “${query.trim()}”` : "Agregar nuevo producto"}
            </button>
          </div>
        ) : (
          <>
            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
              {paginatedProducts.map((product) => {
                const cat = product.category_id
                  ? categoryMap.get(product.category_id)
                  : null;
                const isWeight = product.sale_type === "weight";
                const perKg = isWeight ? getEffectivePricePerKg(product) : null;
                const inCart = unitCartMap.get(product.id);
                const tiers = product.price_tiers ?? [];

                return (
                  <article
                    key={product.id}
                    onClick={() => {
                      if (isWeight) setWeightProduct(product);
                    }}
                    className={`flex flex-col justify-between rounded-2xl border bg-white p-4 shadow-2xs transition dark:bg-[#131C24] ${
                      inCart
                        ? "border-teal-600 ring-1 ring-teal-600/30 dark:border-teal-400 dark:ring-teal-400/30"
                        : "border-[#E2DDD0] dark:border-[#243240]"
                    } ${
                      isWeight
                        ? "cursor-pointer hover:border-amber-500 active:scale-[0.995] dark:hover:border-amber-500"
                        : ""
                    }`}
                  >
                    <div>
                      <div className="flex items-start justify-between gap-3">
                        <div className="min-w-0 flex-1">
                          <h3 className="line-clamp-2 text-[17px] leading-snug font-extrabold text-zinc-950 dark:text-slate-100">
                            {product.name}
                          </h3>

                          {product.brand_or_note && (
                            <p className="mt-1 line-clamp-1 text-sm font-semibold text-zinc-600 dark:text-slate-400">
                              {product.brand_or_note}
                            </p>
                          )}

                          <div className="mt-2 flex flex-wrap items-center gap-1.5">
                            {cat && (
                              <span className="inline-flex items-center gap-1 rounded-md bg-zinc-100 px-2 py-0.5 text-xs font-bold text-zinc-700 dark:bg-[#1A2631] dark:text-slate-300">
                                <CategoryIcon
                                  name={cat.name}
                                  className="h-3 w-3 text-teal-700 dark:text-teal-400"
                                />
                                {cat.name}
                              </span>
                            )}
                            {isWeight && (
                              <span className="inline-flex items-center gap-1 rounded-md bg-amber-100 px-2 py-0.5 text-xs font-extrabold text-amber-950 dark:bg-amber-950/80 dark:text-amber-300">
                                <Scale className="h-3 w-3" />A granel
                              </span>
                            )}
                            {product.barcode && (
                              <span
                                title={`Código: ${product.barcode}`}
                                className="inline-flex items-center gap-1 rounded-md bg-teal-50 px-1.5 py-0.5 text-[11px] font-bold text-teal-800 dark:bg-teal-950/60 dark:text-teal-300"
                              >
                                <ScanBarcode className="h-3 w-3" />
                              </span>
                            )}
                          </div>
                        </div>

                        <div className="shrink-0 text-right">
                          <div className="tabular-nums text-[22px] leading-none font-black tracking-tight text-teal-800 dark:text-teal-300">
                            {formatSoles(product.display_price)}
                          </div>
                          <div className="mt-1 text-xs font-extrabold text-zinc-600 dark:text-slate-400">
                            {UNIT_LABELS[product.display_unit].short}
                          </div>
                          {isWeight &&
                            product.display_unit !== "kg" &&
                            perKg !== null && (
                              <div className="tabular-nums mt-0.5 text-xs font-semibold text-zinc-500 dark:text-slate-500">
                                {formatSoles(perKg)} / kg
                              </div>
                            )}
                        </div>
                      </div>

                      {tiers.length > 0 && (
                        <div
                          className="mt-3 flex flex-wrap gap-1.5"
                          onClick={(e) => e.stopPropagation()}
                        >
                          {tiers.map((tier) => (
                            <button
                              key={tier.id}
                              type="button"
                              onClick={() => handleAddTier(product, tier)}
                              title="Toca para sumar esta oferta a la cuenta"
                              className="inline-flex items-center gap-1.5 rounded-xl border border-teal-300 bg-teal-50 px-3 py-1.5 text-xs font-extrabold text-teal-950 transition hover:bg-teal-100 active:scale-95 dark:border-teal-700/70 dark:bg-teal-950/60 dark:text-teal-200 dark:hover:bg-teal-900/70"
                            >
                              <Tag className="h-3 w-3 text-teal-700 dark:text-teal-400" />
                              <span>{tier.label}:</span>
                              <span className="tabular-nums text-teal-800 dark:text-teal-300">
                                {formatSoles(tier.price)}
                              </span>
                              <Plus className="h-3.5 w-3.5 text-teal-700 dark:text-teal-400" />
                            </button>
                          ))}
                        </div>
                      )}
                    </div>

                    <div
                      className="mt-3 flex items-center justify-between gap-2 border-t border-zinc-100 pt-3 dark:border-[#202D3A]"
                      onClick={(e) => e.stopPropagation()}
                    >
                      <button
                        type="button"
                        onClick={() => setEditingProduct(product)}
                        className="inline-flex min-h-[42px] items-center gap-1.5 rounded-xl border border-zinc-200 bg-[#FAFAF7] px-3 py-2 text-xs font-extrabold text-zinc-700 transition hover:bg-zinc-100 hover:text-zinc-950 dark:border-[#2B3B4B] dark:bg-[#1A2631] dark:text-slate-300 dark:hover:bg-[#243240] dark:hover:text-white"
                      >
                        <Pencil className="h-3.5 w-3.5" />
                        Editar
                      </button>

                      {isWeight ? (
                        <button
                          type="button"
                          onClick={() => setWeightProduct(product)}
                          className="inline-flex min-h-[42px] items-center gap-1.5 rounded-xl bg-amber-500 px-4 py-2.5 text-xs font-extrabold text-white shadow-2xs transition hover:bg-amber-600 active:scale-95 dark:bg-amber-600 dark:hover:bg-amber-500"
                        >
                          <Scale className="h-4 w-4" />
                          Calcular peso
                        </button>
                      ) : inCart ? (
                        <div className="inline-flex min-h-[42px] items-center rounded-xl border-2 border-teal-700 bg-teal-50 dark:border-teal-500 dark:bg-teal-950/70">
                          <button
                            type="button"
                            onClick={() => decrementItem(inCart.lineId)}
                            aria-label={`Quitar uno de ${product.name}`}
                            className="flex h-[38px] w-10 items-center justify-center text-teal-900 active:scale-90 dark:text-teal-300"
                          >
                            <Minus className="h-4 w-4 stroke-[2.5]" />
                          </button>
                          <span className="tabular-nums min-w-[30px] text-center text-sm font-black text-teal-950 dark:text-teal-100">
                            {inCart.quantity}
                          </span>
                          <button
                            type="button"
                            onClick={() => incrementItem(inCart.lineId)}
                            aria-label={`Sumar uno de ${product.name}`}
                            className="flex h-[38px] w-10 items-center justify-center text-teal-900 active:scale-90 dark:text-teal-300"
                          >
                            <Plus className="h-4 w-4 stroke-[2.5]" />
                          </button>
                        </div>
                      ) : (
                        <button
                          type="button"
                          onClick={() => {
                            addUnitProduct(product, 1);
                            flashToast(`+1 ${product.name}`);
                          }}
                          className="inline-flex min-h-[42px] items-center gap-1.5 rounded-xl bg-teal-700 px-4 py-2.5 text-xs font-extrabold text-white shadow-2xs transition hover:bg-teal-800 active:scale-95 dark:bg-teal-600 dark:hover:bg-teal-500"
                        >
                          <Plus className="h-4 w-4 stroke-[2.5]" />
                          Sumar
                        </button>
                      )}
                    </div>
                  </article>
                );
              })}
            </div>

            {totalPages > 1 && (
              <nav
                aria-label="Paginación de productos"
                className="mt-5 flex items-center justify-between gap-2 rounded-2xl border border-[#E2DDD0] bg-white p-2.5 shadow-2xs dark:border-[#243240] dark:bg-[#131C24]"
              >
                <button
                  type="button"
                  disabled={safePage <= 1}
                  onClick={() => changePage(safePage - 1)}
                  className="inline-flex min-h-[44px] items-center gap-1 rounded-xl border border-zinc-300 bg-[#FAFAF7] px-3.5 py-2 text-sm font-extrabold text-zinc-800 disabled:opacity-40 dark:border-[#2B3B4B] dark:bg-[#1A2631] dark:text-slate-200"
                >
                  <ChevronLeft className="h-4 w-4" />
                  Anterior
                </button>

                <span className="tabular-nums text-sm font-extrabold text-zinc-800 dark:text-slate-200">
                  Pág. {safePage} de {totalPages}
                </span>

                <button
                  type="button"
                  disabled={safePage >= totalPages}
                  onClick={() => changePage(safePage + 1)}
                  className="inline-flex min-h-[44px] items-center gap-1 rounded-xl border border-zinc-300 bg-[#FAFAF7] px-3.5 py-2 text-sm font-extrabold text-zinc-800 disabled:opacity-40 dark:border-[#2B3B4B] dark:bg-[#1A2631] dark:text-slate-200"
                >
                  Siguiente
                  <ChevronRight className="h-4 w-4" />
                </button>
              </nav>
            )}
          </>
        )}
      </div>

      <button
        type="button"
        onClick={() => {
          setDefaultNewBarcode("");
          setShowCreateModal(true);
        }}
        className="fixed right-4 bottom-24 z-30 flex min-h-[50px] items-center gap-2 rounded-2xl bg-teal-800 px-5 py-3 text-sm font-extrabold text-white shadow-lg shadow-teal-950/25 transition hover:bg-teal-900 active:scale-95 md:right-8 md:bottom-8 dark:bg-teal-600 dark:shadow-black/40 dark:hover:bg-teal-500"
      >
        <Plus className="h-5 w-5 stroke-[2.5]" />
        Agregar
      </button>

      {toast && (
        <div className="pointer-events-none fixed top-20 left-1/2 z-40 -translate-x-1/2 rounded-full bg-zinc-900 px-4 py-2 text-xs font-extrabold text-white shadow-lg dark:border dark:border-slate-700 dark:bg-slate-800">
          {toast}
        </div>
      )}

      {weightProduct && (
        <WeightCalculatorModal
          product={weightProduct}
          onClose={() => setWeightProduct(null)}
          onAddToCart={(grams, explicitAmount) => {
            addWeightProduct(weightProduct, grams, explicitAmount);
            flashToast(`${weightProduct.name} sumado a la cuenta`);
          }}
          onEditProduct={() => setEditingProduct(weightProduct)}
        />
      )}

      {showCreateModal && (
        <ProductFormModal
          categories={categories}
          existingProducts={products}
          defaultName={query.trim()}
          defaultBarcode={defaultNewBarcode}
          onClose={() => {
            setShowCreateModal(false);
            setDefaultNewBarcode("");
          }}
          onSwitchToEdit={(existing) => {
            setShowCreateModal(false);
            setDefaultNewBarcode("");
            setEditingProduct(existing);
          }}
          onSave={handleSaveProduct}
        />
      )}

      {editingProduct && (
        <ProductFormModal
          product={editingProduct}
          categories={categories}
          existingProducts={products}
          onClose={() => setEditingProduct(null)}
          onSwitchToEdit={(existing) => setEditingProduct(existing)}
          onSave={handleSaveProduct}
          onDelete={handleDeleteProduct}
        />
      )}

      {showBulkModal && (
        <BulkAddModal
          categories={categories}
          onClose={() => setShowBulkModal(false)}
          onSaveBulk={handleSaveBulk}
        />
      )}

      {showScannerModal && (
        <BarcodeScannerModal
          mode="counter"
          onClose={() => setShowScannerModal(false)}
          onCreateNewWithBarcode={(scanned) => {
            setDefaultNewBarcode(scanned);
            setShowCreateModal(true);
          }}
          onEditProduct={(prod) => setEditingProduct(prod)}
          onOpenWeightCalculator={(prod) => setWeightProduct(prod)}
          onGoToCart={onGoToCart}
        />
      )}
    </div>
  );
}
