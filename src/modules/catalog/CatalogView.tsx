"use client";

import React, { useMemo, useState } from "react";
import {
  Check,
  Pencil,
  Plus,
  Scale,
  Search,
  WifiOff,
  X,
} from "lucide-react";
import {
  UNIT_LABELS,
  formatRelativeUpdated,
  formatSoles,
  getEffectivePricePerKg,
  matchesProductQuery,
} from "@/lib/pricing";
import { useStore } from "@/modules/store/StoreContext";
import { useCart } from "@/modules/pos/CartContext";
import { WeightCalculatorModal } from "./WeightCalculatorModal";
import { ProductFormModal } from "./ProductFormModal";
import type { Product, ProductInput } from "@/types/database";

export function CatalogView() {
  const {
    products,
    categories,
    isOnline,
    error,
    createProduct,
    updateProduct,
    deleteProduct,
  } = useStore();
  const { addUnitProduct, addWeightProduct } = useCart();

  const [query, setQuery] = useState("");
  const [selectedCategory, setSelectedCategory] = useState<string>("all");
  const [weightProduct, setWeightProduct] = useState<Product | null>(null);
  const [editingProduct, setEditingProduct] = useState<Product | null>(null);
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [justAddedId, setJustAddedId] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  const categoryMap = useMemo(() => {
    const map = new Map<string, { name: string; icon: string }>();
    for (const c of categories) {
      map.set(c.id, { name: c.name, icon: c.icon });
    }
    return map;
  }, [categories]);

  const filteredProducts = useMemo(() => {
    return products.filter((p) => {
      if (selectedCategory !== "all" && p.category_id !== selectedCategory) {
        return false;
      }
      return matchesProductQuery(p, query);
    });
  }, [products, selectedCategory, query]);

  function flashToast(message: string) {
    setToast(message);
    window.setTimeout(() => {
      setToast((prev) => (prev === message ? null : prev));
    }, 2000);
  }

  function handleQuickAddUnit(product: Product) {
    addUnitProduct(product, 1);
    setJustAddedId(product.id);
    flashToast(`+1 ${product.name} en la cuenta`);
    window.setTimeout(() => {
      setJustAddedId((prev) => (prev === product.id ? null : prev));
    }, 850);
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

  async function handleDeleteProduct(id: string) {
    await deleteProduct(id);
    flashToast("Producto quitado del catálogo");
  }

  return (
    <div className="pb-28 md:pb-10">
      {/* Buscador fijo arriba */}
      <div className="sticky top-0 z-20 border-b border-[#E8E5DC] bg-[#FAFAF7]/95 px-4 pt-3 pb-3 backdrop-blur-md">
        <div className="mx-auto max-w-3xl space-y-2.5">
          <div className="relative flex items-center">
            <Search className="pointer-events-none absolute left-3.5 h-5 w-5 text-zinc-400" />
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Buscar producto, marca o saco..."
              aria-label="Buscar producto"
              className="w-full rounded-2xl border border-[#DDD8CB] bg-white py-3 pr-11 pl-11 text-base font-medium text-zinc-900 shadow-2xs placeholder:text-zinc-400 focus:border-teal-600 focus:ring-2 focus:ring-teal-600/20 focus:outline-none"
            />
            {query && (
              <button
                type="button"
                onClick={() => setQuery("")}
                aria-label="Limpiar búsqueda"
                className="absolute right-2.5 rounded-xl p-1.5 text-zinc-400 hover:bg-zinc-100 hover:text-zinc-700"
              >
                <X className="h-5 w-5" />
              </button>
            )}
          </div>

          {/* Filtros de categoría */}
          <div className="no-scrollbar flex items-center gap-1.5 overflow-x-auto pb-0.5">
            <button
              type="button"
              onClick={() => setSelectedCategory("all")}
              className={`shrink-0 rounded-full px-3.5 py-1.5 text-xs font-bold transition ${
                selectedCategory === "all"
                  ? "bg-teal-700 text-white shadow-2xs"
                  : "border border-[#E8E5DC] bg-white text-zinc-700 hover:border-zinc-300"
              }`}
            >
              Todos ({products.length})
            </button>
            {categories.map((cat) => {
              const active = selectedCategory === cat.id;
              return (
                <button
                  key={cat.id}
                  type="button"
                  onClick={() => setSelectedCategory(cat.id)}
                  className={`shrink-0 rounded-full px-3.5 py-1.5 text-xs font-bold transition ${
                    active
                      ? "bg-teal-700 text-white shadow-2xs"
                      : "border border-[#E8E5DC] bg-white text-zinc-700 hover:border-zinc-300"
                  }`}
                >
                  {cat.icon} {cat.name}
                </button>
              );
            })}
          </div>

          {(!isOnline || error) && (
            <div className="flex items-center gap-2 rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-xs font-semibold text-amber-900">
              <WifiOff className="h-4 w-4 shrink-0" />
              <span>
                {error ||
                  "Sin internet: puedes seguir buscando los precios guardados."}
              </span>
            </div>
          )}
        </div>
      </div>

      {/* Lista de productos */}
      <div className="mx-auto max-w-3xl px-4 pt-4">
        {filteredProducts.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-zinc-300 bg-white px-6 py-12 text-center">
            <p className="text-base font-bold text-zinc-800">
              {query
                ? `No encontramos “${query}”`
                : "Todavía no hay productos en esta categoría"}
            </p>
            <p className="mt-1 text-sm text-zinc-500">
              Agrégalo ahora en 5 segundos para recordarlo la próxima vez.
            </p>
            <button
              type="button"
              onClick={() => setShowCreateModal(true)}
              className="mt-4 inline-flex items-center gap-2 rounded-xl bg-teal-700 px-5 py-3 text-sm font-bold text-white shadow-xs transition hover:bg-teal-800"
            >
              <Plus className="h-4 w-4" />
              {query ? `Agregar “${query.trim()}”` : "Agregar producto"}
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
            {filteredProducts.map((product) => {
              const cat = product.category_id
                ? categoryMap.get(product.category_id)
                : null;
              const isWeight = product.sale_type === "weight";
              const perKg = isWeight ? getEffectivePricePerKg(product) : null;
              const added = justAddedId === product.id;

              return (
                <div
                  key={product.id}
                  onClick={() => {
                    if (isWeight) {
                      setWeightProduct(product);
                    }
                  }}
                  className={`group relative flex flex-col justify-between rounded-2xl border border-[#E8E5DC] bg-white p-4 shadow-2xs transition ${
                    isWeight
                      ? "cursor-pointer hover:border-amber-400 active:scale-[0.995]"
                      : "hover:border-teal-300"
                  }`}
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-1.5">
                        <span className="text-base leading-none" aria-hidden>
                          {cat?.icon ?? "📦"}
                        </span>
                        <h3 className="truncate text-base font-extrabold text-zinc-900">
                          {product.name}
                        </h3>
                      </div>

                      {product.brand_or_note && (
                        <p className="mt-1 line-clamp-1 text-xs font-medium text-zinc-500">
                          {product.brand_or_note}
                        </p>
                      )}

                      <div className="mt-2 flex flex-wrap items-center gap-1.5">
                        {isWeight && (
                          <span className="inline-flex items-center gap-1 rounded-md bg-amber-100 px-2 py-0.5 text-[11px] font-bold text-amber-900">
                            <Scale className="h-3 w-3" />A granel
                          </span>
                        )}
                        <span className="text-[11px] font-medium text-zinc-400">
                          Act. {formatRelativeUpdated(product.updated_at)}
                        </span>
                      </div>
                    </div>

                    {/* Precio bien grande */}
                    <div className="shrink-0 text-right">
                      <div className="tabular-nums text-xl font-extrabold tracking-tight text-teal-800">
                        {formatSoles(product.display_price)}
                      </div>
                      <div className="text-xs font-semibold text-zinc-500">
                        {UNIT_LABELS[product.display_unit].short}
                      </div>
                      {isWeight &&
                        product.display_unit !== "kg" &&
                        perKg !== null && (
                          <div className="tabular-nums mt-0.5 text-[11px] font-medium text-zinc-400">
                            {formatSoles(perKg)} / kg
                          </div>
                        )}
                    </div>
                  </div>

                  {/* Acciones */}
                  <div
                    className="mt-3 flex items-center justify-between gap-2 border-t border-zinc-100 pt-2.5"
                    onClick={(e) => e.stopPropagation()}
                  >
                    <button
                      type="button"
                      onClick={() => setEditingProduct(product)}
                      className="inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-xs font-bold text-zinc-500 transition hover:bg-zinc-100 hover:text-zinc-900"
                    >
                      <Pencil className="h-3.5 w-3.5" />
                      Editar
                    </button>

                    {isWeight ? (
                      <button
                        type="button"
                        onClick={() => setWeightProduct(product)}
                        className="inline-flex items-center gap-1.5 rounded-xl bg-amber-500 px-3.5 py-2 text-xs font-extrabold text-white shadow-2xs transition hover:bg-amber-600 active:scale-95"
                      >
                        <Scale className="h-3.5 w-3.5" />
                        Fracciones / Pesar
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={() => handleQuickAddUnit(product)}
                        className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-extrabold text-white shadow-2xs transition active:scale-95 ${
                          added
                            ? "bg-emerald-600"
                            : "bg-teal-700 hover:bg-teal-800"
                        }`}
                      >
                        {added ? (
                          <>
                            <Check className="h-3.5 w-3.5" />
                            Agregado
                          </>
                        ) : (
                          <>
                            <Plus className="h-3.5 w-3.5" />
                            A la cuenta
                          </>
                        )}
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Botón flotante + Nuevo producto */}
      <button
        type="button"
        onClick={() => setShowCreateModal(true)}
        className="fixed right-4 bottom-24 z-30 flex items-center gap-2 rounded-2xl bg-teal-700 px-5 py-3.5 text-sm font-extrabold text-white shadow-lg shadow-teal-900/25 transition hover:bg-teal-800 active:scale-95 md:right-8 md:bottom-8"
      >
        <Plus className="h-5 w-5" />
        Nuevo producto
      </button>

      {/* Toast flotante */}
      {toast && (
        <div className="pointer-events-none fixed bottom-40 left-1/2 z-40 -translate-x-1/2 rounded-full bg-zinc-900 px-4 py-2 text-xs font-bold text-white shadow-lg md:bottom-10">
          {toast}
        </div>
      )}

      {/* Modal calculadora de peso */}
      {weightProduct && (
        <WeightCalculatorModal
          product={weightProduct}
          onClose={() => setWeightProduct(null)}
          onAddToCart={(grams, explicitAmount) => {
            addWeightProduct(weightProduct, grams, explicitAmount);
            flashToast(`${weightProduct.name} agregado a la cuenta`);
          }}
          onEditProduct={() => setEditingProduct(weightProduct)}
        />
      )}

      {/* Modal crear producto */}
      {showCreateModal && (
        <ProductFormModal
          categories={categories}
          defaultName={query.trim()}
          onClose={() => setShowCreateModal(false)}
          onSave={handleSaveProduct}
        />
      )}

      {/* Modal editar producto */}
      {editingProduct && (
        <ProductFormModal
          product={editingProduct}
          categories={categories}
          onClose={() => setEditingProduct(null)}
          onSave={handleSaveProduct}
          onDelete={handleDeleteProduct}
        />
      )}
    </div>
  );
}
