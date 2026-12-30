"use client";

import React, { useEffect, useState } from "react";
import {
  BellRing,
  BookUser,
  Check,
  CheckCircle2,
  Copy,
  Download,
  FolderCog,
  Loader2,
  LogOut,
  Monitor,
  Moon,
  QrCode,
  RefreshCw,
  Share2,
  Smartphone,
  Sparkles,
  Store,
  Sun,
  TrendingUp,
  Type,
} from "lucide-react";
import {
  useTheme,
  type ThemePreference,
} from "@/modules/theme/ThemeContext";
import { useStore } from "@/modules/store/StoreContext";
import { CategoryManagerModal } from "@/modules/catalog/CategoryManagerModal";
import { UNIT_LABELS } from "@/lib/pricing";

interface SettingsViewProps {
  installPromptAvailable?: boolean;
  onTriggerInstall?: () => Promise<void>;
  onOpenYapeAlerts?: () => void;
}

const THEME_OPTIONS: {
  value: ThemePreference;
  label: string;
  hint: string;
  Icon: React.ComponentType<{ className?: string }>;
}[] = [
  {
    value: "light",
    label: "Claro",
    hint: "Fondo cálido",
    Icon: Sun,
  },
  {
    value: "dark",
    label: "Oscuro",
    hint: "Descansa la vista",
    Icon: Moon,
  },
  {
    value: "system",
    label: "Automático",
    hint: "Según tu celular",
    Icon: Monitor,
  },
];

