"use client";

import React, { useEffect, useMemo, useState } from "react";
import {
  ArrowRight,
  BookUser,
  Cloud,
  CloudOff,
  Download,
  History,
  Loader2,
  Receipt,
  Search,
  Settings,
  Store,
  X,
} from "lucide-react";
import { formatSoles } from "@/lib/pricing";
import { useStore } from "@/modules/store/StoreContext";
import { useCart } from "@/modules/pos/CartContext";
import { AuthScreen } from "@/modules/auth/AuthScreen";
import { OnboardingStoreScreen } from "@/modules/auth/OnboardingStoreScreen";
import { CatalogView } from "@/modules/catalog/CatalogView";
import { CartView } from "@/modules/pos/CartView";
import { DebtorsView } from "@/modules/debtors/DebtorsView";
import { SalesHistoryView } from "@/modules/sales/SalesHistoryView";
import { SettingsView } from "@/modules/settings/SettingsView";

type TabKey = "catalog" | "cart" | "debtors" | "history" | "settings";

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
}

export function AppShell() {
  const {
    configured,
    loading,
    user,
    store,
    sales,
    debtors,
    isOnline,
    syncing,
  } = useStore();
  const { itemCount, total } = useCart();
  const [activeTab, setActiveTab] = useState<TabKey>("catalog");
  const [focusDebtorId, setFocusDebtorId] = useState<string | null>(null);
  const [installPrompt, setInstallPrompt] =
    useState<BeforeInstallPromptEvent | null>(null);
  const [dismissedInstall, setDismissedInstall] = useState(false);

  const activeDebtorsCount = useMemo(
    () => debtors.filter((d) => !d.is_settled).length,
    [debtors]
  );

  useEffect(() => {
    const handler = (e: Event) => {
      e.preventDefault();
      setInstallPrompt(e as BeforeInstallPromptEvent);
    };
    window.addEventListener("beforeinstallprompt", handler);
    return () => window.removeEventListener("beforeinstallprompt", handler);
  }, []);

  async function handleInstallNow() {
    if (!installPrompt) return;
    await installPrompt.prompt();
    const choice = await installPrompt.userChoice;
    if (choice.outcome === "accepted") {
      setInstallPrompt(null);
    }
  }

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
        <p className="text-sm font-bold text-zinc-700">
          Abriendo Bodega La Esquina...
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
      {/* Barra lateral en PC / Tablet */}
      <aside className="hidden md:flex md:w-64 md:shrink-0 md:flex-col md:border-r md:border-[#E8E5DC] md:bg-white">
        <div className="flex items-center gap-3 border-b border-[#E8E5DC] px-5 py-4">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-teal-700 text-white shadow-xs">
            <Store className="h-5 w-5" />
          </div>
          <div className="min-w-0">
            <h1 className="truncate text-base font-extrabold text-zinc-900">
              {store.name}
            </h1>
            <span className="inline-flex items-center gap-1 text-[11px] font-bold text-teal-700">
              {isOnline ? (
                <>
                  <Cloud className="h-3 w-3" />
                  {syncing ? "Actualizando..." : "En línea"}
                </>
              ) : (
                <>
                  <CloudOff className="h-3 w-3 text-amber-600" />
                  Sin internet
                </>
              )}
            </span>
          </div>
        </div>

        <nav className="flex-1 space-y-1 p-3">
          <button
            type="button"
            onClick={() => setActiveTab("catalog")}
            className={`flex w-full items-center gap-3 rounded-xl px-3.5 py-3 text-sm font-extrabold transition ${
              activeTab === "catalog"
                ? "bg-teal-50 text-teal-900"
                : "text-zinc-700 hover:bg-zinc-100 hover:text-zinc-950"
            }`}
          >
            <Search className="h-5 w-5" />
            Buscar precios
          </button>

          <button
            type="button"
            onClick={() => setActiveTab("cart")}
            className={`flex w-full items-center justify-between rounded-xl px-3.5 py-3 text-sm font-extrabold transition ${
              activeTab === "cart"
                ? "bg-teal-50 text-teal-900"
                : "text-zinc-700 hover:bg-zinc-100 hover:text-zinc-950"
            }`}
          >
            <span className="flex items-center gap-3">
              <Receipt className="h-5 w-5" />
              Cuenta y vuelto
            </span>
            {itemCount > 0 && (
              <span className="tabular-nums rounded-full bg-teal-700 px-2.5 py-0.5 text-xs font-extrabold text-white">
                {formatSoles(total)}
              </span>
            )}
          </button>

          <button
            type="button"
            onClick={() => setActiveTab("debtors")}
            className={`flex w-full items-center justify-between rounded-xl px-3.5 py-3 text-sm font-extrabold transition ${
              activeTab === "debtors"
                ? "bg-amber-50 text-amber-950"
                : "text-zinc-700 hover:bg-zinc-100 hover:text-zinc-950"
            }`}
          >
            <span className="flex items-center gap-3">
              <BookUser className="h-5 w-5" />
              Fiados (Deudores)
            </span>
            {activeDebtorsCount > 0 && (
              <span className="tabular-nums rounded-full bg-amber-600 px-2 py-0.5 text-xs font-extrabold text-white">
                {activeDebtorsCount}
              </span>
            )}
          </button>

          <button
            type="button"
            onClick={() => setActiveTab("history")}
            className={`flex w-full items-center justify-between rounded-xl px-3.5 py-3 text-sm font-extrabold transition ${
              activeTab === "history"
                ? "bg-teal-50 text-teal-900"
                : "text-zinc-700 hover:bg-zinc-100 hover:text-zinc-950"
            }`}
          >
            <span className="flex items-center gap-3">
              <History className="h-5 w-5" />
              Historial de ventas
            </span>
            {sales.length > 0 && (
              <span className="tabular-nums rounded-full bg-zinc-100 px-2 py-0.5 text-xs font-bold text-zinc-700">
                {sales.length}
              </span>
            )}
          </button>

          <button
            type="button"
            onClick={() => setActiveTab("settings")}
            className={`flex w-full items-center gap-3 rounded-xl px-3.5 py-3 text-sm font-extrabold transition ${
              activeTab === "settings"
                ? "bg-teal-50 text-teal-900"
                : "text-zinc-700 hover:bg-zinc-100 hover:text-zinc-950"
            }`}
          >
            <Settings className="h-5 w-5" />
            Ajustes y App
          </button>
        </nav>
      </aside>

      {/* Cabecera móvil con acceso directo a Ajustes arriba a la derecha */}
      <header className="border-b border-[#E8E5DC] bg-white px-3.5 py-2.5 md:hidden">
        <div className="flex items-center justify-between gap-2">
          <div className="flex min-w-0 items-center gap-2.5">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-teal-700 text-white">
              <Store className="h-5 w-5" />
            </div>
            <div className="min-w-0">
              <h1 className="truncate text-base font-extrabold leading-tight text-zinc-950">
                {store.name}
              </h1>
              <span className="inline-flex items-center gap-1 text-[11px] font-bold text-teal-700">
                {isOnline ? (
                  <>
                    <Cloud className="h-3 w-3" />
                    {syncing ? "Sincronizando..." : "En línea"}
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

          <div className="flex shrink-0 items-center gap-1.5">
            {installPrompt && !dismissedInstall && (
              <div className="flex items-center">
                <button
                  type="button"
                  onClick={() => void handleInstallNow()}
                  className="inline-flex items-center gap-1 rounded-xl bg-teal-700 px-2.5 py-2 text-xs font-extrabold text-white shadow-2xs"
                >
                  <Download className="h-3.5 w-3.5" />
                  Instalar
                </button>
                <button
                  type="button"
                  aria-label="Ocultar aviso de instalación"
                  onClick={() => setDismissedInstall(true)}
                  className="p-1 text-zinc-400 hover:text-zinc-700"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </div>
            )}

            <button
              type="button"
              onClick={() => setActiveTab("settings")}
              aria-label="Ajustes"
              className={`inline-flex items-center gap-1 rounded-xl border px-2.5 py-2 text-xs font-extrabold transition ${
                activeTab === "settings"
                  ? "border-teal-700 bg-teal-50 text-teal-900"
                  : "border-zinc-200 bg-[#FAFAF7] text-zinc-700"
              }`}
            >
              <Settings className="h-4 w-4" />
              Ajustes
            </button>
          </div>
        </div>
      </header>

      {/* Contenido principal */}
      <main className="flex-1">
        {activeTab === "catalog" && <CatalogView />}
        {activeTab === "cart" && (
          <CartView
            onGoToCatalog={() => setActiveTab("catalog")}
            onGoToHistory={() => setActiveTab("history")}
            onOpenDebtorSheet={(debtorId) => {
              setFocusDebtorId(debtorId);
              setActiveTab("debtors");
            }}
          />
        )}
        {activeTab === "debtors" && (
          <DebtorsView
            initialDebtorId={focusDebtorId}
            onClearInitialDebtor={() => setFocusDebtorId(null)}
          />
        )}
        {activeTab === "history" && <SalesHistoryView />}
        {activeTab === "settings" && (
          <SettingsView
            installPromptAvailable={Boolean(installPrompt)}
            onTriggerInstall={handleInstallNow}
          />
        )}
      </main>

      {/* Barra rápida de cuenta activa en celular */}
      {itemCount > 0 && activeTab === "catalog" && (
        <div className="fixed right-[132px] bottom-[70px] left-3.5 z-30 md:hidden">
          <button
            type="button"
            onClick={() => setActiveTab("cart")}
            className="flex min-h-[50px] w-full items-center justify-between gap-2 rounded-2xl bg-zinc-900 px-4 py-3 text-white shadow-lg shadow-zinc-950/25 active:scale-[0.99]"
          >
            <div className="min-w-0 text-left">
              <span className="block text-[10px] font-bold tracking-wide text-zinc-300 uppercase">
                Cuenta ({itemCount})
              </span>
              <span className="tabular-nums block truncate text-base font-black text-emerald-300">
                {formatSoles(total)}
              </span>
            </div>
            <span className="inline-flex shrink-0 items-center gap-1 text-xs font-extrabold text-white">
              Cobrar
              <ArrowRight className="h-4 w-4" />
            </span>
          </button>
        </div>
      )}

      {/* Navegación inferior con las 4 herramientas diarias del mostrador */}
      <nav
        aria-label="Navegación principal"
        className="fixed right-0 bottom-0 left-0 z-30 border-t border-[#E2DDD0] bg-white/98 backdrop-blur-md md:hidden"
      >
        <div className="mx-auto grid max-w-md grid-cols-4 px-1.5 pt-1.5 pb-[max(0.5rem,env(safe-area-inset-bottom))]">
          <button
            type="button"
            onClick={() => setActiveTab("catalog")}
            className={`flex min-h-[50px] flex-col items-center justify-center gap-0.5 rounded-xl text-[11px] font-extrabold transition ${
              activeTab === "catalog"
                ? "bg-teal-50 text-teal-900"
                : "text-zinc-600"
            }`}
          >
            <Search
              className={`h-5 w-5 ${
                activeTab === "catalog" ? "stroke-[2.5]" : ""
              }`}
            />
            Precios
          </button>

          <button
            type="button"
            onClick={() => setActiveTab("cart")}
            className={`relative flex min-h-[50px] flex-col items-center justify-center gap-0.5 rounded-xl text-[11px] font-extrabold transition ${
              activeTab === "cart"
                ? "bg-teal-50 text-teal-900"
                : "text-zinc-600"
            }`}
          >
            <div className="relative">
              <Receipt
                className={`h-5 w-5 ${
                  activeTab === "cart" ? "stroke-[2.5]" : ""
                }`}
              />
              {itemCount > 0 && (
                <span className="tabular-nums absolute -top-1.5 -right-3.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-teal-700 px-1 text-[10px] font-black text-white">
                  {itemCount}
                </span>
              )}
            </div>
            Cuenta
          </button>

          <button
            type="button"
            onClick={() => setActiveTab("debtors")}
            className={`relative flex min-h-[50px] flex-col items-center justify-center gap-0.5 rounded-xl text-[11px] font-extrabold transition ${
              activeTab === "debtors"
                ? "bg-amber-50 text-amber-950"
                : "text-zinc-600"
            }`}
          >
            <div className="relative">
              <BookUser
                className={`h-5 w-5 ${
                  activeTab === "debtors" ? "stroke-[2.5]" : ""
                }`}
              />
              {activeDebtorsCount > 0 && (
                <span className="tabular-nums absolute -top-1.5 -right-3.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-amber-600 px-1 text-[10px] font-black text-white">
                  {activeDebtorsCount}
                </span>
              )}
            </div>
            Fiados
          </button>

          <button
            type="button"
            onClick={() => setActiveTab("history")}
            className={`flex min-h-[50px] flex-col items-center justify-center gap-0.5 rounded-xl text-[11px] font-extrabold transition ${
              activeTab === "history"
                ? "bg-teal-50 text-teal-900"
                : "text-zinc-600"
            }`}
          >
            <History
              className={`h-5 w-5 ${
                activeTab === "history" ? "stroke-[2.5]" : ""
              }`}
            />
            Historial
          </button>
        </div>
      </nav>
    </div>
  );
}
