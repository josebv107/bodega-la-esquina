"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  AlertCircle,
  ArrowRight,
  Camera,
  Check,
  Flashlight,
  FlashlightOff,
  Link2,
  Loader2,
  Minus,
  Pencil,
  Plus,
  Recycle,
  RotateCw,
  Scale,
  ScanBarcode,
  Search,
  Tag,
  Volume2,
  VolumeX,
  X,
} from "lucide-react";
import {
  UNIT_LABELS,
  calculateWeightPrice,
  formatSoles,
  getEffectivePricePerKg,
  getExpirationStatus,
  getStockStatus,
  matchesProductQuery,
} from "@/lib/pricing";
import {
  cleanBarcode,
  decodeBarcodeFromImageFile,
  findProductByBarcode,
  playScanFeedback,
  startCameraScanner,
  type CameraScannerController,
} from "@/lib/barcodeScanner";
import { CategoryIcon } from "@/components/CategoryIcon";
import { useStore } from "@/modules/store/StoreContext";
import { useCart } from "@/modules/pos/CartContext";
import type { PriceTier, Product } from "@/types/database";

interface BarcodeScannerModalProps {
  mode?: "counter" | "pick";
  onClose: () => void;
  /** En modo 'pick' (desde formulario de producto), devuelve el código leído y cierra */
  onPickBarcode?: (barcode: string) => void;
  /** En modo 'counter', permite crear un producto nuevo con el código ya precargado */
  onCreateNewWithBarcode?: (barcode: string) => void;
  /** Permite abrir el editor completo de un producto escaneado */
  onEditProduct?: (product: Product) => void;
  /** Permite abrir la calculadora de peso si el producto escaneado es a granel */
  onOpenWeightCalculator?: (product: Product) => void;
  /** Permite saltar directo a la pestaña Cuenta / Pedido */
  onGoToCart?: () => void;
}