export function SettingsView({
  installPromptAvailable = false,
  onTriggerInstall,
  onOpenYapeAlerts,
}: SettingsViewProps) {
  const { theme, setTheme } = useTheme();
  const {
    user,
    store,
    role,
    products,
    categories,
    syncing,
    refreshData,
    updateStoreName,
    autoClassifyExistingProducts,
    normalizeAllProductNames,
    signOut,
  } = useStore();

  const [storeName, setStoreName] = useState(store?.name ?? "");
  const [savingName, setSavingName] = useState(false);
  const [savedNameOk, setSavedNameOk] = useState(false);
  const [copied, setCopied] = useState(false);
  const [classifying, setClassifying] = useState(false);
  const [classifyMsg, setClassifyMsg] = useState<string | null>(null);
  const [normalizingNames, setNormalizingNames] = useState(false);
  const [normalizeMsg, setNormalizeMsg] = useState<string | null>(null);
  const [showCatManager, setShowCatManager] = useState(false);
  const [isStandalone, setIsStandalone] = useState(false);

  useEffect(() => {
    if (store?.name) setStoreName(store.name);
  }, [store?.name]);

  useEffect(() => {
    if (typeof window === "undefined") return;
    const standalone =
      window.matchMedia("(display-mode: standalone)").matches ||
      Boolean(
        (window.navigator as unknown as { standalone?: boolean }).standalone
      );
    setIsStandalone(standalone);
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

  async function handleAutoClassify() {
    setClassifying(true);
    setClassifyMsg(null);
    try {
      const updatedCount = await autoClassifyExistingProducts();
      if (updatedCount > 0) {
        setClassifyMsg(
          `¡Listo! Se ordenaron automáticamente ${updatedCount} productos en su categoría correcta.`
        );
      } else {
        setClassifyMsg(
          "Todos tus productos ya están bien ubicados en sus categorías."
        );
      }
    } catch (err) {
      setClassifyMsg(
        err instanceof Error ? err.message : "No se pudo reclasificar."
      );
    } finally {
      setClassifying(false);
    }
  }

  async function handleNormalizeNames() {
    setNormalizingNames(true);
    setNormalizeMsg(null);
    try {
      const count = await normalizeAllProductNames();
      if (count > 0) {
        setNormalizeMsg(
          `¡Listo! Se formatearon ${count} productos con Mayúscula Inicial.`
        );
      } else {
        setNormalizeMsg(
          "Todos tus productos ya tienen Mayúscula Inicial en cada palabra."
        );
      }
    } catch (err) {
      setNormalizeMsg(
        err instanceof Error ? err.message : "No se pudieron formatear."
      );
    } finally {
      setNormalizingNames(false);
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

  return (
    <div className="mx-auto max-w-2xl space-y-4 px-4 pt-4 pb-28 md:pb-10">
      <div>
        <h2 className="text-xl font-extrabold text-zinc-900 dark:text-slate-100">
          Ajustes
        </h2>
        <p className="text-xs font-medium text-zinc-600 dark:text-slate-400">
          Apariencia, instalación en celular, orden automático y respaldos
        </p>
      </div>

      {/* Apariencia: Modo claro / oscuro / automático */}
      <section className="rounded-2xl border border-[#E8E5DC] bg-white p-5 dark:border-[#243240] dark:bg-[#131C24]">
        <div className="flex items-center gap-2">
          <Moon className="h-5 w-5 text-teal-700 dark:text-teal-400" />
          <h3 className="text-base font-extrabold text-zinc-900 dark:text-slate-100">
            Apariencia de la pantalla
          </h3>
        </div>
        <p className="mt-1 text-xs text-zinc-600 dark:text-slate-400">
          Elige el tema que prefieras o cámbialo rápido con el botón de luna/sol
          en la barra superior.
        </p>

        <div className="mt-3 grid grid-cols-3 gap-2">
          {THEME_OPTIONS.map(({ value, label, hint, Icon }) => {
            const active = theme === value;
            return (
              <button
                key={value}
                type="button"
                onClick={() => setTheme(value)}
                className={`flex flex-col items-center justify-center gap-1 rounded-xl border px-2.5 py-3 text-center transition ${
                  active
                    ? "border-teal-700 bg-teal-50 text-teal-950 ring-1 ring-teal-700 dark:border-teal-400 dark:bg-teal-950/70 dark:text-teal-200 dark:ring-teal-400"
                    : "border-zinc-200 bg-[#FAFAF7] text-zinc-700 hover:bg-zinc-100 dark:border-[#2B3B4B] dark:bg-[#1A2631] dark:text-slate-300 dark:hover:bg-[#243240]"
                }`}
              >
                <Icon
                  className={`h-5 w-5 ${
                    active
                      ? "text-teal-700 dark:text-teal-300"
                      : "text-zinc-500 dark:text-slate-400"
                  }`}
                />
                <span className="text-xs font-extrabold">{label}</span>
                <span className="text-[10px] font-medium opacity-80">
                  {hint}
                </span>
              </button>
            );
          })}
        </div>
      </section>

      {/* Alertas de Yape en tiempo real */}
      {onOpenYapeAlerts && (
        <section className="rounded-2xl border border-purple-200 bg-purple-50/75 p-5 dark:border-purple-800/60 dark:bg-purple-950/35">
          <div className="flex items-center gap-2">
            <BellRing className="h-5 w-5 text-purple-700 dark:text-purple-400" />
            <h3 className="text-base font-extrabold text-purple-950 dark:text-purple-200">
              Alertas de Yape en tu celular
            </h3>
          </div>
          <p className="mt-1 text-xs text-purple-900/80 dark:text-purple-300/80">
            Recibe sonido y aviso instantáneo con monto y nombre aunque el
            celular donde llegan los Yapes lo tenga tu mamá.
          </p>
          <button
            type="button"
            onClick={onOpenYapeAlerts}
            className="mt-3 flex w-full items-center justify-center gap-2 rounded-xl bg-purple-700 py-3 text-sm font-extrabold text-white hover:bg-purple-800"
          >
            <BellRing className="h-4 w-4" />
            Abrir alertas y guía de conexión Yape
          </button>
        </section>
      )}

      {/* Categorías y Formato de Nombres */}
      <section className="space-y-3 rounded-2xl border border-[#E8E5DC] bg-white p-5 dark:border-[#243240] dark:bg-[#131C24]">
        <div className="flex items-center gap-2">
          <FolderCog className="h-5 w-5 text-teal-700 dark:text-teal-400" />
          <h3 className="text-base font-extrabold text-zinc-900 dark:text-slate-100">
            Categorías y nombres
          </h3>
        </div>
        <p className="text-xs text-zinc-600 dark:text-slate-400">
          Crea o edita tus {categories.length} categorías (ej. Cuidado Personal,
          Mascotas, Helados) o estandariza los nombres con Mayúscula Inicial.
        </p>

        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
          <button
            type="button"
            onClick={() => setShowCatManager(true)}
            className="flex items-center justify-center gap-2 rounded-xl border border-teal-700 bg-teal-50 py-2.5 text-xs font-extrabold text-teal-900 hover:bg-teal-100 dark:border-teal-500 dark:bg-teal-950/60 dark:text-teal-200"
          >
            <FolderCog className="h-4 w-4" />
            Administrar categorías ({categories.length})
          </button>

          <button
            type="button"
            onClick={() => void handleNormalizeNames()}
            disabled={normalizingNames}
            className="flex items-center justify-center gap-2 rounded-xl border border-zinc-300 bg-[#FAFAF7] py-2.5 text-xs font-extrabold text-zinc-800 hover:bg-zinc-100 disabled:opacity-60 dark:border-[#2B3B4B] dark:bg-[#1A2631] dark:text-slate-200"
          >
            {normalizingNames ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <Type className="h-4 w-4 text-teal-700 dark:text-teal-400" />
            )}
            Mayúscula Inicial a todos
          </button>
        </div>

        {normalizeMsg && (
          <p className="rounded-xl bg-emerald-50 px-3 py-2 text-xs font-bold text-emerald-900 dark:bg-emerald-950/60 dark:text-emerald-300">
            {normalizeMsg}
          </p>
        )}
      </section>

      {/* Instalar en el celular (PWA) */}
      <section className="rounded-2xl border border-[#E8E5DC] bg-white p-5 dark:border-[#243240] dark:bg-[#131C24]">
        <div className="flex items-center gap-2">
          <Smartphone className="h-5 w-5 text-teal-700 dark:text-teal-400" />
          <h3 className="text-base font-extrabold text-zinc-900 dark:text-slate-100">
            Instalar aplicación en el celular
          </h3>
        </div>

        {isStandalone ? (
          <p className="mt-2 flex items-center gap-2 rounded-xl bg-emerald-50 px-3.5 py-2.5 text-xs font-bold text-emerald-900 dark:bg-emerald-950/60 dark:text-emerald-300">
            <CheckCircle2 className="h-4 w-4 shrink-0" />
            Ya estás usando Bodega La Esquina instalada como aplicación.
          </p>
        ) : installPromptAvailable && onTriggerInstall ? (
          <button
            type="button"
            onClick={() => void onTriggerInstall()}
            className="mt-3 flex w-full items-center justify-center gap-2 rounded-xl bg-teal-700 py-3.5 text-sm font-extrabold text-white hover:bg-teal-800 dark:bg-teal-600 dark:hover:bg-teal-500"
          >
            <Smartphone className="h-4 w-4" />
            Instalar Bodega La Esquina ahora
          </button>
        ) : (
          <div className="mt-2.5 space-y-1.5 text-xs text-zinc-700 dark:text-slate-300">
            <p>
              <strong>En Android (Chrome):</strong> Toca los 3 puntitos{" "}
              <strong>⋮</strong> arriba a la derecha →{" "}
              <strong>“Instalar aplicación”</strong> (si antes te salió error,
              recarga la página una vez para tomar el nuevo ícono).
            </p>
            <p>
              <strong>En iPhone (Safari):</strong> Toca el botón{" "}
              <strong>Compartir</strong> abajo →{" "}
              <strong>“Agregar a inicio”</strong>.
            </p>
          </div>
        )}
      </section>

      {/* Auto-ordenar categorías de productos existentes */}
      <section className="rounded-2xl border border-[#E8E5DC] bg-white p-5 dark:border-[#243240] dark:bg-[#131C24]">
        <div className="flex items-start justify-between gap-3">
          <div>
            <div className="flex items-center gap-2">
              <Sparkles className="h-5 w-5 text-teal-700 dark:text-teal-400" />
              <h3 className="text-base font-extrabold text-zinc-900 dark:text-slate-100">
                Ordenar categorías automáticamente
              </h3>
            </div>
            <p className="mt-1 text-xs text-zinc-600 dark:text-slate-400">
              Revisa tus productos actuales y mueve automáticamente frutas,
              bebidas, limpieza o golosinas que hayan quedado en Abarrotes.
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={() => void handleAutoClassify()}
          disabled={classifying}
          className="mt-3 flex w-full items-center justify-center gap-2 rounded-xl border border-teal-700 bg-teal-50 py-3 text-sm font-extrabold text-teal-900 hover:bg-teal-100 disabled:opacity-60 dark:border-teal-500 dark:bg-teal-950/60 dark:text-teal-200 dark:hover:bg-teal-950"
        >
          {classifying ? (
            <Loader2 className="h-4 w-4 animate-spin" />
          ) : (
            <Sparkles className="h-4 w-4" />
          )}
          Ordenar categorías de mis {products.length} productos
        </button>

        {classifyMsg && (
          <p className="mt-2.5 rounded-xl bg-emerald-50 px-3 py-2 text-xs font-bold text-emerald-900 dark:bg-emerald-950/60 dark:text-emerald-300">
            {classifyMsg}
          </p>
        )}
      </section>

      {/* Compartir bodega con mamá / familia */}
      {store && (
        <section className="rounded-2xl border border-teal-200 bg-teal-50/70 p-5 dark:border-teal-800/60 dark:bg-teal-950/35">
          <div>
            <h3 className="text-base font-extrabold text-teal-950 dark:text-teal-200">
              Compartir acceso con tu mamá
            </h3>
            <p className="mt-1 text-xs text-teal-900/80 dark:text-teal-300/80">
              Con este código pueden abrir la misma bodega en otro celular o PC
              y ver los precios actualizados al instante.
            </p>
          </div>

          <div className="mt-4 flex items-center justify-between gap-2 rounded-xl border border-teal-200 bg-white px-4 py-3 dark:border-teal-800/60 dark:bg-[#131C24]">
            <div>
              <span className="block text-[11px] font-bold tracking-wide text-zinc-500 uppercase dark:text-slate-400">
                Código de invitación
              </span>
              <span className="tabular-nums text-2xl font-black tracking-widest text-teal-800 dark:text-teal-300">
                {store.invite_code}
              </span>
            </div>
            <button
              type="button"
              onClick={() => void handleCopyCode()}
              className="inline-flex items-center gap-1.5 rounded-xl bg-teal-700 px-3.5 py-2.5 text-xs font-extrabold text-white hover:bg-teal-800 dark:bg-teal-600 dark:hover:bg-teal-500"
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
            className="mt-3 flex w-full items-center justify-center gap-2 rounded-xl bg-emerald-600 py-3 text-sm font-extrabold text-white transition hover:bg-emerald-700"
          >
            <Share2 className="h-4 w-4" />
            Enviar enlace y código por WhatsApp
          </button>
        </section>
      )}

      {/* Nombre de la bodega */}
      {store && role === "owner" && (
        <section className="rounded-2xl border border-[#E8E5DC] bg-white p-5 dark:border-[#243240] dark:bg-[#131C24]">
          <div className="mb-3 flex items-center gap-2">
            <Store className="h-5 w-5 text-teal-700 dark:text-teal-400" />
            <h3 className="text-base font-extrabold text-zinc-900 dark:text-slate-100">
              Nombre de la bodega
            </h3>
          </div>
          <form onSubmit={handleRenameStore} className="flex gap-2">
            <input
              type="text"
              value={storeName}
              onChange={(e) => setStoreName(e.target.value)}
              className="flex-1 rounded-xl border border-zinc-300 bg-white px-3.5 py-2.5 text-sm font-semibold text-zinc-900 focus:border-teal-600 focus:outline-none dark:border-[#2B3B4B] dark:bg-[#1A2631] dark:text-slate-100 dark:focus:border-teal-400"
            />
            <button
              type="submit"
              disabled={savingName}
              className="rounded-xl bg-teal-700 px-4 py-2.5 text-sm font-extrabold text-white hover:bg-teal-800 disabled:opacity-60 dark:bg-teal-600 dark:hover:bg-teal-500"
            >
              {savedNameOk ? "Guardado" : "Guardar"}
            </button>
          </form>
        </section>
      )}

      {/* Sincronización y respaldos */}
      <section className="rounded-2xl border border-[#E8E5DC] bg-white p-5 dark:border-[#243240] dark:bg-[#131C24]">
        <div className="flex items-center justify-between">
          <div>
            <h3 className="text-base font-extrabold text-zinc-900 dark:text-slate-100">
              Respaldo y sincronización
            </h3>
            <p className="text-xs text-zinc-600 dark:text-slate-400">
              {products.length} productos guardados en la nube
            </p>
          </div>
          <button
            type="button"
            onClick={() => void refreshData()}
            disabled={syncing}
            className="inline-flex items-center gap-1.5 rounded-xl border border-zinc-300 px-3 py-2 text-xs font-extrabold text-zinc-700 hover:bg-zinc-50 dark:border-[#2B3B4B] dark:bg-[#1A2631] dark:text-slate-200 dark:hover:bg-[#243240]"
          >
            <RefreshCw
              className={`h-3.5 w-3.5 ${syncing ? "animate-spin" : ""}`}
            />
            Actualizar
          </button>
        </div>

        <div className="mt-3 grid grid-cols-2 gap-2">
          <button
            type="button"
            onClick={handleExportCsv}
            className="flex items-center justify-center gap-1.5 rounded-xl border border-zinc-300 bg-[#FAFAF7] py-2.5 text-xs font-extrabold text-zinc-800 hover:bg-zinc-100 dark:border-[#2B3B4B] dark:bg-[#1A2631] dark:text-slate-200 dark:hover:bg-[#243240]"
          >
            <Download className="h-4 w-4 text-teal-700 dark:text-teal-400" />
            Excel (CSV)
          </button>
          <button
            type="button"
            onClick={handleExportJson}
            className="flex items-center justify-center gap-1.5 rounded-xl border border-zinc-300 bg-[#FAFAF7] py-2.5 text-xs font-extrabold text-zinc-800 hover:bg-zinc-100 dark:border-[#2B3B4B] dark:bg-[#1A2631] dark:text-slate-200 dark:hover:bg-[#243240]"
          >
            <Download className="h-4 w-4 text-teal-700 dark:text-teal-400" />
            Respaldo JSON
          </button>
        </div>
      </section>

      {/* Módulos de la bodega */}
      <section className="rounded-2xl border border-[#E8E5DC] bg-white p-5 dark:border-[#243240] dark:bg-[#131C24]">
        <h3 className="text-xs font-extrabold tracking-wide text-zinc-500 uppercase dark:text-slate-400">
          Módulos incluidos y próximos
        </h3>
        <div className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-3">
          <div className="rounded-xl bg-[#FAFAF7] p-3 dark:bg-[#1A2631]">
            <BookUser className="h-5 w-5 text-amber-600 dark:text-amber-400" />
            <p className="mt-1.5 text-xs font-extrabold text-zinc-900 dark:text-slate-100">
              Fiados y Deudores
            </p>
            <p className="mt-0.5 text-[11px] text-zinc-600 dark:text-slate-400">
              Activo en la pestaña Fiados.
            </p>
          </div>
          <div className="rounded-xl bg-[#FAFAF7] p-3 dark:bg-[#1A2631]">
            <TrendingUp className="h-5 w-5 text-emerald-700 dark:text-emerald-400" />
            <p className="mt-1.5 text-xs font-extrabold text-zinc-900 dark:text-slate-100">
              Historial y Boletas
            </p>
            <p className="mt-0.5 text-[11px] text-zinc-600 dark:text-slate-400">
              Activo en la pestaña Historial.
            </p>
          </div>
          <div className="rounded-xl bg-[#FAFAF7] p-3 dark:bg-[#1A2631]">
            <QrCode className="h-5 w-5 text-teal-700 dark:text-teal-400" />
            <p className="mt-1.5 text-xs font-extrabold text-zinc-900 dark:text-slate-100">
              Escáner de Barras / QR
            </p>
            <p className="mt-0.5 text-[11px] text-zinc-600 dark:text-slate-400">
              Activo con cámara en Precios y Cuenta.
            </p>
          </div>
        </div>
      </section>

      {/* Cuenta */}
      <section className="flex items-center justify-between rounded-2xl border border-[#E8E5DC] bg-white p-4 dark:border-[#243240] dark:bg-[#131C24]">
        <div className="min-w-0">
          <p className="truncate text-sm font-bold text-zinc-900 dark:text-slate-100">
            {user?.email}
          </p>
          <p className="text-xs text-zinc-600 dark:text-slate-400">
            Rol: {role === "owner" ? "Administrador" : "Equipo de tienda"}
          </p>
        </div>
        <button
          type="button"
          onClick={() => void signOut()}
          className="inline-flex shrink-0 items-center gap-1.5 rounded-xl border border-red-200 bg-red-50 px-3.5 py-2 text-xs font-extrabold text-red-700 hover:bg-red-100 dark:border-red-900/60 dark:bg-red-950/50 dark:text-red-300 dark:hover:bg-red-950"
        >
          <LogOut className="h-4 w-4" />
          Salir
        </button>
      </section>

      {showCatManager && (
        <CategoryManagerModal onClose={() => setShowCatManager(false)} />
      )}
    </div>
  );
}
