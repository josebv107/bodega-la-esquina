import type { MultiFormatReader } from "@zxing/library";
import type { Product } from "@/types/database";

/**
 * Limpia espacios o caracteres invisibles de un código escaneado o escrito.
 */
export function cleanBarcode(raw: string): string {
  if (typeof raw !== "string") return "";
  return raw.replace(/[\s\u200B-\u200D\uFEFF]+/g, "").trim();
}

/**
 * Verifica el dígito verificador oficial GS1 Módulo-10 para códigos comerciales
 * EAN-8 (8), UPC-A (12), EAN-13 (13, ej. 775... en Perú) y GTIN-14 (14).
 * Evita lecturas fantasma cuando la cámara enfoca sombras o bolsas arrugadas.
 */
export function hasValidGs1Checksum(rawCode: string): boolean {
  const code = cleanBarcode(rawCode);
  if (!/^\d+$/.test(code)) return false;
  if (
    code.length !== 8 &&
    code.length !== 12 &&
    code.length !== 13 &&
    code.length !== 14
  ) {
    return false;
  }

  const digits = code.split("").map(Number);
  const checkDigit = digits[digits.length - 1];
  let sum = 0;

  // Desde la derecha (excluyendo el dígito verificador): posiciones impares * 3, pares * 1
  let positionFromRight = 1;
  for (let i = digits.length - 2; i >= 0; i--) {
    const weight = positionFromRight % 2 === 1 ? 3 : 1;
    sum += digits[i] * weight;
    positionFromRight++;
  }

  const expected = (10 - (sum % 10)) % 10;
  return checkDigit === expected;
}

/**
 * Compara dos códigos de barras tolerando la equivalencia UPC-A (12 dígitos)
 * vs EAN-13 con cero adelante (13 dígitos).
 */
export function areBarcodesEquivalent(a: string, b: string): boolean {
  const ca = cleanBarcode(a);
  const cb = cleanBarcode(b);
  if (!ca || !cb) return false;
  if (ca.toLowerCase() === cb.toLowerCase()) return true;

  if (/^\d{8,14}$/.test(ca) && /^\d{8,14}$/.test(cb)) {
    const strippedA = ca.replace(/^0+/, "");
    const strippedB = cb.replace(/^0+/, "");
    if (strippedA.length >= 8 && strippedA === strippedB) {
      return true;
    }
  }
  return false;
}

/**
 * Busca un producto activo de la bodega por su código de barras.
 */
export function findProductByBarcode(
  products: Product[],
  rawCode: string,
  excludeId?: string
): Product | null {
  const target = cleanBarcode(rawCode);
  if (!target) return null;

  for (const p of products) {
    if (excludeId && p.id === excludeId) continue;
    if (!p.barcode) continue;
    if (areBarcodesEquivalent(p.barcode, target)) {
      return p;
    }
  }
  return null;
}

let sharedAudioCtx: AudioContext | null = null;

/**
 * Emite un pitido corto y claro + vibración táctil en el celular al detectar un código.
 */
export function playScanFeedback(soundEnabled = true): void {
  if (typeof window === "undefined") return;

  try {
    if ("vibrate" in navigator) {
      navigator.vibrate(55);
    }
  } catch {
    // Algunos navegadores restringen vibrate
  }

  if (!soundEnabled) return;

  try {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext })
        .webkitAudioContext;
    if (!AudioCtx) return;

    if (!sharedAudioCtx || sharedAudioCtx.state === "closed") {
      sharedAudioCtx = new AudioCtx();
    }
    if (sharedAudioCtx.state === "suspended") {
      void sharedAudioCtx.resume();
    }

    const now = sharedAudioCtx.currentTime;
    const osc = sharedAudioCtx.createOscillator();
    const gain = sharedAudioCtx.createGain();

    osc.type = "sine";
    osc.frequency.setValueAtTime(980, now);
    osc.frequency.setValueAtTime(1320, now + 0.045);

    gain.gain.setValueAtTime(0.001, now);
    gain.gain.exponentialRampToValueAtTime(0.14, now + 0.01);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.095);

    osc.connect(gain);
    gain.connect(sharedAudioCtx.destination);

    osc.start(now);
    osc.stop(now + 0.1);
  } catch {
    // Fallback silencioso si el navegador bloquea audio
  }
}