export function BarcodeScannerModal({
  mode = "counter",
  onClose,
  onPickBarcode,
  onCreateNewWithBarcode,
  onEditProduct,
  onOpenWeightCalculator,
  onGoToCart,
}: BarcodeScannerModalProps) {
  const { products, categories, assignProductBarcode, updateProductStock } =
    useStore();
  const {
    items: cartItems,
    itemCount,
    total: cartTotal,
    addUnitProduct,
    addTierProduct,
    incrementItem,
    decrementItem,
  } = useCart();

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const controllerRef = useRef<CameraScannerController | null>(null);
  const photoInputRef = useRef<HTMLInputElement | null>(null);

  const [cameraReady, setCameraReady] = useState(false);
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [hasTorch, setHasTorch] = useState(false);
  const [torchOn, setTorchOn] = useState(false);
  const [soundOn, setSoundOn] = useState(true);
  const [scanFlash, setScanFlash] = useState(false);
  const [lockingCode, setLockingCode] = useState<string | null>(null);
  const [decodingPhoto, setDecodingPhoto] = useState(false);
  const [updatingStock, setUpdatingStock] = useState(false);

  const [scannedCode, setScannedCode] = useState<string>("");
  const [manualCode, setManualCode] = useState("");
  const [showManualInput, setShowManualInput] = useState(false);

  // Estado para vincular un código nuevo a un producto existente de la bodega
  const [showLinkSearch, setShowLinkSearch] = useState(false);
  const [linkQuery, setLinkQuery] = useState("");
  const [linkingId, setLinkingId] = useState<string | null>(null);
  const [linkSuccessMsg, setLinkSuccessMsg] = useState<string | null>(null);
  const [actionNotice, setActionNotice] = useState<string | null>(null);

  const soundOnRef = useRef(soundOn);
  useEffect(() => {
    soundOnRef.current = soundOn;
  }, [soundOn]);

  const handleCodeDetectedRef = useRef<(code: string) => void>(() => {});

  handleCodeDetectedRef.current = (rawCode: string) => {
    const clean = cleanBarcode(rawCode);
    if (!clean) return;

    playScanFeedback(soundOnRef.current);
    setScanFlash(true);
    window.setTimeout(() => setScanFlash(false), 380);

    if (mode === "pick") {
      onPickBarcode?.(clean);
      onClose();
      return;
    }

    setScannedCode(clean);
    setShowLinkSearch(false);
    setLinkQuery("");
    setLinkSuccessMsg(null);
    setActionNotice(null);
  };

  const [retrySeed, setRetrySeed] = useState(0);

  useEffect(() => {
    const videoEl = videoRef.current;
    if (!videoEl) return;

    setCameraReady(false);
    setCameraError(null);
    setTorchOn(false);

    const ctrl = startCameraScanner({
      video: videoEl,
      onDetected: (code) => {
        setLockingCode(null);
        handleCodeDetectedRef.current(code);
      },
      onError: (msg) => setCameraError(msg),
      onCandidateProgress: (cand) => setLockingCode(cand),
      onReady: ({ hasTorch: torchAvailable }) => {
        setCameraReady(true);
        setHasTorch(torchAvailable);
      },
    });

    controllerRef.current = ctrl;

    return () => {
      ctrl.stop();
      controllerRef.current = null;
    };
  }, [retrySeed]);

  const matchedProduct = useMemo(
    () => (scannedCode ? findProductByBarcode(products, scannedCode) : null),
    [products, scannedCode]
  );

  const matchedCategoryName = useMemo(() => {
    if (!matchedProduct?.category_id) return null;
    return (
      categories.find((c) => c.id === matchedProduct.category_id)?.name ?? null
    );
  }, [categories, matchedProduct]);

  const productInCart = useMemo(() => {
    if (!matchedProduct) return null;
    return (
      cartItems.find(
        (item) =>
          item.productId === matchedProduct.id &&
          (item.saleType === "unit" || item.saleType === "pack")
      ) ?? null
    );
  }, [cartItems, matchedProduct]);

  const linkableProducts = useMemo(() => {
    if (!showLinkSearch) return [];
    const q = linkQuery.trim();
    const list = q
      ? products.filter((p) => matchesProductQuery(p, q))
      : products;
    return list.slice(0, 12);
  }, [products, showLinkSearch, linkQuery]);

  async function handleToggleTorch() {
    if (!controllerRef.current) return;
    const next = !torchOn;
    const applied = await controllerRef.current.setTorch(next);
    setTorchOn(applied ? next : false);
  }

  async function handlePhotoUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;

    setDecodingPhoto(true);
    setActionNotice(null);
    try {
      const code = await decodeBarcodeFromImageFile(file);
      if (code) {
        handleCodeDetectedRef.current(code);
      } else {
        setActionNotice(
          "No se distinguió el código en la foto. Acerca un poco más el paquete con buena luz."
        );
      }
    } finally {
      setDecodingPhoto(false);
    }
  }

  function handleManualSubmit(e: React.FormEvent) {
    e.preventDefault();
    const clean = cleanBarcode(manualCode);
    if (!clean) return;
    handleCodeDetectedRef.current(clean);
    setManualCode("");
    setShowManualInput(false);
  }

  async function handleLinkToExisting(target: Product) {
    if (!scannedCode) return;
    setLinkingId(target.id);
    setActionNotice(null);
    try {
      await assignProductBarcode(target.id, scannedCode);
      setShowLinkSearch(false);
      setLinkQuery("");
      setLinkSuccessMsg(`Código vinculado a “${target.name}”`);
    } catch (err) {
      setActionNotice(
        err instanceof Error ? err.message : "No se pudo vincular el código."
      );
    } finally {
      setLinkingId(null);
    }
  }

  function handleAddTierToOrder(product: Product, tier: PriceTier) {
    addTierProduct(product, tier);
    setActionNotice(`Sumado al pedido: ${tier.label} (${formatSoles(tier.price)})`);
  }

  async function handleQuickStockStep(product: Product, delta: number) {
    if (product.stock === null || updatingStock) return;
    setUpdatingStock(true);
    try {
      const next = Math.max(0, product.stock + delta);
      await updateProductStock(product.id, next);
    } finally {
      setUpdatingStock(false);
    }
  }

  const perKg =
    matchedProduct && matchedProduct.sale_type === "weight"
      ? getEffectivePricePerKg(matchedProduct)
      : null;
  const matchedStock = matchedProduct
    ? getStockStatus(matchedProduct.stock, matchedProduct.sale_type)
    : null;
  const matchedExp = matchedProduct
    ? getExpirationStatus(matchedProduct.expiration_date)
    : null;

  return (
    <div
      className="fixed inset-0 z-50 flex flex-col bg-zinc-950/90 backdrop-blur-xs sm:items-center sm:justify-center sm:p-4"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Escáner de código de barras"
        className="flex h-dvh w-full max-w-lg flex-col overflow-hidden bg-[#FAFAF7] shadow-2xl sm:h-auto sm:max-h-[92dvh] sm:rounded-3xl dark:border dark:border-[#243240] dark:bg-[#0B1116]"
        onClick={(e) => e.stopPropagation()}
      >
        {/* VISOR DE CÁMARA SUPERIOR */}
        <div
          className={`relative shrink-0 overflow-hidden bg-black transition-all ${
            mode === "pick" ? "h-[58dvh] sm:h-80" : "h-[38dvh] min-h-[225px] sm:h-64"
          }`}
        >
          <video
            ref={videoRef}
            autoPlay
            playsInline
            muted
            className="h-full w-full object-cover"
          />

          {/* Barra superior flotante sobre el video */}
          <div className="absolute top-0 right-0 left-0 z-10 flex items-center justify-between bg-gradient-to-b from-black/80 via-black/40 to-transparent px-3.5 pt-3 pb-4">
            <div className="inline-flex items-center gap-1.5 rounded-full bg-black/55 px-3 py-1.5 text-xs font-extrabold text-white backdrop-blur-xs">
              <ScanBarcode className="h-4 w-4 text-teal-400" />
              {mode === "pick" ? "Capturar código" : "Escáner de Mostrador"}
            </div>

            <div className="flex items-center gap-1.5">
              {hasTorch && (
                <button
                  type="button"
                  onClick={() => void handleToggleTorch()}
                  aria-label={torchOn ? "Apagar linterna" : "Encender linterna"}
                  title="Linterna"
                  className={`inline-flex items-center gap-1 rounded-xl px-2.5 py-2 text-xs font-extrabold backdrop-blur-xs transition ${
                    torchOn
                      ? "bg-amber-400 text-zinc-950"
                      : "bg-black/55 text-white hover:bg-black/75"
                  }`}
                >
                  {torchOn ? (
                    <FlashlightOff className="h-4 w-4" />
                  ) : (
                    <Flashlight className="h-4 w-4" />
                  )}
                  <span className="hidden xs:inline">Luz</span>
                </button>
              )}

              <button
                type="button"
                onClick={() => setSoundOn((prev) => !prev)}
                aria-label={soundOn ? "Silenciar pitido" : "Activar pitido"}
                title={soundOn ? "Sonido activado" : "Silenciado"}
                className="rounded-xl bg-black/55 p-2 text-white backdrop-blur-xs hover:bg-black/75"
              >
                {soundOn ? (
                  <Volume2 className="h-4 w-4 text-teal-300" />
                ) : (
                  <VolumeX className="h-4 w-4 text-zinc-400" />
                )}
              </button>

              <button
                type="button"
                onClick={() => photoInputRef.current?.click()}
                disabled={decodingPhoto}
                aria-label="Leer desde foto"
                title="Leer código con foto"
                className="rounded-xl bg-black/55 p-2 text-white backdrop-blur-xs hover:bg-black/75"
              >
                {decodingPhoto ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Camera className="h-4 w-4" />
                )}
              </button>

              <button
                type="button"
                onClick={onClose}
                aria-label="Cerrar escáner"
                className="rounded-xl bg-black/65 p-2 text-white backdrop-blur-xs hover:bg-black/85"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
          </div>

          <input
            ref={photoInputRef}
            type="file"
            accept="image/*"
            capture="environment"
            onChange={(e) => void handlePhotoUpload(e)}
            className="hidden"
          />

          {/* Recuadro guía de lectura en el centro */}
          {!cameraError && (
            <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center px-6 pt-6">
              <div
                className={`relative h-28 w-full max-w-[290px] rounded-2xl border-2 transition-all duration-200 ${
                  scanFlash
                    ? "scale-[1.03] border-emerald-400 bg-emerald-400/20 shadow-[0_0_28px_rgba(52,211,153,0.65)]"
                    : lockingCode
                      ? "border-amber-400 bg-amber-400/15 shadow-[0_0_20px_rgba(251,191,36,0.4)]"
                      : "border-white/80 bg-black/10"
                }`}
              >
                {/* Línea guía central */}
                <div
                  className={`absolute top-1/2 right-3 left-3 h-0.5 -translate-y-1/2 rounded-full ${
                    scanFlash
                      ? "bg-emerald-300"
                      : lockingCode
                        ? "bg-amber-300"
                        : "bg-teal-400/85"
                  }`}
                />
              </div>

              <span className="mt-2.5 rounded-full bg-black/60 px-3 py-1 text-[11px] font-bold text-white/95 backdrop-blur-xs">
                {!cameraReady
                  ? "Abriendo cámara..."
                  : lockingCode
                    ? "Confirmando código... mantén firme un instante"
                    : scannedCode
                      ? "Apunta a otro producto para consultar su precio"
                      : "Centra las barras del paquete en el recuadro"}
              </span>
            </div>
          )}

          {/* Error de permisos o cámara no disponible */}
          {cameraError && (
            <div className="absolute inset-0 flex flex-col items-center justify-center bg-zinc-950/95 p-5 text-center text-white">
              <AlertCircle className="mb-2 h-8 w-8 text-amber-400" />
              <p className="max-w-xs text-xs font-bold leading-relaxed text-zinc-200">
                {cameraError}
              </p>
              <div className="mt-3 flex flex-wrap justify-center gap-2">
                <button
                  type="button"
                  onClick={() => setRetrySeed((s) => s + 1)}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-teal-600 px-3.5 py-2 text-xs font-extrabold text-white"
                >
                  <RotateCw className="h-3.5 w-3.5" />
                  Reintentar cámara
                </button>
                <button
                  type="button"
                  onClick={() => photoInputRef.current?.click()}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-zinc-700 bg-zinc-800 px-3.5 py-2 text-xs font-extrabold text-white"
                >
                  <Camera className="h-3.5 w-3.5" />
                  Tomar foto al código
                </button>
              </div>
            </div>
          )}
        </div>

        {/* PANEL INFERIOR DE MOSTRADOR */}
        <div className="flex-1 overflow-y-auto p-4">
          {mode === "pick" ? (
            <div className="space-y-3 text-center">
              <p className="text-sm font-bold text-zinc-800 dark:text-slate-200">
                Apunta al código de barras del empaque para copiarlo al producto
              </p>
              <form onSubmit={handleManualSubmit} className="flex gap-2">
                <input
                  type="text"
                  inputMode="numeric"
                  value={manualCode}
                  onChange={(e) => setManualCode(e.target.value)}
                  placeholder="O escribe los números aquí..."
                  className="flex-1 rounded-xl border border-zinc-300 bg-white px-3.5 py-2.5 text-sm font-bold text-zinc-900 focus:border-teal-600 focus:outline-none dark:border-[#2B3B4B] dark:bg-[#131C24] dark:text-slate-100"
                />
                <button
                  type="submit"
                  className="rounded-xl bg-teal-700 px-4 py-2.5 text-xs font-extrabold text-white dark:bg-teal-600"
                >
                  Usar
                </button>
              </form>
            </div>
          ) : !scannedCode ? (
            /* ESTADO INICIAL: Listo para consultar en mostrador */
            <div className="rounded-2xl border border-[#E2DDD0] bg-white p-5 text-center dark:border-[#243240] dark:bg-[#131C24]">
              <div className="mx-auto mb-2.5 flex h-11 w-11 items-center justify-center rounded-2xl bg-teal-50 text-teal-700 dark:bg-teal-950/70 dark:text-teal-300">
                <ScanBarcode className="h-6 w-6" />
              </div>
              <h3 className="text-base font-extrabold text-zinc-900 dark:text-slate-100">
                Consulta el precio al instante
              </h3>
              <p className="mt-1 text-xs leading-relaxed text-zinc-600 dark:text-slate-400">
                Al escanear verás el <strong>precio en grande</strong> para
                decírselo al cliente. <strong>No se suma solo</strong>: tú tocas{" "}
                <em>“Sumar al pedido”</em> únicamente si decide llevarlo.
              </p>

              {!showManualInput ? (
                <button
                  type="button"
                  onClick={() => setShowManualInput(true)}
                  className="mt-3.5 text-xs font-extrabold text-teal-800 underline underline-offset-2 dark:text-teal-300"
                >
                  ¿Empaque arrugado? Escribir números manualmente
                </button>
              ) : (
                <form
                  onSubmit={handleManualSubmit}
                  className="mt-3.5 flex gap-2"
                >
                  <input
                    type="text"
                    inputMode="numeric"
                    autoFocus
                    value={manualCode}
                    onChange={(e) => setManualCode(e.target.value)}
                    placeholder="Ej. 7750182001588"
                    className="flex-1 rounded-xl border border-zinc-300 bg-[#FAFAF7] px-3.5 py-2.5 text-sm font-bold text-zinc-900 focus:border-teal-600 focus:outline-none dark:border-[#2B3B4B] dark:bg-[#1A2631] dark:text-slate-100"
                  />
                  <button
                    type="submit"
                    className="rounded-xl bg-teal-700 px-4 py-2.5 text-xs font-extrabold text-white dark:bg-teal-600"
                  >
                    Buscar
                  </button>
                </form>
              )}
            </div>
          ) : matchedProduct ? (
            /* ESTADO 1: PRODUCTO ENCONTRADO — FICHA GRANDE DE PRECIO DE MOSTRADOR */
            <div className="space-y-3">
              {linkSuccessMsg && (
                <div className="flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-2 text-xs font-extrabold text-emerald-900 dark:border-emerald-800/60 dark:bg-emerald-950/60 dark:text-emerald-300">
                  <Check className="h-4 w-4 shrink-0" />
                  {linkSuccessMsg}
                </div>
              )}

              <div className="rounded-2xl border-2 border-teal-600 bg-white p-4 shadow-sm dark:border-teal-500 dark:bg-[#131C24]">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-1.5">
                    {matchedCategoryName && (
                      <span className="inline-flex items-center gap-1 rounded-md bg-zinc-100 px-2 py-0.5 text-[11px] font-bold text-zinc-700 dark:bg-[#1A2631] dark:text-slate-300">
                        <CategoryIcon
                          name={matchedCategoryName}
                          className="h-3 w-3 text-teal-700 dark:text-teal-400"
                        />
                        {matchedCategoryName}
                      </span>
                    )}
                    <span className="tabular-nums rounded-md bg-zinc-100 px-2 py-0.5 text-[11px] font-semibold text-zinc-500 dark:bg-[#1A2631] dark:text-slate-400">
                      {scannedCode}
                    </span>
                  </div>

                  {onEditProduct && (
                    <button
                      type="button"
                      onClick={() => {
                        onClose();
                        onEditProduct(matchedProduct);
                      }}
                      className="inline-flex items-center gap-1 rounded-lg border border-zinc-200 bg-[#FAFAF7] px-2.5 py-1 text-xs font-extrabold text-zinc-700 hover:bg-zinc-100 dark:border-[#2B3B4B] dark:bg-[#1A2631] dark:text-slate-300"
                    >
                      <Pencil className="h-3 w-3" />
                      Editar
                    </button>
                  )}
                </div>

                {/* Nombre + Precio gigante para cantarlo al cliente */}
                <div className="mt-2.5 flex items-start justify-between gap-3">
                  <div className="min-w-0 flex-1">
                    <h3 className="text-xl leading-snug font-black text-zinc-950 dark:text-white">
                      {matchedProduct.name}
                    </h3>
                    {matchedProduct.brand_or_note && (
                      <p className="mt-0.5 text-sm font-semibold text-zinc-600 dark:text-slate-400">
                        {matchedProduct.brand_or_note}
                      </p>
                    )}
                    {matchedProduct.bottle_deposit &&
                      matchedProduct.bottle_deposit > 0 && (
                        <p className="mt-1 inline-flex items-center gap-1 rounded-lg bg-sky-100 px-2 py-0.5 text-xs font-extrabold text-sky-900 dark:bg-sky-950/70 dark:text-sky-300">
                          <Recycle className="h-3.5 w-3.5" />
                          Retornable · Sin envase +
                          {formatSoles(matchedProduct.bottle_deposit)}
                        </p>
                      )}
                  </div>

                  <div className="shrink-0 rounded-2xl bg-teal-50 px-3.5 py-2 text-right dark:bg-teal-950/70">
                    <div className="tabular-nums text-3xl leading-none font-black tracking-tight text-teal-800 dark:text-teal-300">
                      {formatSoles(matchedProduct.display_price)}
                    </div>
                    <div className="mt-1 text-xs font-extrabold text-teal-900/80 dark:text-teal-200/80">
                      {UNIT_LABELS[matchedProduct.display_unit].short}
                    </div>
                  </div>
                </div>

                {/* Stock y Fecha de vencimiento */}
                {(matchedStock || matchedExp) && (
                  <div className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-xl bg-[#FAFAF7] px-3 py-2 dark:bg-[#1A2631]">
                    <div className="flex flex-wrap items-center gap-1.5">
                      {matchedStock && (
                        <span
                          className={`tabular-nums rounded-md px-2 py-0.5 text-xs font-extrabold ${
                            matchedStock.status === "out"
                              ? "bg-red-100 text-red-800 dark:bg-red-950/70 dark:text-red-300"
                              : matchedStock.status === "low"
                                ? "bg-amber-100 text-amber-900 dark:bg-amber-950/70 dark:text-amber-300"
                                : "bg-emerald-100 text-emerald-900 dark:bg-emerald-950/70 dark:text-emerald-300"
                          }`}
                        >
                          {matchedStock.label}
                        </span>
                      )}
                      {matchedExp && (
                        <span
                          className={`rounded-md px-2 py-0.5 text-xs font-extrabold ${
                            matchedExp.status === "expired"
                              ? "bg-red-100 text-red-800 dark:bg-red-950/70 dark:text-red-300"
                              : matchedExp.status === "soon"
                                ? "bg-amber-100 text-amber-900 dark:bg-amber-950/70 dark:text-amber-300"
                                : "bg-zinc-200/80 text-zinc-700 dark:bg-slate-800 dark:text-slate-300"
                          }`}
                        >
                          {matchedExp.label}
                        </span>
                      )}
                    </div>

                    {matchedStock && matchedProduct.sale_type !== "weight" && (
                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          disabled={updatingStock || (matchedProduct.stock ?? 0) <= 0}
                          onClick={() => void handleQuickStockStep(matchedProduct, -1)}
                          aria-label="Restar stock"
                          className="rounded-lg border border-zinc-300 bg-white px-2 py-0.5 text-xs font-black text-zinc-700 disabled:opacity-40 dark:border-[#2B3B4B] dark:bg-[#131C24] dark:text-slate-200"
                        >
                          −1
                        </button>
                        <button
                          type="button"
                          disabled={updatingStock}
                          onClick={() => void handleQuickStockStep(matchedProduct, 1)}
                          aria-label="Sumar stock"
                          className="rounded-lg border border-zinc-300 bg-white px-2 py-0.5 text-xs font-black text-zinc-700 disabled:opacity-40 dark:border-[#2B3B4B] dark:bg-[#131C24] dark:text-slate-200"
                        >
                          +1
                        </button>
                      </div>
                    )}
                  </div>
                )}

                {/* Referencia rápida si es producto a granel */}
                {matchedProduct.sale_type === "weight" && perKg !== null && (
                  <div className="tabular-nums mt-3 rounded-xl bg-amber-50 px-3 py-2 text-xs font-bold text-amber-950 dark:bg-amber-950/50 dark:text-amber-200">
                    1 kg: <strong>{formatSoles(perKg)}</strong> · ½ kg:{" "}
                    <strong>
                      {formatSoles(calculateWeightPrice(perKg, 500))}
                    </strong>{" "}
                    · ¼ kg:{" "}
                    <strong>
                      {formatSoles(calculateWeightPrice(perKg, 250))}
                    </strong>
                  </div>
                )}

                {/* Ofertas por cantidad (si tiene) */}
                {(matchedProduct.price_tiers?.length ?? 0) > 0 && (
                  <div className="mt-3">
                    <span className="mb-1.5 block text-[11px] font-extrabold tracking-wide text-zinc-500 uppercase dark:text-slate-400">
                      Ofertas por cantidad (toca si lleva oferta):
                    </span>
                    <div className="flex flex-wrap gap-1.5">
                      {matchedProduct.price_tiers.map((tier) => (
                        <button
                          key={tier.id}
                          type="button"
                          onClick={() =>
                            handleAddTierToOrder(matchedProduct, tier)
                          }
                          className="inline-flex items-center gap-1.5 rounded-xl border border-teal-300 bg-teal-50 px-3 py-2 text-xs font-extrabold text-teal-950 active:scale-95 dark:border-teal-700 dark:bg-teal-950/60 dark:text-teal-200"
                        >
                          <Tag className="h-3.5 w-3.5 text-teal-700 dark:text-teal-400" />
                          {tier.label}:{" "}
                          <strong className="tabular-nums">
                            {formatSoles(tier.price)}
                          </strong>
                          <Plus className="h-3.5 w-3.5" />
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                {actionNotice && (
                  <p className="mt-2.5 rounded-xl bg-emerald-50 px-3 py-1.5 text-xs font-extrabold text-emerald-900 dark:bg-emerald-950/60 dark:text-emerald-300">
                    {actionNotice}
                  </p>
                )}

                {/* DECISIÓN DEL CLIENTE: ¿Lo lleva? */}
                <div className="mt-4 border-t border-zinc-100 pt-3.5 dark:border-[#202D3A]">
                  {matchedProduct.sale_type === "weight" ? (
                    <button
                      type="button"
                      onClick={() => {
                        onClose();
                        onOpenWeightCalculator?.(matchedProduct);
                      }}
                      className="flex w-full items-center justify-center gap-2 rounded-xl bg-amber-500 py-3.5 text-sm font-black text-white shadow-xs hover:bg-amber-600 active:scale-[0.99]"
                    >
                      <Scale className="h-4 w-4" />
                      Sí lo lleva → Calcular peso
                    </button>
                  ) : productInCart ? (
                    <div className="flex items-center justify-between gap-3 rounded-xl border-2 border-teal-700 bg-teal-50 px-3.5 py-2.5 dark:border-teal-500 dark:bg-teal-950/60">
                      <div>
                        <span className="block text-[11px] font-extrabold tracking-wide text-teal-900 uppercase dark:text-teal-300">
                          En el pedido del cliente
                        </span>
                        <span className="tabular-nums text-sm font-black text-teal-950 dark:text-white">
                          {productInCart.quantity} unid. ·{" "}
                          {formatSoles(productInCart.subtotal)}
                        </span>
                      </div>

                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => decrementItem(productInCart.lineId)}
                          aria-label="Restar uno"
                          className="flex h-10 w-10 items-center justify-center rounded-xl bg-white text-teal-900 shadow-2xs active:scale-90 dark:bg-[#131C24] dark:text-teal-300"
                        >
                          <Minus className="h-5 w-5 stroke-[2.5]" />
                        </button>
                        <span className="tabular-nums min-w-[28px] text-center text-base font-black text-teal-950 dark:text-white">
                          {productInCart.quantity}
                        </span>
                        <button
                          type="button"
                          onClick={() => incrementItem(productInCart.lineId)}
                          aria-label="Sumar uno más"
                          className="flex h-10 w-10 items-center justify-center rounded-xl bg-teal-700 text-white shadow-2xs active:scale-90 dark:bg-teal-500 dark:text-slate-950"
                        >
                          <Plus className="h-5 w-5 stroke-[2.5]" />
                        </button>
                      </div>
                    </div>
                  ) : (
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => addUnitProduct(matchedProduct, 1)}
                        className="flex flex-1 items-center justify-center gap-2 rounded-xl bg-teal-700 py-3.5 text-sm font-black text-white shadow-xs transition hover:bg-teal-800 active:scale-[0.99] dark:bg-teal-600 dark:hover:bg-teal-500"
                      >
                        <Plus className="h-5 w-5 stroke-[2.5]" />
                        Sí lo lleva · Sumar 1
                      </button>
                      <button
                        type="button"
                        onClick={() => addUnitProduct(matchedProduct, 2)}
                        title="Sumar 2 unidades"
                        className="tabular-nums rounded-xl border border-teal-700 bg-teal-50 px-3.5 py-3.5 text-sm font-black text-teal-900 hover:bg-teal-100 active:scale-95 dark:border-teal-500 dark:bg-teal-950/60 dark:text-teal-200"
                      >
                        +2
                      </button>
                      <button
                        type="button"
                        onClick={() => addUnitProduct(matchedProduct, 3)}
                        title="Sumar 3 unidades"
                        className="tabular-nums rounded-xl border border-teal-700 bg-teal-50 px-3.5 py-3.5 text-sm font-black text-teal-900 hover:bg-teal-100 active:scale-95 dark:border-teal-500 dark:bg-teal-950/60 dark:text-teal-200"
                      >
                        +3
                      </button>
                    </div>
                  )}
                </div>
              </div>

              <p className="text-center text-[11px] font-semibold text-zinc-500 dark:text-slate-400">
                ¿El cliente pregunta por otro producto? Solo apúntalo arriba con
                la cámara.
              </p>
            </div>
          ) : (
            /* ESTADO 2: CÓDIGO NUEVO NO REGISTRADO — VINCULAR A EXISTENTE O CREAR NUEVO */
            <div className="space-y-3 rounded-2xl border-2 border-amber-400 bg-white p-4 dark:border-amber-600/80 dark:bg-[#131C24]">
              <div>
                <span className="inline-flex items-center gap-1 rounded-md bg-amber-100 px-2.5 py-1 text-xs font-extrabold text-amber-950 dark:bg-amber-950/80 dark:text-amber-300">
                  Código aún no registrado: {scannedCode}
                </span>
                <h3 className="mt-2 text-base font-extrabold text-zinc-900 dark:text-slate-100">
                  ¿Ya tienes este producto en tu lista?
                </h3>
                <p className="mt-0.5 text-xs text-zinc-600 dark:text-slate-400">
                  Vincúlalo una sola vez a un producto que ya creaste o
                  regístralo como nuevo.
                </p>
              </div>

              {actionNotice && (
                <p className="rounded-xl bg-red-50 px-3 py-2 text-xs font-bold text-red-700 dark:bg-red-950/60 dark:text-red-300">
                  {actionNotice}
                </p>
              )}

              {!showLinkSearch ? (
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                  <button
                    type="button"
                    onClick={() => setShowLinkSearch(true)}
                    className="flex items-center justify-center gap-2 rounded-xl bg-teal-700 px-4 py-3.5 text-xs font-black text-white hover:bg-teal-800 dark:bg-teal-600 dark:hover:bg-teal-500"
                  >
                    <Link2 className="h-4 w-4" />
                    Vincular a producto existente
                  </button>

                  {onCreateNewWithBarcode && (
                    <button
                      type="button"
                      onClick={() => {
                        onClose();
                        onCreateNewWithBarcode(scannedCode);
                      }}
                      className="flex items-center justify-center gap-2 rounded-xl border border-zinc-300 bg-[#FAFAF7] px-4 py-3.5 text-xs font-black text-zinc-800 hover:bg-zinc-100 dark:border-[#2B3B4B] dark:bg-[#1A2631] dark:text-slate-200"
                    >
                      <Plus className="h-4 w-4" />
                      Crear producto nuevo
                    </button>
                  )}
                </div>
              ) : (
                <div className="space-y-2.5">
                  <div className="relative">
                    <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-zinc-400" />
                    <input
                      type="search"
                      autoFocus
                      value={linkQuery}
                      onChange={(e) => setLinkQuery(e.target.value)}
                      placeholder="Busca tu producto (ej. Gloria, Pepsi, Atún...)"
                      className="w-full rounded-xl border border-zinc-300 bg-[#FAFAF7] py-2.5 pr-3 pl-9 text-sm font-semibold text-zinc-900 focus:border-teal-600 focus:bg-white focus:outline-none dark:border-[#2B3B4B] dark:bg-[#1A2631] dark:text-slate-100"
                    />
                  </div>

                  <div className="max-h-48 divide-y divide-zinc-100 overflow-y-auto rounded-xl border border-zinc-200 dark:divide-[#202D3A] dark:border-[#2B3B4B]">
                    {linkableProducts.length === 0 ? (
                      <div className="p-3 text-center text-xs text-zinc-500 dark:text-slate-400">
                        No se encontró “{linkQuery}”. Puedes crearlo como nuevo
                        abajo.
                      </div>
                    ) : (
                      linkableProducts.map((prod) => (
                        <button
                          key={prod.id}
                          type="button"
                          disabled={linkingId !== null}
                          onClick={() => void handleLinkToExisting(prod)}
                          className="flex w-full items-center justify-between gap-2 px-3 py-2.5 text-left transition hover:bg-teal-50 dark:hover:bg-[#1A2631]"
                        >
                          <div className="min-w-0 flex-1">
                            <p className="truncate text-sm font-extrabold text-zinc-900 dark:text-slate-100">
                              {prod.name}
                            </p>
                            {prod.brand_or_note && (
                              <p className="truncate text-xs text-zinc-500 dark:text-slate-400">
                                {prod.brand_or_note}
                              </p>
                            )}
                          </div>
                          <div className="flex shrink-0 items-center gap-2">
                            <span className="tabular-nums text-sm font-black text-teal-800 dark:text-teal-300">
                              {formatSoles(prod.display_price)}
                            </span>
                            <span className="rounded-lg bg-teal-700 px-2.5 py-1 text-[11px] font-extrabold text-white dark:bg-teal-600">
                              {linkingId === prod.id ? "..." : "Vincular"}
                            </span>
                          </div>
                        </button>
                      ))
                    )}
                  </div>

                  {onCreateNewWithBarcode && (
                    <button
                      type="button"
                      onClick={() => {
                        onClose();
                        onCreateNewWithBarcode(scannedCode);
                      }}
                      className="flex w-full items-center justify-center gap-1.5 rounded-xl border border-zinc-300 py-2.5 text-xs font-extrabold text-zinc-700 hover:bg-zinc-50 dark:border-[#2B3B4B] dark:text-slate-300 dark:hover:bg-[#1A2631]"
                    >
                      <Plus className="h-3.5 w-3.5" />O crear como producto nuevo
                    </button>
                  )}
                </div>
              )}
            </div>
          )}
        </div>

        {/* BARRA INFERIOR DE PEDIDO ACTIVO (Solo en modo mostrador) */}
        {mode === "counter" && (
          <div className="flex items-center justify-between gap-3 border-t border-[#E2DDD0] bg-white px-4 py-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] dark:border-[#243240] dark:bg-[#131C24]">
            <div>
              <span className="block text-[11px] font-bold tracking-wide text-zinc-500 uppercase dark:text-slate-400">
                Pedido armado ({itemCount})
              </span>
              <span className="tabular-nums text-lg font-black text-zinc-950 dark:text-emerald-300">
                {formatSoles(cartTotal)}
              </span>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={onClose}
                className="rounded-xl border border-zinc-300 bg-[#FAFAF7] px-3.5 py-2.5 text-xs font-extrabold text-zinc-800 dark:border-[#2B3B4B] dark:bg-[#1A2631] dark:text-slate-200"
              >
                Cerrar
              </button>

              {itemCount > 0 && onGoToCart && (
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onGoToCart();
                  }}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-zinc-900 px-4 py-2.5 text-xs font-black text-white shadow-xs dark:bg-teal-600"
                >
                  Ver cuenta
                  <ArrowRight className="h-4 w-4" />
                </button>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
