import { createBrowserClient } from "@supabase/ssr";
import type { SupabaseClient } from "@supabase/supabase-js";

let browserClient: SupabaseClient | null = null;

export function getSupabasePublicEnv() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key =
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ||
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

  return { url, key };
}

export function isSupabaseConfigured(): boolean {
  const { url, key } = getSupabasePublicEnv();
  return Boolean(url && key);
}

export function createClient(): SupabaseClient {
  if (typeof window !== "undefined" && browserClient) {
    return browserClient;
  }

  const { url, key } = getSupabasePublicEnv();
  if (!url || !key) {
    throw new Error(
      "Faltan las variables NEXT_PUBLIC_SUPABASE_URL y NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY."
    );
  }

  const client = createBrowserClient(url, key);
  if (typeof window !== "undefined") {
    browserClient = client;
  }
  return client;
}

/**
 * Traduce errores técnicos de red/navegador (ej. "TypeError: Failed to fetch")
 * a mensajes claros en español para el usuario final.
 */
export function humanizeSupabaseError(err: unknown): string {
  const raw =
    err instanceof Error
      ? err.message
      : typeof err === "object" && err !== null && "message" in err
        ? String((err as { message: unknown }).message)
        : String(err ?? "");

  const lower = raw.toLowerCase();
  if (
    lower.includes("failed to fetch") ||
    lower.includes("load failed") ||
    lower.includes("networkerror") ||
    lower.includes("network request failed") ||
    lower.includes("typeerror")
  ) {
    return "La señal de internet falló un instante. Verifica tu conexión y vuelve a tocar Guardar.";
  }
  if (lower.includes("jwt expired") || lower.includes("refresh_token")) {
    return "Tu sesión necesita refrescarse. Recarga la página e inténtalo de nuevo.";
  }
  return raw || "Ocurrió un problema inesperado. Intenta nuevamente.";
}

/**
 * Reintenta automáticamente operaciones frente a micro-cortes de red móvil.
 */
export async function withNetworkRetry<T>(
  fn: () => Promise<T>,
  retries = 2
): Promise<T> {
  let lastError: unknown;
  for (let attempt = 0; attempt <= retries; attempt++) {
    try {
      return await fn();
    } catch (err) {
      lastError = err;
      const msg =
        err instanceof Error ? err.message.toLowerCase() : String(err).toLowerCase();
      const isTransient =
        msg.includes("failed to fetch") ||
        msg.includes("load failed") ||
        msg.includes("network") ||
        msg.includes("typeerror");

      if (!isTransient || attempt === retries) {
        throw new Error(humanizeSupabaseError(err));
      }
      await new Promise((resolve) => setTimeout(resolve, 450 * (attempt + 1)));
    }
  }
  throw new Error(humanizeSupabaseError(lastError));
}
