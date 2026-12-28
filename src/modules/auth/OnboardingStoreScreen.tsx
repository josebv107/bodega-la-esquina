"use client";

import React, { useState } from "react";
import { KeyRound, Loader2, LogOut, Sparkles, Store } from "lucide-react";
import { useStore } from "@/modules/store/StoreContext";

export function OnboardingStoreScreen() {
  const { user, createStore, joinStoreByCode, signOut } = useStore();
  const [tab, setTab] = useState<"create" | "join">("create");
  const [storeName, setStoreName] = useState("Bodega La Esquina");
  const [withSamples, setWithSamples] = useState(true);
  const [inviteCode, setInviteCode] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleCreate(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      await createStore(storeName, withSamples);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "No se pudo crear la bodega."
      );
    } finally {
      setSubmitting(false);
    }
  }

  async function handleJoin(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    if (!inviteCode.trim()) {
      setError("Escribe el código de invitación (ej. ESQ-1234).");
      return;
    }
    setSubmitting(true);
    try {
      await joinStoreByCode(inviteCode);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "No se pudo unir a la bodega."
      );
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="flex min-h-dvh flex-col items-center justify-center bg-[#FAFAF7] px-4 py-8">
      <div className="w-full max-w-md">
        <div className="mb-6 text-center">
          <div className="mx-auto mb-3 flex h-14 w-14 items-center justify-center rounded-2xl bg-teal-700 text-white shadow-sm">
            <Store className="h-7 w-7" />
          </div>
          <h1 className="text-2xl font-extrabold text-zinc-900">
            ¡Bienvenido!
          </h1>
          <p className="mt-1 text-sm text-zinc-600">
            Conectado como <span className="font-semibold">{user?.email}</span>
          </p>
        </div>

        <div className="rounded-2xl border border-[#E8E5DC] bg-white p-6 shadow-sm">
          <div className="mb-5 grid grid-cols-2 rounded-xl bg-zinc-100 p-1">
            <button
              type="button"
              onClick={() => {
                setTab("create");
                setError(null);
              }}
              className={`rounded-lg py-2.5 text-sm font-bold transition ${
                tab === "create"
                  ? "bg-white text-teal-800 shadow-xs"
                  : "text-zinc-600"
              }`}
            >
              Crear bodega
            </button>
            <button
              type="button"
              onClick={() => {
                setTab("join");
                setError(null);
              }}
              className={`rounded-lg py-2.5 text-sm font-bold transition ${
                tab === "join"
                  ? "bg-white text-teal-800 shadow-xs"
                  : "text-zinc-600"
              }`}
            >
              Tengo un código
            </button>
          </div>

          {tab === "create" ? (
            <form onSubmit={handleCreate} className="space-y-4">
              <div>
                <label
                  htmlFor="store-name"
                  className="mb-1.5 block text-sm font-semibold text-zinc-800"
                >
                  Nombre de tu bodega
                </label>
                <input
                  id="store-name"
                  type="text"
                  required
                  value={storeName}
                  onChange={(e) => setStoreName(e.target.value)}
                  placeholder="Bodega La Esquina"
                  className="w-full rounded-xl border border-zinc-300 px-4 py-3 text-base font-medium text-zinc-900 focus:border-teal-600 focus:ring-2 focus:ring-teal-600/20 focus:outline-none"
                />
              </div>

              <label className="flex cursor-pointer items-start gap-3 rounded-xl border border-amber-200 bg-amber-50/70 p-3.5">
                <input
                  type="checkbox"
                  checked={withSamples}
                  onChange={(e) => setWithSamples(e.target.checked)}
                  className="mt-0.5 h-5 w-5 rounded border-amber-400 accent-teal-700"
                />
                <span className="text-sm text-zinc-800">
                  <span className="flex items-center gap-1 font-bold text-amber-900">
                    <Sparkles className="h-4 w-4" />
                    Cargar 8 productos de ejemplo
                  </span>
                  <span className="mt-0.5 block text-xs text-zinc-600">
                    Azúcar rubia, arroces por saco, aceitunas por ¼ kg y bebidas
                    para probar la calculadora al instante (puedes editarlos o
                    borrarlos cuando quieras).
                  </span>
                </span>
              </label>

              {error && (
                <div className="rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-sm font-medium text-red-700">
                  {error}
                </div>
              )}

              <button
                type="submit"
                disabled={submitting}
                className="flex w-full items-center justify-center gap-2 rounded-xl bg-teal-700 py-3.5 text-base font-bold text-white transition hover:bg-teal-800 disabled:opacity-60"
              >
                {submitting && <Loader2 className="h-5 w-5 animate-spin" />}
                Empezar con {storeName.trim() || "mi bodega"}
              </button>
            </form>
          ) : (
            <form onSubmit={handleJoin} className="space-y-4">
              <div>
                <label
                  htmlFor="invite-code"
                  className="mb-1.5 block text-sm font-semibold text-zinc-800"
                >
                  Código de invitación de la bodega
                </label>
                <div className="relative">
                  <KeyRound className="pointer-events-none absolute top-1/2 left-3.5 h-5 w-5 -translate-y-1/2 text-zinc-400" />
                  <input
                    id="invite-code"
                    type="text"
                    required
                    value={inviteCode}
                    onChange={(e) =>
                      setInviteCode(e.target.value.toUpperCase())
                    }
                    placeholder="Ej. ESQ-4821"
                    className="w-full rounded-xl border border-zinc-300 py-3 pr-4 pl-11 text-base font-bold tracking-wider text-zinc-900 uppercase placeholder:font-normal placeholder:tracking-normal focus:border-teal-600 focus:ring-2 focus:ring-teal-600/20 focus:outline-none"
                  />
                </div>
                <p className="mt-1.5 text-xs text-zinc-500">
                  Pide este código en la pestaña <strong>Ajustes</strong> del
                  celular donde se creó la bodega para compartir los mismos
                  precios en tiempo real.
                </p>
              </div>

              {error && (
                <div className="rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-sm font-medium text-red-700">
                  {error}
                </div>
              )}

              <button
                type="submit"
                disabled={submitting}
                className="flex w-full items-center justify-center gap-2 rounded-xl bg-teal-700 py-3.5 text-base font-bold text-white transition hover:bg-teal-800 disabled:opacity-60"
              >
                {submitting && <Loader2 className="h-5 w-5 animate-spin" />}
                Unirme a la bodega
              </button>
            </form>
          )}
        </div>

        <button
          type="button"
          onClick={() => void signOut()}
          className="mx-auto mt-4 flex items-center gap-1.5 text-sm font-medium text-zinc-500 hover:text-zinc-800"
        >
          <LogOut className="h-4 w-4" />
          Cerrar sesión
        </button>
      </div>
    </div>
  );
}
