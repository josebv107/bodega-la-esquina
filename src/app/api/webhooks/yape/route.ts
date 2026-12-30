import { NextRequest, NextResponse } from "next/server";

export const dynamic = "force-dynamic";

function buildUpstreamUrl(request: NextRequest): string | null {
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  if (!supabaseUrl) return null;

  const base = supabaseUrl.replace(/\/+$/, "");
  const token = request.nextUrl.searchParams.get("token");
  const qs = token ? `?token=${encodeURIComponent(token)}` : "";
  return `${base}/functions/v1/yape-webhook${qs}`;
}

export async function GET(request: NextRequest) {
  const upstream = buildUpstreamUrl(request);
  if (!upstream) {
    return NextResponse.json(
      { ok: false, error: "Supabase URL not configured" },
      { status: 500 }
    );
  }

  try {
    const res = await fetch(upstream, { method: "GET", cache: "no-store" });
    const text = await res.text();
    return new NextResponse(text, {
      status: res.status,
      headers: { "Content-Type": "application/json; charset=utf-8" },
    });
  } catch {
    return NextResponse.json(
      { ok: false, error: "No se pudo conectar con el servicio de alertas" },
      { status: 502 }
    );
  }
}

export async function POST(request: NextRequest) {
  const upstream = buildUpstreamUrl(request);
  if (!upstream) {
    return NextResponse.json(
      { ok: false, error: "Supabase URL not configured" },
      { status: 500 }
    );
  }

  try {
    const bodyText = await request.text();
    const contentType =
      request.headers.get("content-type") || "application/json; charset=utf-8";
    const headers: Record<string, string> = {
      "Content-Type": contentType,
    };

    const customToken = request.headers.get("x-webhook-token");
    if (customToken) headers["x-webhook-token"] = customToken;
    const auth = request.headers.get("authorization");
    if (auth) headers["authorization"] = auth;

    const res = await fetch(upstream, {
      method: "POST",
      headers,
      body: bodyText,
      cache: "no-store",
    });

    const text = await res.text();
    return new NextResponse(text, {
      status: res.status,
      headers: { "Content-Type": "application/json; charset=utf-8" },
    });
  } catch {
    return NextResponse.json(
      { ok: false, error: "No se pudo reenviar la notificación" },
      { status: 502 }
    );
  }
}