interface NativeBarcodeResult {
  rawValue?: string;
  format?: string;
}

interface NativeBarcodeDetector {
  detect(source: ImageBitmapSource): Promise<NativeBarcodeResult[]>;
}

interface NativeBarcodeDetectorConstructor {
  new (options?: { formats?: string[] }): NativeBarcodeDetector;
  getSupportedFormats?: () => Promise<string[]>;
}

type ZxingModule = typeof import("@zxing/library");
let zxingModulePromise: Promise<ZxingModule> | null = null;

function loadZxing(): Promise<ZxingModule> {
  if (!zxingModulePromise) {
    zxingModulePromise = import("@zxing/library");
  }
  return zxingModulePromise;
}

async function createZxingEngine(): Promise<{
  zx: ZxingModule;
  reader: MultiFormatReader;
}> {
  const zx = await loadZxing();
  const hints = new Map();
  hints.set(zx.DecodeHintType.POSSIBLE_FORMATS, [
    zx.BarcodeFormat.EAN_13,
    zx.BarcodeFormat.EAN_8,
    zx.BarcodeFormat.UPC_A,
    zx.BarcodeFormat.UPC_E,
    zx.BarcodeFormat.CODE_128,
    zx.BarcodeFormat.QR_CODE,
  ]);
  hints.set(zx.DecodeHintType.TRY_HARDER, true);

  const reader = new zx.MultiFormatReader();
  reader.setHints(hints);
  return { zx, reader };
}

async function createNativeDetector(): Promise<NativeBarcodeDetector | null> {
  if (typeof window === "undefined") return null;
  const DetectorCtor = (
    window as unknown as {
      BarcodeDetector?: NativeBarcodeDetectorConstructor;
    }
  ).BarcodeDetector;

  if (!DetectorCtor) return null;

  const desiredFormats = [
    "ean_13",
    "ean_8",
    "upc_a",
    "upc_e",
    "code_128",
    "qr_code",
  ];

  try {
    if (typeof DetectorCtor.getSupportedFormats === "function") {
      const supported = await DetectorCtor.getSupportedFormats();
      const filtered = desiredFormats.filter((f) => supported.includes(f));
      if (filtered.length === 0) return null;
      return new DetectorCtor({ formats: filtered });
    }
    return new DetectorCtor({ formats: desiredFormats });
  } catch {
    return null;
  }
}

export interface CameraScannerController {
  stop: () => void;
  hasTorch: () => boolean;
  setTorch: (on: boolean) => Promise<boolean>;
  resetCooldown: () => void;
}

export interface StartCameraScannerOptions {
  video: HTMLVideoElement;
  onDetected: (code: string) => void;
  onError: (message: string) => void;
  onReady?: (info: { hasTorch: boolean }) => void;
  onCandidateProgress?: (candidate: string | null) => void;
  sameCodeCooldownMs?: number;
}

/**
 * Inicia la cámara trasera del celular y decodifica códigos de barras en tiempo real
 * combinando BarcodeDetector nativo (Android/Chrome) con respaldo ZXing (iPhone/Safari/PC)
 * y consenso multi-cuadro para evitar lecturas falsas al enfocar.
 */
