"use client";

import React, { useState } from "react";
import {
  Cloud,
  CloudOff,
  Loader2,
  Receipt,
  Search,
  Settings,
  Store,
} from "lucide-react";
import { formatSoles } from "@/lib/pricing";
import { useStore } from "@/modules/store/StoreContext";
import { useCart } from "@/modules/pos/CartContext";
import { AuthScreen } from "@/modules/auth/AuthScreen";
import { OnboardingStoreScreen } from "@/modules/auth/OnboardingStoreScreen";
import { CatalogView } from "@/modules/catalog/CatalogView";
import { CartView } from "@/modules/pos/CartView";
import { SettingsView } from "@/modules/settings/SettingsView";

type TabKey = "catalog" | "cart" | "settings";

export function AppShell() {
  const { configured, loading, user, store, isOnline, syncing } = useStore();
  const { itemCount, total } = useCart();
  const [activeTab, setActiveTab] = useState<TabKey>("catalog");

  if (!configured) {
    return (
      <div className="flex min-h-dvh items-center justify-center bg-[#FAFAF7] p-6">
        <div className="max-w-md rounded-2xl border border-amber-200 bg-white p-6 text-center shadow-sm">
          <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-2xl bg-amber-100 text-amber-800">
            <Store className="h-6 w-6" />
          </div>
          <h1 className="text-lg font-extrabold text-zinc-900">
            Falta conectar Supabase
          </h1>
          <p className="mt-2 text-sm text-zinc-600">
            Configura{" "}
            <code className="rounded bg-zinc-100 px-1.5 py-0.5 text-xs">
              NEXT_PUBLIC_SUPABASE_URL
            </code>{" "}
            y{" "}
            <code className="rounded bg-zinc-100 px-1.5 py-0.5 text-xs">
              NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY
            </code>{" "}
            en las variables de entorno para activar Bodega La Esquina.
          </p>
        </div>
      </div>
    );
  }

  if (loading) {
    return (
      <div className="flex min-h-dvh flex-col items-center justify-center gap-3 bg-[#FAFAF7]">
        <Loader2 className="h-8 w-8 animate-spin text-teal-700" />
        <p className="text-sm font-semibold text-zinc-600">
          Cargando Bodega La Esquina...
        </p>
      </div>
    );
  }

  if (!user) {
    return <AuthScreen />;
  }

  if (!store) {
    return <OnboardingStoreScreen />;
  }

  return (
    <div className="flex min-h-dvh flex-col bg-[#FAFAF7] md:flex-row">
      {/* Barra lateral en PC / Tablet grande */}
      <aside className="hidden md:flex md:w-64 md:shrink-0 md:flex-col md:border-r md:border-[#E8E5DC] md:bg-white">
        <div className="flex items-center gap-3 border-b border-[#E8E5DC] px-5 py-4">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-teal-700 text-white shadow-xs">
            <Store className="h-5 w-5" />
          </div>
          <div className="min-w-0">
            <h1 className="truncate text-base font-extrabold text-zinc-900">
              {store.name}
            </h1>
            <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-teal-700">
              {isOnline ? (
                <>
                  <Cloud className="h-3 w-3" />
                  {syncing ? "Sincronizando..." : "En vivo"}
                </>
              ) : (
                <>
                  <CloudOff className="h-3 w-3 text-amber-600" />
                  Modo sin internet
                </>
              )}
            </span>
          </div>
        </div>

        <nav className="flex-1 space-y-1 p-3">
          <button
            type="button"
            onClick={() => setActiveTab("catalog")}
            className={`flex w-full items-center gap-3 rounded-xl px-3.5 py-3 text-sm font-bold transition ${
              activeTab === "catalog"
                ? "bg-teal-50 text-teal-900"
                : "text-zinc-600 hover:bg-zinc-100 hover:text-zinc-900"
            }`}
          >
            <Search className="h-5 w-5" />
            Catálogo y Precios
          </button>

          <button
            type="button"
            onClick={() => setActiveTab("cart")}
            className={`flex w-full items-center justify-between rounded-xl px-3.5 py-3 text-sm font-bold transition ${
              activeTab === "cart"
                ? "bg-teal-50 text-teal-900"
                : "text-zinc-600 hover:bg-zinc-100 hover:text-zinc-900"
            }`}
          >
            <span className="flex items-center gap-3">
              <Receipt className="h-5 w-5" />
              Cuenta rápida
            </span>
            {itemCount > 0 && (
              <span className="tabular-nums rounded-full bg-teal-700 px-2 py-0.5 text-xs font-extrabold text-white">
                {formatSoles(total)}
              </span>
            )}
          </button>

          <button
            type="button"
            onClick={() => setActiveTab("settings")}
            className={`flex w-full items-center gap-3 rounded-xl px-3.5 py-3 text-sm font-bold transition ${
              activeTab === "settings"
                ? "bg-teal-50 text-teal-900"
                : "text-zinc-600 hover:bg-zinc-100 hover:text-zinc-900"
            }`}
          >
            <Settings className="h-5 w-5" />
            Ajustes y Código
          </button>
        </nav>
      </aside>

      {/* Cabecera móvil */}
      <header className="flex items-center justify-between border-b border-[#E8E5DC] bg-white px-4 py-3 md:hidden">
        <div className="flex min-w-0 items-center gap-2.5">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-teal-700 text-white">
            <Store className="h-5 w-5" />
          </div>
          <div className="min-w-0">
            <h1 className="truncate text-base font-extrabold leading-tight text-zinc-900">
              {store.name}
            </h1>
            <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-teal-700">
              {isOnline ? (
                <>
                  <Cloud className="h-3 w-3" />
                  {syncing ? "Sincronizando..." : "Sincronizado"}
                </>
              ) : (
                <>
                  <CloudOff className="h-3 w-3 text-amber-600" />
                  Sin conexión
                </>
              )}
            </span>
          </div>
        </div>

        {itemCount > 0 && activeTab !== "cart" && (
          <button
            type="button"
            onClick={() => setActiveTab("cart")}
            className="tabular-nums inline-flex items-center gap-1.5 rounded-full bg-teal-700 px-3 py-1.5 text-xs font-extrabold text-white shadow-xs"
          >
            <Receipt className="h-3.5 w-3.5" />
            {formatSoles(total)}
          </button>
        )}
      </header>

      {/* Contenido principal */}
      <main className="flex-1">
        {activeTab === "catalog" && <CatalogView />}
        {activeTab === "cart" && (
          <CartView onGoToCatalog={() => setActiveTab("catalog")} />
        )}
        {activeTab === "settings" && <SettingsView />}
      </main>

      {/* Navegación inferior en móvil */}
      <nav className="fixed right-0 bottom-0 left-0 z-30 border-t border-[#E8E5DC] bg-white/95 backdrop-blur-md md:hidden">
        <div className="mx-auto grid max-w-md grid-cols-3 px-2 pt-1.5 pb-[max(0.5rem,env(safe-area-inset-bottom))]">
          <button
            type="button"
            onClick={() => setActiveTab("catalog")}
            className={`flex flex-col items-center gap-0.5 rounded-xl py-1.5 text-[11px] font-bold transition ${
              activeTab === "catalog" ? "text-teal-800" : "text-zinc-500"
            }`}
          >
            <Search
              className={`h-5 w-5 ${
                activeTab === "catalog" ? "stroke-[2.5]" : ""
              }`}
            />
            Catálogo
          </button>

          <button
            type="button"
            onClick={() => setActiveTab("cart")}
            className={`relative flex flex-col items-center gap-0.5 rounded-xl py-1.5 text-[11px] font-bold transition ${
              activeTab === "cart" ? "text-teal-800" : "text-zinc-500"
            }`}
          >
            <div className="relative">
              <Receipt
                className={`h-5 w-5 ${
                  activeTab === "cart" ? "stroke-[2.5]" : ""
                }`}
              />
              {itemCount > 0 && (
                <span className="tabular-nums absolute -top-1.5 -right-3 flex h-4 min-w-4 items-center justify-center rounded-full bg-teal-700 px-1 text-[10px] font-extrabold text-white">
                  {itemCount}
                </span>
              )}
            </div>
            Cuenta
          </button>

          <button
            type="button"
            onClick={() => setActiveTab("settings")}
            className={`flex flex-col items-center gap-0.5 rounded-xl py-1.5 text-[11px] font-bold transition ${
              activeTab === "settings" ? "text-teal-800" : "text-zinc-500"
            }`}
          >
            <Settings
              className={`h-5 w-5 ${
                activeTab === "settings" ? "stroke-[2.5]" : ""
              }`}
            />
            Ajustes
          </button>
        </div>
      </nav>
    </div>
  );
}
