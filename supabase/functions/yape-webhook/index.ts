import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "jsr:@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type, x-webhook-token",
  "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
};

interface ParsedYapePayload {
  amount: number | null;
  senderName: string;
  securityCode: string | null;
  rawText: string;
}

function parseAmountNumber(raw: string): number | null {
  const cleaned = raw.trim().replace(/\s+/g, "").replace(",", ".");
  const val = Number(cleaned);
  if (!Number.isFinite(val) || val <= 0) return null;
  return Math.round((val + Number.EPSILON) * 100) / 100;
}

function cleanSenderName(raw: string): string {
  const cleaned = raw
    .replace(/^[¡!*\s:,-]+/, "")
    .replace(/\s+(?:te\s+envi[oó]|yape[oó]|envi[oó]).*$/i, "")
    .replace(/^(?:yape|plin|confirmaci[oó]n\s+de\s+pago)\s*[:!-]*\s*/i, "")
    .replace(/\s+/g, " ")
    .trim();
  return cleaned.length >= 2 ? cleaned.slice(0, 80) : "Pago Yape";
}

function parseYapeNotification(
  rawText: string,
  explicitAmount?: unknown,
  explicitSender?: unknown
): ParsedYapePayload {
  const normalized = rawText.replace(/\s+/g, " ").trim();

  // 1. Monto en soles
  let amount: number | null = null;
  if (
    explicitAmount !== undefined &&
    explicitAmount !== null &&
    String(explicitAmount).trim() !== ""
  ) {
    amount = parseAmountNumber(String(explicitAmount).replace(/s\/\.?/gi, ""));
  }

  if (amount === null) {
    const amountMatches = [
      normalized.match(/s\/\.?\s*(\d{1,5}(?:[.,]\d{1,2})?)/i),
      normalized.match(/por\s+(\d{1,5}(?:[.,]\d{1,2})?)\s*soles/i),
      normalized.match(/recibiste\s+(\d{1,5}(?:[.,]\d{1,2})?)/i),
    ];
    for (const m of amountMatches) {
      if (m && m[1]) {
        const parsed = parseAmountNumber(m[1]);
        if (parsed !== null) {
          amount = parsed;
          break;
        }
      }
    }
  }

  // 2. Nombre de quien envió
  let senderName = "";
  if (typeof explicitSender === "string" && explicitSender.trim()) {
    senderName = cleanSenderName(explicitSender);
  }

  if (!senderName) {
    const senderPatterns = [
      /(?:¡?\s*yape!?\s*)?([A-Za-zÁÉÍÓÚáéíóúÑñÜü.\s]{2,60}?)\s+te\s+envi[oó]\s+(?:un\s+pago\s+por\s+)?s\//i,
      /(?:¡?\s*confirmaci[oó]n\s+de\s+pago!?\s*)?([A-Za-zÁÉÍÓÚáéíóúÑñÜü.\s]{2,60}?)\s+te\s+envi[oó]/i,
      /recibiste\s+un\s+(?:yape|plin|pago)\s+de\s+([A-Za-zÁÉÍÓÚáéíóúÑñÜü.\s]{2,60}?)\s+por\s+s\//i,
      /recibiste\s+un\s+pago\s+de\s+([A-Za-zÁÉÍÓÚáéíóúÑñÜü.\s]{2,60}?)(?:\s+por|\s+de|\s*\.)/i,
      /([A-Za-zÁÉÍÓÚáéíóúÑñÜü.\s]{2,60}?)\s+te\s+yape[oó]/i,
    ];
    for (const rx of senderPatterns) {
      const m = normalized.match(rx);
      if (m && m[1]) {
        const cleaned = cleanSenderName(m[1]);
        if (cleaned !== "Pago Yape") {
          senderName = cleaned;
          break;
        }
      }
    }
  }

  if (!senderName) senderName = "Pago Yape";

  // 3. Código de seguridad de 3 dígitos (si la notificación lo incluye)
  let securityCode: string | null = null;
  const codeMatch = normalized.match(
    /(?:c[oó]d(?:\.|igo)?\s*(?:de\s*)?seguridad(?:\s*es)?\s*[:#-]?\s*)(\d{3})\b/i
  );
  if (codeMatch && codeMatch[1]) {
    securityCode = codeMatch[1];
  }

  return {
    amount,
    senderName,
    securityCode,
    rawText: normalized.slice(0, 500),
  };
}

function jsonResponse(body: Record<string, unknown>, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      ...corsHeaders,
      "Content-Type": "application/json; charset=utf-8",
    },
  });
}

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }

  if (req.method !== "GET" && req.method !== "POST") {
    return jsonResponse({ ok: false, error: "Method not allowed" }, 405);
  }

  try {
    const url = new URL(req.url);

    // Health check simple cuando GET no trae token ni texto
    if (
      req.method === "GET" &&
      !url.searchParams.get("token") &&
      !url.searchParams.get("text")
    ) {
      return jsonResponse({ ok: true, service: "yape-webhook" }, 200);
    }

    let bodyObj: Record<string, unknown> = {};
    let rawBody = "";

    if (req.method === "POST") {
      const contentType = req.headers.get("content-type") || "";
      rawBody = await req.text();
      if (contentType.includes("application/json")) {
        try {
          bodyObj = JSON.parse(rawBody || "{}");
        } catch {
          bodyObj = { text: rawBody };
        }
      } else if (contentType.includes("application/x-www-form-urlencoded")) {
        const params = new URLSearchParams(rawBody);
        params.forEach((v, k) => {
          bodyObj[k] = v;
        });
      } else if (rawBody.trim()) {
        try {
          const parsed = JSON.parse(rawBody);
          if (parsed && typeof parsed === "object") {
            bodyObj = parsed as Record<string, unknown>;
          } else {
            bodyObj = { text: rawBody };
          }
        } catch {
          bodyObj = { text: rawBody };
        }
      }
    }

    const authHeader = req.headers.get("authorization") || "";
    const bearerToken = authHeader.toLowerCase().startsWith("bearer ")
      ? authHeader.slice(7).trim()
      : "";

    const token = String(
      url.searchParams.get("token") ||
        req.headers.get("x-webhook-token") ||
        bodyObj.token ||
        bearerToken ||
        ""
    ).trim();

    if (!token || token.length < 12) {
      return jsonResponse({ ok: false, error: "Missing or invalid token" }, 401);
    }

    const supabaseUrl = Deno.env.get("SUPABASE_URL");
    const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
    if (!supabaseUrl || !serviceRoleKey) {
      return jsonResponse({ ok: false, error: "Server not configured" }, 500);
    }

    const supabase = createClient(supabaseUrl, serviceRoleKey);

    const { data: store, error: storeErr } = await supabase
      .from("stores")
      .select("id")
      .eq("yape_webhook_token", token)
      .maybeSingle();

    if (storeErr || !store) {
      return jsonResponse({ ok: false, error: "Store token not found" }, 404);
    }

    const queryTitle = url.searchParams.get("title") ?? "";
    const queryText =
      url.searchParams.get("text") ??
      url.searchParams.get("msg") ??
      url.searchParams.get("mensaje") ??
      "";
    const queryAmount = url.searchParams.get("amount") ?? undefined;
    const querySender = url.searchParams.get("sender") ?? undefined;

    const combinedText = [
      queryTitle,
      queryText,
      bodyObj.title,
      bodyObj.bigText,
      bodyObj.text,
      bodyObj.message,
      bodyObj.mensaje,
      bodyObj.body,
      bodyObj.content,
    ]
      .filter((v): v is string => typeof v === "string" && v.trim().length > 0)
      .join(" - ");

    const parsed = parseYapeNotification(
      combinedText || rawBody,
      queryAmount ?? bodyObj.amount,
      querySender ?? bodyObj.sender ?? bodyObj.sender_name
    );

    if (parsed.amount === null) {
      return jsonResponse(
        {
          ok: true,
          ignored: true,
          reason: "no_payment_amount",
        },
        200
      );
    }

    const sourceParam = url.searchParams.get("source") ?? bodyObj.source;
    const sourceVal =
      sourceParam === "test" || sourceParam === "manual"
        ? sourceParam
        : "webhook";

    const { data: inserted, error: insertErr } = await supabase
      .from("yape_notifications")
      .insert({
        store_id: store.id,
        sender_name: parsed.senderName,
        amount: parsed.amount,
        security_code: parsed.securityCode,
        raw_text:
          parsed.rawText || `Pago recibido S/ ${parsed.amount.toFixed(2)}`,
        source: sourceVal,
      })
      .select("id, amount, sender_name, security_code, received_at")
      .single();

    if (insertErr) {
      return jsonResponse(
        { ok: false, error: insertErr.message || "Insert failed" },
        500
      );
    }

    return jsonResponse(
      {
        ok: true,
        id: inserted.id,
        amount: Number(inserted.amount),
        sender_name: inserted.sender_name,
        security_code: inserted.security_code,
        received_at: inserted.received_at,
      },
      200
    );
  } catch (err) {
    return jsonResponse(
      {
        ok: false,
        error: err instanceof Error ? err.message : "Unexpected error",
      },
      500
    );
  }
});
