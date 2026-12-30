"use client";

import React, { useState } from "react";
import {
  BellRing,
  Check,
  Copy,
  RefreshCw,
  ShieldCheck,
  Smartphone,
  Trash2,
  Volume2,
  X,
} from "lucide-react";
import { formatSoles } from "@/lib/pricing";
import { useStore } from "@/modules/store/StoreContext";

interface YapeAlertsModalProps {
  onClose: () => void;
}

function formatYapeTime(isoDate: string): string {
  const date = new Date(isoDate);
  if (Number.isNaN(date.getTime())) return "";
  const timeStr = date.toLocaleTimeString("es-PE", {
    hour: "2-digit",
    minute: "2-digit",
  });
  const diffMin = Math.floor((Date.now() - date.getTime()) / 60000);
  if (diffMin <= 0) return `${timeStr} · ahora`;
  if (diffMin < 60) return `${timeStr} · hace ${diffMin} min`;
  const today = new Date();
  const isSameDay =
    date.getDate() === today.getDate() &&
    date.getMonth() === today.getMonth() &&
    date.getFullYear() === today.getFullYear();
  if (isSameDay) return `Hoy ${timeStr}`;
  const dateStr = date.toLocaleDateString("es-PE", {
    day: "2-digit",
    month: "short",
  });
  return `${dateStr} ${timeStr}`;
}

