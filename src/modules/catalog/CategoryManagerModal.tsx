"use client";

import React, { useState } from "react";
import {
  Check,
  Loader2,
  Pencil,
  Plus,
  Trash2,
  X,
} from "lucide-react";
import {
  CATEGORY_ICON_OPTIONS,
  CategoryIcon,
} from "@/components/CategoryIcon";
import { cleanProductName } from "@/lib/pricing";
import { useStore } from "@/modules/store/StoreContext";
import type { Category } from "@/types/database";

interface CategoryManagerModalProps {
  onClose: () => void;
}

export function CategoryManagerModal({ onClose }: CategoryManagerModalProps) {
  const {
    categories,
    products,
    createCategory,
    updateCategory,
    deleteCategory,
  } = useStore();

  const [newName, setNewName] = useState("");
  const [newIcon, setNewIcon] = useState("sparkles");
  const [creating, setCreating] = useState(false);

  const [editingId, setEditingId] = useState<string | null>(null);
  const [editName, setEditName] = useState("");
  const [editIcon, setEditIcon] = useState("package");
  const [savingEdit, setSavingEdit] = useState(false);

  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const countByCat = new Map<string, number>();
  for (const p of products) {
    if (p.category_id) {
      countByCat.set(p.category_id, (countByCat.get(p.category_id) ?? 0) + 1);
    }
  }

  async function handleCreate(e: React.FormEvent) {
    e.preventDefault();
    const cleaned = cleanProductName(newName);
    if (!cleaned) {
      setError("Escribe el nombre de la categoría.");
      return;
    }
    setError(null);
    setCreating(true);
    try {
      await createCategory(cleaned, newIcon);
      setNewName("");
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "No se pudo crear la categoría."
      );
    } finally {
      setCreating(false);
    }
  }

  function startEdit(cat: Category) {
    setEditingId(cat.id);
    setEditName(cat.name);
    setEditIcon(cat.icon || "package");
    setConfirmDeleteId(null);
    setError(null);
  }

  async function handleSaveEdit(id: string) {
    const cleaned = cleanProductName(editName);
    if (!cleaned) {
      setError("El nombre no puede estar vacío.");
      return;
    }
    setError(null);
    setSavingEdit(true);
    try {
      await updateCategory(id, { name: cleaned, icon: editIcon });
      setEditingId(null);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "No se pudo actualizar la categoría."
      );
    } finally {
      setSavingEdit(false);
    }
  }

  async function handleDelete(id: string) {
    setError(null);
    try {
      await deleteCategory(id);
      setConfirmDeleteId(null);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "No se pudo eliminar la categoría."
      );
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
        aria-label="Administrar categorías"
        className="flex max-h-[92dvh] w-full max-w-md flex-col overflow-hidden rounded-t-3xl bg-white shadow-2xl sm:rounded-3xl dark:border dark:border-[#243240] dark:bg-[#131C24]"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-[#E8E5DC] px-5 py-4 dark:border-[#243240]">
          <div>
            <h2 className="text-lg font-extrabold text-zinc-900 dark:text-slate-100">
              Categorías de la bodega
            </h2>
            <p className="text-xs text-zinc-500 dark:text-slate-400">
              Agrega, renombra o cambia el ícono cuando quieras
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar"
            className="rounded-xl p-2 text-zinc-500 hover:bg-zinc-100 dark:text-slate-400 dark:hover:bg-[#1A2631]"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="flex-1 space-y-4 overflow-y-auto p-5">
          {error && (
            <div className="rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs font-semibold text-red-700 dark:border-red-800 dark:bg-red-950/60 dark:text-red-300">
              {error}
            </div>
          )}

          {/* Crear nueva categoría */}
          <form
            onSubmit={handleCreate}
            className="space-y-3 rounded-2xl border border-teal-200 bg-teal-50/45 p-3.5 dark:border-teal-800/60 dark:bg-teal-950/35"
          >
            <span className="block text-xs font-extrabold text-teal-950 dark:text-teal-200">
              Nueva categoría
            </span>

            <div className="flex gap-2">
              <input
                type="text"
                autoCapitalize="words"
                value={newName}
                onChange={(e) => setNewName(e.target.value)}
                onBlur={() => setNewName((prev) => cleanProductName(prev))}
                placeholder="Ej. Bebés, Helados, Librería..."
                className="min-w-0 flex-1 rounded-xl border border-zinc-300 bg-white px-3.5 py-2.5 text-sm font-semibold text-zinc-900 focus:border-teal-600 focus:outline-none dark:border-[#2B3B4B] dark:bg-[#1A2631] dark:text-slate-100"
              />
              <button
                type="submit"
                disabled={creating}
                className="inline-flex shrink-0 items-center gap-1 rounded-xl bg-teal-700 px-3.5 py-2.5 text-xs font-extrabold text-white hover:bg-teal-800 disabled:opacity-60 dark:bg-teal-600"
              >
                {creating ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Plus className="h-4 w-4" />
                )}
                Crear
              </button>
            </div>

            <div className="flex flex-wrap gap-1.5">
              {CATEGORY_ICON_OPTIONS.map((opt) => {
                const selected = newIcon === opt.key;
                return (
                  <button
                    key={opt.key}
                    type="button"
                    title={opt.label}
                    onClick={() => setNewIcon(opt.key)}
                    className={`flex h-9 w-9 items-center justify-center rounded-xl border transition ${
                      selected
                        ? "border-teal-700 bg-teal-700 text-white dark:border-teal-400 dark:bg-teal-600"
                        : "border-zinc-200 bg-white text-zinc-600 hover:border-teal-400 dark:border-[#2B3B4B] dark:bg-[#131C24] dark:text-slate-300"
                    }`}
                  >
                    <CategoryIcon icon={opt.key} className="h-4 w-4" />
                  </button>
                );
              })}
            </div>
          </form>

          {/* Lista de categorías existentes */}
          <div className="divide-y divide-zinc-100 overflow-hidden rounded-2xl border border-[#E8E5DC] dark:divide-[#202D3A] dark:border-[#243240]">
            {categories.map((cat) => {
              const count = countByCat.get(cat.id) ?? 0;
              const isEditing = editingId === cat.id;
              const isConfirmingDel = confirmDeleteId === cat.id;

              return (
                <div key={cat.id} className="bg-white p-3.5 dark:bg-[#131C24]">
                  {isEditing ? (
                    <div className="space-y-2.5">
                      <div className="flex gap-2">
                        <input
                          type="text"
                          autoFocus
                          autoCapitalize="words"
                          value={editName}
                          onChange={(e) => setEditName(e.target.value)}
                          onBlur={() =>
                            setEditName((prev) => cleanProductName(prev))
                          }
                          className="min-w-0 flex-1 rounded-xl border border-teal-600 bg-[#FAFAF7] px-3 py-2 text-sm font-bold text-zinc-900 focus:outline-none dark:bg-[#1A2631] dark:text-slate-100"
                        />
                        <button
                          type="button"
                          disabled={savingEdit}
                          onClick={() => void handleSaveEdit(cat.id)}
                          className="inline-flex items-center gap-1 rounded-xl bg-teal-700 px-3 py-2 text-xs font-extrabold text-white dark:bg-teal-600"
                        >
                          <Check className="h-4 w-4" />
                          Guardar
                        </button>
                        <button
                          type="button"
                          onClick={() => setEditingId(null)}
                          aria-label="Cancelar"
                          className="rounded-xl bg-zinc-100 p-2 text-zinc-600 dark:bg-[#1A2631] dark:text-slate-300"
                        >
                          <X className="h-4 w-4" />
                        </button>
                      </div>
                      <div className="flex flex-wrap gap-1">
                        {CATEGORY_ICON_OPTIONS.map((opt) => (
                          <button
                            key={opt.key}
                            type="button"
                            title={opt.label}
                            onClick={() => setEditIcon(opt.key)}
                            className={`flex h-8 w-8 items-center justify-center rounded-lg border ${
                              editIcon === opt.key
                                ? "border-teal-700 bg-teal-700 text-white dark:bg-teal-600"
                                : "border-zinc-200 bg-[#FAFAF7] text-zinc-600 dark:border-[#2B3B4B] dark:bg-[#1A2631] dark:text-slate-300"
                            }`}
                          >
                            <CategoryIcon icon={opt.key} className="h-3.5 w-3.5" />
                          </button>
                        ))}
                      </div>
                    </div>
                  ) : isConfirmingDel ? (
                    <div className="space-y-2 rounded-xl border border-red-200 bg-red-50 p-2.5 dark:border-red-900/60 dark:bg-red-950/50">
                      <p className="text-xs font-bold text-red-900 dark:text-red-200">
                        ¿Eliminar “{cat.name}”?{" "}
                        {count > 0
                          ? `Sus ${count} productos quedarán sin categoría (no se borrarán).`
                          : "No tiene productos."}
                      </p>
                      <div className="flex justify-end gap-2">
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteId(null)}
                          className="rounded-lg bg-white px-2.5 py-1 text-xs font-bold text-zinc-700 dark:bg-[#131C24] dark:text-slate-200"
                        >
                          Cancelar
                        </button>
                        <button
                          type="button"
                          onClick={() => void handleDelete(cat.id)}
                          className="rounded-lg bg-red-600 px-2.5 py-1 text-xs font-bold text-white"
                        >
                          Sí, eliminar
                        </button>
                      </div>
                    </div>
                  ) : (
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex min-w-0 items-center gap-2.5">
                        <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-teal-50 text-teal-700 dark:bg-teal-950/70 dark:text-teal-300">
                          <CategoryIcon
                            name={cat.name}
                            icon={cat.icon}
                            className="h-4 w-4"
                          />
                        </div>
                        <div className="min-w-0">
                          <p className="truncate text-sm font-extrabold text-zinc-900 dark:text-slate-100">
                            {cat.name}
                          </p>
                          <p className="text-xs text-zinc-500 dark:text-slate-400">
                            {count} {count === 1 ? "producto" : "productos"}
                          </p>
                        </div>
                      </div>

                      <div className="flex shrink-0 items-center gap-1">
                        <button
                          type="button"
                          onClick={() => startEdit(cat)}
                          aria-label={`Editar ${cat.name}`}
                          className="rounded-xl p-2 text-zinc-500 hover:bg-zinc-100 hover:text-zinc-900 dark:text-slate-400 dark:hover:bg-[#1A2631] dark:hover:text-white"
                        >
                          <Pencil className="h-4 w-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteId(cat.id)}
                          aria-label={`Eliminar ${cat.name}`}
                          className="rounded-xl p-2 text-zinc-400 hover:bg-red-50 hover:text-red-600 dark:text-slate-500 dark:hover:bg-red-950/50 dark:hover:text-red-400"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
}