export function startCameraScanner({
  video,
  onDetected,
  onError,
  onReady,
  onCandidateProgress,
  sameCodeCooldownMs = 2400,
}: StartCameraScannerOptions): CameraScannerController {
  let stopped = false;
  let stream: MediaStream | null = null;
  let videoTrack: MediaStreamTrack | null = null;
  let torchSupported = false;
  let timerId: number | null = null;

  let lastEmittedCode = "";
  let lastEmittedAt = 0;

  let pendingCandidate = "";
  let pendingHits = 0;
  let pendingLastAt = 0;

  function clearCandidate() {
    if (pendingCandidate) {
      pendingCandidate = "";
      pendingHits = 0;
      pendingLastAt = 0;
      onCandidateProgress?.(null);
    }
  }

  function acceptCandidate(raw: string) {
    const code = cleanBarcode(raw);
    if (code.length < 6) return;

    const isNumericOnly = /^\d+$/.test(code);
    const isStandardGs1Len =
      isNumericOnly &&
      (code.length === 8 ||
        code.length === 12 ||
        code.length === 13 ||
        code.length === 14);

    if (isNumericOnly && !isStandardGs1Len && code.length !== 6) {
      return;
    }

    if (isStandardGs1Len && !hasValidGs1Checksum(code)) {
      return;
    }

    const now = Date.now();
    if (
      areBarcodesEquivalent(code, lastEmittedCode) &&
      now - lastEmittedAt < sameCodeCooldownMs
    ) {
      return;
    }

    const requiredHits = isStandardGs1Len ? 2 : 3;
    const maxWindowMs = isStandardGs1Len ? 900 : 1100;

    if (
      areBarcodesEquivalent(code, pendingCandidate) &&
      now - pendingLastAt <= maxWindowMs
    ) {
      pendingHits += 1;
      pendingLastAt = now;
    } else {
      pendingCandidate = code;
      pendingHits = 1;
      pendingLastAt = now;
    }

    if (pendingHits < requiredHits) {
      onCandidateProgress?.(code);
      return;
    }

    clearCandidate();
    lastEmittedCode = code;
    lastEmittedAt = now;
    onDetected(code);
  }

  async function init() {
    if (
      typeof navigator === "undefined" ||
      !navigator.mediaDevices ||
      typeof navigator.mediaDevices.getUserMedia !== "function"
    ) {
      onError(
        "Tu navegador no permite abrir la cámara aquí. Asegúrate de abrir el enlace seguro (https) en Chrome o Safari."
      );
      return;
    }

    try {
      stream = await navigator.mediaDevices.getUserMedia({
        audio: false,
        video: {
          facingMode: { ideal: "environment" },
          width: { ideal: 1280 },
          height: { ideal: 720 },
        },
      });
    } catch {
      try {
        stream = await navigator.mediaDevices.getUserMedia({
          audio: false,
          video: true,
        });
      } catch (err) {
        const name = err instanceof DOMException ? err.name : "";
        if (name === "NotAllowedError" || name === "PermissionDeniedError") {
          onError(
            "Permiso de cámara bloqueado. Toca el candado arriba en la barra del navegador, activa 'Cámara' y vuelve a intentar."
          );
        } else if (name === "NotFoundError") {
          onError("No se encontró ninguna cámara disponible en este equipo.");
        } else {
          onError(
            "No se pudo abrir la cámara. Verifica que no esté abierta en otra aplicación."
          );
        }
        return;
      }
    }

    if (stopped) {
      stream.getTracks().forEach((t) => t.stop());
      return;
    }

    videoTrack = stream.getVideoTracks()[0] ?? null;

    if (videoTrack && typeof videoTrack.getCapabilities === "function") {
      try {
        const caps = videoTrack.getCapabilities() as MediaTrackCapabilities & {
          torch?: boolean;
          focusMode?: string[];
        };
        torchSupported = Boolean(caps.torch);

        if (
          Array.isArray(caps.focusMode) &&
          caps.focusMode.includes("continuous")
        ) {
          await videoTrack.applyConstraints({
            advanced: [{ focusMode: "continuous" } as MediaTrackConstraintSet],
          });
        }
      } catch {
        // Ignorar si el dispositivo no soporta restricciones avanzadas
      }
    }

    video.srcObject = stream;
    video.setAttribute("playsinline", "true");
    video.muted = true;

    try {
      await video.play();
    } catch {
      // Algunos navegadores inician con autoPlay
    }

    if (stopped) return;
    onReady?.({ hasTorch: torchSupported });

    const nativeDetector = await createNativeDetector();
    let zxingEngine: { zx: ZxingModule; reader: MultiFormatReader } | null =
      null;
    if (!nativeDetector) {
      zxingEngine = await createZxingEngine();
    } else {
      void createZxingEngine().then((eng) => {
        if (!stopped) zxingEngine = eng;
      });
    }
    const canvas = document.createElement("canvas");
    const ctx = canvas.getContext("2d", { willReadFrequently: true });
    let tickCount = 0;
    let busy = false;

    const scanFrame = async () => {
      if (stopped) return;
      if (
        !busy &&
        video.readyState >= HTMLMediaElement.HAVE_CURRENT_DATA &&
        video.videoWidth > 0 &&
        video.videoHeight > 0
      ) {
        busy = true;
        tickCount += 1;
        let foundInNative = false;

        try {
          if (nativeDetector) {
            const results = await nativeDetector.detect(video);
            if (!stopped && results.length > 0 && results[0].rawValue) {
              foundInNative = true;
              acceptCandidate(results[0].rawValue);
            }
          }

          // Respaldo ZXing: siempre activo si no hay BarcodeDetector nativo (ej. iPhone),
          // o cada 4 cuadros como refuerzo adicional.
          if (
            !stopped &&
            !foundInNative &&
            ctx &&
            zxingEngine &&
            (!nativeDetector || tickCount % 4 === 0)
          ) {
            const vw = video.videoWidth;
            const vh = video.videoHeight;

            // Recortamos la franja central del visor para acelerar y enfocar las barras 1D
            const cropW = Math.floor(vw * 0.86);
            const cropH = Math.floor(vh * 0.52);
            const sx = Math.floor((vw - cropW) / 2);
            const sy = Math.floor((vh - cropH) / 2);

            const targetW = Math.min(720, cropW);
            const scale = targetW / cropW;
            const targetH = Math.max(120, Math.floor(cropH * scale));

            canvas.width = targetW;
            canvas.height = targetH;
            ctx.drawImage(video, sx, sy, cropW, cropH, 0, 0, targetW, targetH);

            try {
              const source =
                new zxingEngine.zx.HTMLCanvasElementLuminanceSource(canvas);
              const bitmap = new zxingEngine.zx.BinaryBitmap(
                new zxingEngine.zx.HybridBinarizer(source)
              );
              const result = zxingEngine.reader.decodeWithState(bitmap);
              if (result && result.getText()) {
                acceptCandidate(result.getText());
              } else if (Date.now() - pendingLastAt > 950) {
                clearCandidate();
              }
            } catch {
              if (Date.now() - pendingLastAt > 950) {
                clearCandidate();
              }
            }
          }
        } catch {
          // Ignorar errores transitorios de cuadro
        } finally {
          busy = false;
        }
      }

      if (!stopped) {
        timerId = window.setTimeout(scanFrame, nativeDetector ? 140 : 160);
      }
    };

    // Espera breve de 450ms para que el enfoque automático estabilice antes de leer
    timerId = window.setTimeout(scanFrame, 450);
  }

  void init();

  return {
    stop() {
      stopped = true;
      if (timerId !== null) {
        window.clearTimeout(timerId);
        timerId = null;
      }
      if (stream) {
        stream.getTracks().forEach((t) => t.stop());
        stream = null;
      }
      videoTrack = null;
      try {
        video.srcObject = null;
      } catch {
        // Ignorar
      }
    },
    hasTorch() {
      return torchSupported;
    },
    async setTorch(on: boolean): Promise<boolean> {
      if (!videoTrack || !torchSupported) return false;
      try {
        await videoTrack.applyConstraints({
          advanced: [{ torch: on } as MediaTrackConstraintSet],
        });
        return on;
      } catch {
        return false;
      }
    },
    resetCooldown() {
      lastEmittedCode = "";
      lastEmittedAt = 0;
    },
  };
}