export function YapeAlertsModal({ onClose }: YapeAlertsModalProps) {
  const {
    store,
    yapeNotifications,
    sendTestYapeNotification,
    deleteYapeNotification,
    regenerateYapeWebhookToken,
  } = useStore();

  const [tab, setTab] = useState<"feed" | "setup">("feed");
  const [testing, setTesting] = useState(false);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [regenerating, setRegenerating] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);

  const origin =
    typeof window !== "undefined"
      ? window.location.origin
      : "https://bodega-la-esquina.vercel.app";
  const webhookToken = store?.yape_webhook_token ?? "";
  const webhookUrl = webhookToken
    ? `${origin}/api/webhooks/yape?token=${webhookToken}`
    : "";
  const jsonTemplate = `{"title":"[not_title]","text":"[not_text]"}`;

  async function copyText(key: string, text: string) {
    if (!text) return;
    try {
      await navigator.clipboard.writeText(text);
      setCopiedKey(key);
      window.setTimeout(() => setCopiedKey(null), 2000);
    } catch {
      // Silencioso
    }
  }

  async function handleTest() {
    setTesting(true);
    setFeedback(null);
    try {
      await sendTestYapeNotification();
      setFeedback("¡Alerta de prueba enviada! Deberías escuchar el timbre.");
    } catch (err) {
      setFeedback(
        err instanceof Error ? err.message : "No se pudo enviar la prueba."
      );
    } finally {
      setTesting(false);
    }
  }

  async function handleRegenerate() {
    setRegenerating(true);
    setFeedback(null);
    try {
      await regenerateYapeWebhookToken();
      setFeedback(
        "Se generó un nuevo enlace secreto. Actualízalo en MacroDroid en el celular de tu mamá."
      );
    } catch (err) {
      setFeedback(
        err instanceof Error ? err.message : "No se pudo regenerar el enlace."
      );
    } finally {
      setRegenerating(false);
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
        aria-label="Alertas de Yape"
        className="flex max-h-[92dvh] w-full max-w-lg flex-col overflow-hidden rounded-t-3xl bg-white shadow-2xl sm:rounded-3xl dark:border dark:border-[#243240] dark:bg-[#131C24]"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-purple-200 bg-purple-700 px-5 py-4 text-white dark:border-purple-900/60 dark:bg-purple-900">
          <div className="flex items-center gap-2.5">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-white/15">
              <BellRing className="h-5 w-5" />
            </div>
            <div>
              <h2 className="text-lg font-extrabold leading-tight">
                Alertas de Yape en vivo
              </h2>
              <p className="text-xs text-purple-100">
                Mira los pagos aunque el celular del Yape no esté contigo
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar"
            className="rounded-xl p-2 text-purple-100 hover:bg-white/15 hover:text-white"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Pestañas */}
        <div className="border-b border-[#E8E5DC] bg-[#FAFAF7] p-2.5 dark:border-[#243240] dark:bg-[#0B1116]">
          <div className="grid grid-cols-2 rounded-xl bg-white p-1 shadow-2xs dark:bg-[#131C24]">
            <button
              type="button"
              onClick={() => setTab("feed")}
              className={`rounded-lg py-2 text-xs font-extrabold transition ${
                tab === "feed"
                  ? "bg-purple-700 text-white"
                  : "text-zinc-600 dark:text-slate-300"
              }`}
            >
              Yapes recibidos ({yapeNotifications.length})
            </button>
            <button
              type="button"
              onClick={() => setTab("setup")}
              className={`rounded-lg py-2 text-xs font-extrabold transition ${
                tab === "setup"
                  ? "bg-purple-700 text-white"
                  : "text-zinc-600 dark:text-slate-300"
              }`}
            >
              Conectar celular (Gratis)
            </button>
          </div>
        </div>

        <div className="flex-1 overflow-y-auto p-4">
          {feedback && (
            <div className="mb-3 rounded-xl border border-purple-200 bg-purple-50 px-3.5 py-2.5 text-xs font-bold text-purple-950 dark:border-purple-800/60 dark:bg-purple-950/50 dark:text-purple-200">
              {feedback}
            </div>
          )}

          {tab === "feed" ? (
            <div className="space-y-3">
              <button
                type="button"
                disabled={testing}
                onClick={() => void handleTest()}
                className="flex w-full items-center justify-center gap-2 rounded-xl border border-purple-300 bg-purple-50 py-2.5 text-xs font-extrabold text-purple-900 hover:bg-purple-100 disabled:opacity-60 dark:border-purple-700/70 dark:bg-purple-950/50 dark:text-purple-200"
              >
                <Volume2 className="h-4 w-4" />
                {testing
                  ? "Enviando prueba..."
                  : "Probar sonido y alerta ahora"}
              </button>

              {yapeNotifications.length === 0 ? (
                <div className="rounded-2xl border-2 border-dashed border-zinc-200 p-6 text-center dark:border-[#2B3B4B]">
                  <Smartphone className="mx-auto mb-2 h-8 w-8 text-purple-600 dark:text-purple-400" />
                  <p className="text-sm font-extrabold text-zinc-900 dark:text-slate-100">
                    Todavía no hay alertas de Yape
                  </p>
                  <p className="mt-1 text-xs text-zinc-500 dark:text-slate-400">
                    Toca “Conectar celular (Gratis)” arriba para vincular el
                    celular de tu mamá en 2 minutos.
                  </p>
                </div>
              ) : (
                <div className="space-y-2">
                  {yapeNotifications.map((item) => (
                    <div
                      key={item.id}
                      className="flex items-center justify-between gap-3 rounded-2xl border border-purple-200 bg-white p-3.5 shadow-2xs dark:border-purple-900/50 dark:bg-[#1A2631]"
                    >
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <p className="truncate text-sm font-black text-zinc-950 dark:text-white">
                            {item.sender_name}
                          </p>
                          {item.source === "test" && (
                            <span className="rounded bg-zinc-100 px-1.5 py-0.5 text-[10px] font-bold text-zinc-600 dark:bg-slate-800 dark:text-slate-300">
                              Prueba
                            </span>
                          )}
                          {item.security_code && (
                            <span className="inline-flex items-center gap-0.5 rounded bg-purple-100 px-1.5 py-0.5 text-[10px] font-extrabold text-purple-900 dark:bg-purple-900/70 dark:text-purple-200">
                              <ShieldCheck className="h-3 w-3" />
                              Cód: {item.security_code}
                            </span>
                          )}
                        </div>
                        <p className="mt-0.5 text-xs font-semibold text-zinc-500 dark:text-slate-400">
                          {formatYapeTime(item.received_at)}
                        </p>
                      </div>

                      <div className="flex shrink-0 items-center gap-2">
                        <span className="tabular-nums rounded-xl bg-purple-700 px-3 py-1.5 text-base font-black text-white">
                          {formatSoles(item.amount)}
                        </span>
                        <button
                          type="button"
                          onClick={() => void deleteYapeNotification(item.id)}
                          aria-label="Eliminar alerta"
                          className="rounded-lg p-1.5 text-zinc-400 hover:bg-red-50 hover:text-red-600 dark:text-slate-500 dark:hover:bg-red-950/50 dark:hover:text-red-400"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          ) : (
            <div className="space-y-3.5 text-xs text-zinc-700 dark:text-slate-300">
              <div className="rounded-2xl border border-emerald-200 bg-emerald-50 p-3.5 text-emerald-950 dark:border-emerald-800/60 dark:bg-emerald-950/50 dark:text-emerald-200">
                <p className="font-extrabold">
                  ¿Cómo funciona sin comisión y en 1 segundo?
                </p>
                <p className="mt-1">
                  El celular donde llegan los Yapes reenvía automáticamente la
                  notificación a tu bodega. Aquí suena un timbre y ves el{" "}
                  <strong>monto exacto, nombre y código de seguridad</strong> al
                  instante.
                </p>
              </div>

              <div className="space-y-2.5 rounded-2xl border border-[#E8E5DC] bg-[#FAFAF7] p-4 dark:border-[#243240] dark:bg-[#1A2631]">
                <p className="text-sm font-black text-zinc-900 dark:text-white">
                  Pasos en el celular que recibe los Yapes (Android):
                </p>
                <ol className="list-decimal space-y-2 pl-4">
                  <li>
                    Instala gratis <strong>MacroDroid</strong> (o{" "}
                    <em>Notification Forwarder</em>) desde Google Play.
                  </li>
                  <li>
                    Crea una Macro → <strong>Disparador:</strong>{" "}
                    <em>Notificación recibida</em> → elige la app{" "}
                    <strong>Yape</strong>.
                  </li>
                  <li>
                    En <strong>Acción:</strong> elige{" "}
                    <em>Solicitud HTTP (POST)</em>, marca{" "}
                    <strong>Content-Type: application/json</strong> y pega estos
                    dos datos:
                  </li>
                </ol>

                <div className="space-y-2 pt-1">
                  <div>
                    <span className="mb-1 block text-[11px] font-bold uppercase text-zinc-500 dark:text-slate-400">
                      1. URL de tu bodega (secreta):
                    </span>
                    <div className="flex items-center gap-1.5 rounded-xl border border-zinc-300 bg-white p-2 dark:border-[#2B3B4B] dark:bg-[#131C24]">
                      <code className="min-w-0 flex-1 truncate text-[11px] font-semibold text-zinc-800 dark:text-slate-200">
                        {webhookUrl || "Cargando enlace..."}
                      </code>
                      <button
                        type="button"
                        onClick={() => void copyText("url", webhookUrl)}
                        className="inline-flex shrink-0 items-center gap-1 rounded-lg bg-purple-700 px-2.5 py-1.5 text-[11px] font-extrabold text-white"
                      >
                        {copiedKey === "url" ? (
                          <Check className="h-3.5 w-3.5" />
                        ) : (
                          <Copy className="h-3.5 w-3.5" />
                        )}
                        {copiedKey === "url" ? "Copiado" : "Copiar"}
                      </button>
                    </div>
                  </div>

                  <div>
                    <span className="mb-1 block text-[11px] font-bold uppercase text-zinc-500 dark:text-slate-400">
                      2. Cuerpo JSON (Body):
                    </span>
                    <div className="flex items-center gap-1.5 rounded-xl border border-zinc-300 bg-white p-2 dark:border-[#2B3B4B] dark:bg-[#131C24]">
                      <code className="min-w-0 flex-1 truncate text-[11px] font-semibold text-zinc-800 dark:text-slate-200">
                        {jsonTemplate}
                      </code>
                      <button
                        type="button"
                        onClick={() => void copyText("json", jsonTemplate)}
                        className="inline-flex shrink-0 items-center gap-1 rounded-lg bg-purple-700 px-2.5 py-1.5 text-[11px] font-extrabold text-white"
                      >
                        {copiedKey === "json" ? (
                          <Check className="h-3.5 w-3.5" />
                        ) : (
                          <Copy className="h-3.5 w-3.5" />
                        )}
                        {copiedKey === "json" ? "Copiado" : "Copiar"}
                      </button>
                    </div>
                  </div>
                </div>

                <p className="pt-1 text-[11px] text-zinc-500 dark:text-slate-400">
                  Tip: Los anuncios de publicidad de Yape sin monto en soles se
                  ignoran solos para no darte falsas alarmas.
                </p>
              </div>

              <div className="rounded-2xl border border-[#E8E5DC] bg-white p-3.5 dark:border-[#243240] dark:bg-[#131C24]">
                <p className="font-bold text-zinc-900 dark:text-slate-100">
                  Opción oficial alternativa: Yape Empresa
                </p>
                <p className="mt-1 text-[11px] text-zinc-600 dark:text-slate-400">
                  Si alguna vez pasan a Yape Empresa, trae la función oficial{" "}
                  <em>Perfil Ayudante</em> para ver los pagos en tu celular (ten
                  en cuenta que Yape Empresa cobra comisión por venta). El método
                  de MacroDroid de arriba es 100% gratis.
                </p>
              </div>

              <button
                type="button"
                disabled={regenerating}
                onClick={() => void handleRegenerate()}
                className="inline-flex items-center gap-1.5 text-[11px] font-bold text-zinc-500 underline underline-offset-2 hover:text-zinc-800 dark:text-slate-400 dark:hover:text-slate-200"
              >
                <RefreshCw
                  className={`h-3.5 w-3.5 ${regenerating ? "animate-spin" : ""}`}
                />
                Regenerar enlace secreto
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
