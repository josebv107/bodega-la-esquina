"use client";

import React, { useEffect, useState } from "react";
import {
  BookUser,
  Check,
  Copy,
  Download,
  LogOut,
  QrCode,
  RefreshCw,
  Share2,
  Smartphone,
  Store,
  TrendingUp,
} from "lucide-react";
import { useStore } from "@/modules/store/StoreContext";
import { UNIT_LABELS } from "@/lib/pricing";

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
}

export function SettingsView() {
  const {
    user,
    store,
    role,
    products,
    categories,
    syncing,
    refreshData,
    updateStoreName,
    signOut,
  } = useStore();

  const [storeName, setStoreName] = useState(store?.name ?? "");
  const [savingName, setSavingName] = useState(false);
  const [savedNameOk, setSavedNameOk] = useState(false);
  const [copied, setCopied] = useState(false);
  const [installPrompt, setInstallPrompt] =
    useState<BeforeInstallPromptEvent | null>(null);

  useEffect(() => {
    if (store?.name) setStoreName(store.name);
  }, [store?.name]);

  useEffect(() => {
    const handler = (e: Event) => {
      e.preventDefault();
      setInstallPrompt(e as BeforeInstallPromptEvent);
    };
    window.addEventListener("beforeinstallprompt", handler);
    return () => window.removeEventListener("beforeinstallprompt", handler);
  }, []);

  async function handleCopyCode() {
    if (!store?.invite_code) return;
    try {
      await navigator.clipboard.writeText(store.invite_code);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      // Fallback silencioso
    }
  }

  function handleShareWhatsApp() {
    if (!store) return;
    const url = typeof window !== "undefined" ? window.location.origin : "";
    const text = `Hola, aquí está la app de ${store.name}: ${url}\n\n1) Crea tu cuenta o inicia sesión\n2) Toca "Tengo un código"\n3) Ingresa el código: ${store.invite_code}`;
    window.open(
      `https://wa.me/?text=${encodeURIComponent(text)}`,
      "_blank",
      "noopener,noreferrer"
    );
  }

  async function handleRenameStore(e: React.FormEvent) {
    e.preventDefault();
    if (!storeName.trim()) return;
    setSavingName(true);
    try {
      await updateStoreName(storeName);
      setSavedNameOk(true);
      window.setTimeout(() => setSavedNameOk(false), 2000);
    } finally {
      setSavingName(false);
    }
  }

  function handleExportCsv() {
    const catById = new Map(categories.map((c) => [c.id, c.name]));
    const headers = [
      "Nombre",
      "Marca o Nota",
      "Categoría",
      "Unidad",
      "Precio (S/)",
      "Precio por Kilo (S/)",
      "Código de Barras",
    ];
    const rows = products.map((p) => [
      p.name,
      p.brand_or_note ?? "",
      p.category_id ? catById.get(p.category_id) ?? "" : "",
      UNIT_LABELS[p.display_unit].long,
      p.display_price.toFixed(2),
      p.price_per_kg !== null ? p.price_per_kg.toFixed(2) : "",
      p.barcode ?? "",
    ]);

    const csv = [headers, ...rows]
      .map((line) =>
        line.map((cell) => `"${String(cell).replace(/"/g, '""')}"`).join(",")
      )
      .join("\n");

    const blob = new Blob(["\uFEFF" + csv], {
      type: "text/csv;charset=utf-8;",
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `precios-bodega-la-esquina-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  }

  function handleExportJson() {
    const payload = {
      exportedAt: new Date().toISOString(),
      store: store?.name,
      categories,
      products,
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], {
      type: "application/json",
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `respaldo-bodega-la-esquina-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
  }

  async function handleInstallPwa() {
    if (!installPrompt) return;
    await installPrompt.prompt();
    await installPrompt.userChoice;
    setInstallPrompt(null);
  }

  return (
    <div className="mx-auto max-w-2xl space-y-4 px-4 pt-4 pb-28 md:pb-10">
      <div>
        <h2 className="text-xl font-extrabold text-zinc-900">Ajustes</h2>
        <p className="text-xs font-medium text-zinc-500">
          Compartir con tu familia, respaldos e instalación en el celular
        </p>
      </div>

      {/* Compartir bodega con mamá / familia */}
      {store && (
        <section className="rounded-2xl border border-teal-200 bg-teal-50/70 p-5">
          <div className="flex items-start justify-between gap-3">
            <div>
              <h3 className="text-base font-extrabold text-teal-950">
                Compartir acceso con tu mamá
              </h3>
              <p className="mt-1 text-xs text-teal-900/80">
                Con este código pueden abrir la misma bodega en varios celulares
                y ver los precios actualizados al instante.
              </p>
            </div>
          </div>

          <div className="mt-4 flex items-center justify-between gap-2 rounded-xl border border-teal-200 bg-white px-4 py-3">
            <div>
              <span className="block text-[11px] font-bold tracking-wide text-zinc-400 uppercase">
                Código de invitación
              </span>
              <span className="tabular-nums text-2xl font-extrabold tracking-widest text-teal-800">
                {store.invite_code}
              </span>
            </div>
            <button
              type="button"
              onClick={() => void handleCopyCode()}
              className="inline-flex items-center gap-1.5 rounded-xl bg-teal-700 px-3.5 py-2.5 text-xs font-bold text-white hover:bg-teal-800"
            >
              {copied ? (
                <>
                  <Check className="h-4 w-4" />
                  Copiado
                </>
              ) : (
                <>
                  <Copy className="h-4 w-4" />
                  Copiar
                </>
              )}
            </button>
          </div>

          <button
            type="button"
            onClick={handleShareWhatsApp}
            className="mt-3 flex w-full items-center justify-center gap-2 rounded-xl bg-emerald-600 py-3 text-sm font-bold text-white transition hover:bg-emerald-700"
          >
            <Share2 className="h-4 w-4" />
            Enviar enlace y código por WhatsApp
          </button>
        </section>
      )}

      {/* Instalar en el celular (PWA) */}
      <section className="rounded-2xl border border-[#E8E5DC] bg-white p-5">
        <div className="flex items-center gap-2">
          <Smartphone className="h-5 w-5 text-teal-700" />
          <h3 className="text-base font-extrabold text-zinc-900">
            Instalar en el celular (como App)
          </h3>
        </div>

        {installPrompt ? (
          <button
            type="button"
            onClick={() => void handleInstallPwa()}
            className="mt-3 flex w-full items-center justify-center gap-2 rounded-xl bg-teal-700 py-3 text-sm font-bold text-white hover:bg-teal-800"
          >
            <Smartphone className="h-4 w-4" />
            Instalar Bodega La Esquina ahora
          </button>
        ) : (
          <div className="mt-2.5 space-y-1.5 text-xs text-zinc-600">
            <p>
              <strong>Android (Chrome):</strong> Toca los 3 puntitos arriba a la
              derecha → <em>“Instalar aplicación”</em> o{" "}
              <em>“Agregar a la pantalla principal”</em>.
            </p>
            <p>
              <strong>iPhone (Safari):</strong> Toca el botón{" "}
              <em>Compartir</em> abajo → <em>“Agregar a inicio”</em>.
            </p>
          </div>
        )}
      </section>

      {/* Nombre de la bodega */}
      {store && role === "owner" && (
        <section className="rounded-2xl border border-[#E8E5DC] bg-white p-5">
          <div className="mb-3 flex items-center gap-2">
            <Store className="h-5 w-5 text-teal-700" />
            <h3 className="text-base font-extrabold text-zinc-900">
              Datos de la bodega
            </h3>
          </div>
          <form onSubmit={handleRenameStore} className="flex gap-2">
            <input
              type="text"
              value={storeName}
              onChange={(e) => setStoreName(e.target.value)}
              className="flex-1 rounded-xl border border-zinc-300 px-3.5 py-2.5 text-sm font-semibold text-zinc-900 focus:border-teal-600 focus:outline-none"
            />
            <button
              type="submit"
              disabled={savingName}
              className="rounded-xl bg-teal-700 px-4 py-2.5 text-sm font-bold text-white hover:bg-teal-800 disabled:opacity-60"
            >
              {savedNameOk ? "Guardado" : "Guardar"}
            </button>
          </form>
        </section>
      )}

      {/* Sincronización y respaldos */}
      <section className="rounded-2xl border border-[#E8E5DC] bg-white p-5">
        <div className="flex items-center justify-between">
          <div>
            <h3 className="text-base font-extrabold text-zinc-900">
              Respaldo y sincronización
            </h3>
            <p className="text-xs text-zinc-500">
              {products.length} productos guardados en la nube (Supabase)
            </p>
          </div>
          <button
            type="button"
            onClick={() => void refreshData()}
            disabled={syncing}
            className="inline-flex items-center gap-1.5 rounded-xl border border-zinc-300 px-3 py-2 text-xs font-bold text-zinc-700 hover:bg-zinc-50"
          >
            <RefreshCw
              className={`h-3.5 w-3.5 ${syncing ? "animate-spin" : ""}`}
            />
            Sincronizar
          </button>
        </div>

        <div className="mt-3 grid grid-cols-2 gap-2">
          <button
            type="button"
            onClick={handleExportCsv}
            className="flex items-center justify-center gap-1.5 rounded-xl border border-zinc-300 bg-[#FAFAF7] py-2.5 text-xs font-bold text-zinc-800 hover:bg-zinc-100"
          >
            <Download className="h-4 w-4 text-teal-700" />
            Exportar Excel (CSV)
          </button>
          <button
            type="button"
            onClick={handleExportJson}
            className="flex items-center justify-center gap-1.5 rounded-xl border border-zinc-300 bg-[#FAFAF7] py-2.5 text-xs font-bold text-zinc-800 hover:bg-zinc-100"
          >
            <Download className="h-4 w-4 text-teal-700" />
            Respaldo JSON
          </button>
        </div>
      </section>

      {/* Próximos módulos escalables */}
      <section className="rounded-2xl border border-[#E8E5DC] bg-white p-5">
        <h3 className="text-sm font-extrabold tracking-wide text-zinc-500 uppercase">
          Próximos módulos preparados en la arquitectura
        </h3>
        <div className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-3">
          <div className="rounded-xl bg-[#FAFAF7] p-3">
            <QrCode className="h-5 w-5 text-teal-700" />
            <p className="mt-1.5 text-xs font-extrabold text-zinc-900">
              Escáner QR / Barras
            </p>
            <p className="mt-0.5 text-[11px] text-zinc-500">
              Campo de código ya listo en cada producto.
            </p>
          </div>
          <div className="rounded-xl bg-[#FAFAF7] p-3">
            <BookUser className="h-5 w-5 text-amber-600" />
            <p className="mt-1.5 text-xs font-extrabold text-zinc-900">
              Fiados y Deudores
            </p>
            <p className="mt-0.5 text-[11px] text-zinc-500">
              Libreta de clientes, abonos y recordatorio WhatsApp.
            </p>
          </div>
          <div className="rounded-xl bg-[#FAFAF7] p-3">
            <TrendingUp className="h-5 w-5 text-emerald-700" />
            <p className="mt-1.5 text-xs font-extrabold text-zinc-900">
              Ventas del día
            </p>
            <p className="mt-0.5 text-[11px] text-zinc-500">
              Control de Efectivo, Yape y Plin.
            </p>
          </div>
        </div>
      </section>

      {/* Cuenta */}
      <section className="flex items-center justify-between rounded-2xl border border-[#E8E5DC] bg-white p-4">
        <div className="min-w-0">
          <p className="truncate text-sm font-bold text-zinc-900">
            {user?.email}
          </p>
          <p className="text-xs text-zinc-500">
            Rol: {role === "owner" ? "Administrador" : "Equipo de tienda"}
          </p>
        </div>
        <button
          type="button"
          onClick={() => void signOut()}
          className="inline-flex shrink-0 items-center gap-1.5 rounded-xl border border-red-200 bg-red-50 px-3.5 py-2 text-xs font-bold text-red-700 hover:bg-red-100"
        >
          <LogOut className="h-4 w-4" />
          Salir
        </button>
      </section>
    </div>
  );
}