/**
 * Decodifica un código de barras desde una foto tomada con la cámara (respaldo universal).
 */
export async function decodeBarcodeFromImageFile(
  file: File
): Promise<string | null> {
  const bitmapUrl = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error("No se pudo leer la imagen."));
      el.src = bitmapUrl;
    });

    const nativeDetector = await createNativeDetector();
    if (nativeDetector) {
      try {
        const res = await nativeDetector.detect(img);
        if (res.length > 0 && res[0].rawValue) {
          return cleanBarcode(res[0].rawValue);
        }
      } catch {
        // Continuar a ZXing
      }
    }

    const canvas = document.createElement("canvas");
    const maxDim = 1280;
    const scale = Math.min(1, maxDim / Math.max(img.width, img.height));
    canvas.width = Math.max(1, Math.floor(img.width * scale));
    canvas.height = Math.max(1, Math.floor(img.height * scale));
    const ctx = canvas.getContext("2d");
    if (!ctx) return null;
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height);

    const { zx, reader } = await createZxingEngine();
    const source = new zx.HTMLCanvasElementLuminanceSource(canvas);
    const bitmap = new zx.BinaryBitmap(new zx.HybridBinarizer(source));
    const result = reader.decodeWithState(bitmap);
    return result?.getText() ? cleanBarcode(result.getText()) : null;
  } catch {
    return null;
  } finally {
    URL.revokeObjectURL(bitmapUrl);
  }
}
