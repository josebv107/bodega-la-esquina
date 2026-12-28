"use client";

import React, { useMemo, useState } from "react";
import { CheckCircle2, ListPlus, Loader2, X } from "lucide-react";
import { UNIT_LABELS, formatSoles } from "@/lib/pricing";
import { parseBulkProductLines } from "@/lib/categoryDetector";
import { CategoryIcon } from "@/components/CategoryIcon";
import type { Category, ProductInput } from "@/types/database";

interface BulkAddModalProps {
  categories: Category[];
  onClose: () => void;
  onSaveBulk: (inputs: ProductInput[]) => Promise<number>;
}

export function BulkAddModal({
  categories,
  onClose,
  onSaveBulk,
}: BulkAddModalProps) {
  const [text, setText] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const parsedLines = useMemo(
    () => parseBulkProductLines(text, categories),
    [text, categories]
  );

  const validInputs = useMemo(
    () =>
      parsedLines
        .filter((l) => l.valid && l.input)
        .map((l) => l.input as ProductInput),
    [parsedLines]
  );

  const invalidLines = useMemo(
    () => parsedLines.filter((l) => !l.valid),
    [parsedLines]
  );

  async function handleImport() {
    if (validInputs.length === 0) return;
    setError(null);
    setSaving(true);
    try {
      await onSaveBulk(validInputs);
      onClose();
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "No se pudieron guardar los productos."
      );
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
        aria-labelledby="bulk-modal-title"
        className="max-h-[93dvh] w-full max-w-lg overflow-y-auto rounded-t-3xl bg-white shadow-2xl sm:rounded-3xl dark:border dark:border-[#243240] dark:bg-[#131C24]"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="sticky top-0 z-10 flex items-center justify-between border-b border-[#E8E5DC] bg-white px-5 py-4 dark:border-[#243240] dark:bg-[#131C24]">
          <div className="flex items-center gap-2">
            <ListPlus className="h-5 w-5 text-teal-700 dark:text-teal-400" />
            <h2
              id="bulk-modal-title"
              className="text-lg font-extrabold text-zinc-900 dark:text-slate-100"
            >
              Carga rápida por lista
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar"
            className="rounded-xl p-2 text-zinc-500 hover:bg-zinc-100 hover:text-zinc-900 dark:text-slate-400 dark:hover:bg-[#1A2631] dark:hover:text-white"
          >
            <X className="h-6 w-6" />
          </button>
        </div>

        <div className="space-y-4 p-5">
          <div className="rounded-xl border border-teal-200 bg-teal-50/70 p-3.5 text-xs text-teal-950 dark:border-teal-800/60 dark:bg-teal-950/50 dark:text-teal-200">
            <p className="font-bold">
              Escribe o pega varios productos (uno por línea):
            </p>
            <p className="mt-1 text-teal-900/85 dark:text-teal-300/90">
              La categoría y unidad se detectan solas. Agrega{" "}
              <strong>kg</strong>, <strong>1/2</strong> o <strong>1/4</strong>{" "}
              al final si es a granel.
            </p>
          </div>

          <textarea
            rows={6}
            value={text}
            onChange={(e) => setText(e.target.value)}
            placeholder={`Coca Cola 1.5 L - 6.50\nCamote amarillo - 2.80 kg\nQueso fresco - 5.50 1/4\nHot Dog Razzeto x3 - 3.50`}
            className="w-full rounded-2xl border border-zinc-300 bg-white p-3.5 text-sm font-medium text-zinc-900 placeholder:text-zinc-400 focus:border-teal-600 focus:ring-2 focus:ring-teal-600/20 focus:outline-none dark:border-[#2B3B4B] dark:bg-[#1A2631] dark:text-slate-100 dark:placeholder:text-slate-500"
          />

          {parsedLines.length > 0 && (
            <div className="space-y-2">
              <p className="text-xs font-extrabold tracking-wide text-zinc-500 uppercase dark:text-slate-400">
                Vista previa ({validInputs.length} listos)
              </p>
              <div className="max-h-48 divide-y divide-zinc-100 overflow-y-auto rounded-xl border border-[#E8E5DC] bg-[#FAFAF7] dark:divide-[#243240] dark:border-[#243240] dark:bg-[#1A2631]">
                {parsedLines.map((line) =>
                  line.valid && line.input ? (
                    <div
                      key={line.lineNumber}
                      className="flex items-center justify-between gap-2 px-3 py-2 text-xs"
                    >
                      <div className="flex min-w-0 items-center gap-1.5">
                        <CategoryIcon
                          name={line.categoryName}
                          className="h-3.5 w-3.5 shrink-0 text-teal-700 dark:text-teal-400"
                        />
                        <span className="truncate font-bold text-zinc-900 dark:text-slate-100">
                          {line.input.name}
                        </span>
                        <span className="shrink-0 text-zinc-500 dark:text-slate-400">
                          · {line.categoryName}
                        </span>
                      </div>
                      <span className="tabular-nums shrink-0 font-extrabold text-teal-800 dark:text-teal-300">
                        {formatSoles(line.input.display_price)}{" "}
                        {UNIT_LABELS[line.input.display_unit].short}
                      </span>
                    </div>
                  ) : (
                    <div
                      key={line.lineNumber}
                      className="bg-red-50 px-3 py-2 text-xs font-medium text-red-700 dark:bg-red-950/60 dark:text-red-300"
                    >
                      Línea {line.lineNumber} (“{line.raw}”): {line.error}
                    </div>
                  )
                )}
              </div>
            </div>
          )}

          {error && (
            <div className="rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-sm font-semibold text-red-700 dark:border-red-800 dark:bg-red-950/60 dark:text-red-300">
              {error}
            </div>
          )}

          <button
            type="button"
            onClick={() => void handleImport()}
            disabled={
              saving || validInputs.length === 0 || invalidLines.length > 0
            }
            className="flex w-full items-center justify-center gap-2 rounded-xl bg-teal-700 py-3.5 text-base font-extrabold text-white shadow-xs transition hover:bg-teal-800 disabled:opacity-50 dark:bg-teal-600 dark:hover:bg-teal-500"
          >
            {saving ? (
              <Loader2 className="h-5 w-5 animate-spin" />
            ) : (
              <CheckCircle2 className="h-5 w-5" />
            )}
            Guardar {validInputs.length}{" "}
            {validInputs.length === 1 ? "producto" : "productos"}
          </button>
        </div>
      </div>
    </div>
  );
}
