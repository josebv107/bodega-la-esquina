"use client";

import React, { useState } from "react";
import { Eye, EyeOff, Loader2, Store as StoreIcon } from "lucide-react";
import { createClient } from "@/lib/supabase/client";

export function AuthScreen() {
  const [mode, setMode] = useState<"login" | "signup">("login");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setInfo(null);

    const cleanEmail = email.trim().toLowerCase();
    if (!cleanEmail || password.length < 6) {
      setError("Ingresa tu correo y una contraseña de al menos 6 caracteres.");
      return;
    }

    setSubmitting(true);
    try {
      const supabase = createClient();

      if (mode === "login") {
        const { error: signInErr } = await supabase.auth.signInWithPassword({
          email: cleanEmail,
          password,
        });
        if (signInErr) {
          if (signInErr.message.toLowerCase().includes("invalid login")) {
            throw new Error("Correo o contraseña incorrectos.");
          }
          if (signInErr.message.toLowerCase().includes("email not confirmed")) {
            throw new Error(
              "Revisa tu correo para confirmar la cuenta antes de entrar."
            );
          }
          throw new Error(signInErr.message);
        }
      } else {
        const { data, error: signUpErr } = await supabase.auth.signUp({
          email: cleanEmail,
          password,
          options: {
            emailRedirectTo: `${window.location.origin}/auth/callback`,
          },
        });
        if (signUpErr) {
          if (signUpErr.message.toLowerCase().includes("already registered")) {
            throw new Error(
              "Este correo ya tiene cuenta. Cambia a la pestaña 'Entrar'."
            );
          }
          throw new Error(signUpErr.message);
        }
        if (!data.session) {
          setInfo(
            "¡Cuenta creada! Revisa tu bandeja de entrada para confirmarla y luego inicia sesión."
          );
          setMode("login");
        }
      }
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Ocurrió un error al acceder."
      );
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="flex min-h-dvh flex-col items-center justify-center bg-[#FAFAF7] px-4 py-8">
      <div className="w-full max-w-md">
        <div className="mb-6 flex flex-col items-center text-center">
          <div className="mb-3 flex h-16 w-16 items-center justify-center rounded-2xl bg-teal-700 text-white shadow-md shadow-teal-900/15">
            <StoreIcon className="h-8 w-8" />
          </div>
          <h1 className="text-2xl font-extrabold tracking-tight text-zinc-900">
            Bodega La Esquina
          </h1>
          <p className="mt-1 text-sm text-zinc-600">
            Precios al instante, fracciones y cuenta rápida en tu celular
          </p>
        </div>

        <div className="rounded-2xl border border-[#E8E5DC] bg-white p-6 shadow-sm">
          <div className="mb-5 grid grid-cols-2 rounded-xl bg-zinc-100 p-1">
            <button
              type="button"
              onClick={() => {
                setMode("login");
                setError(null);
              }}
              className={`rounded-lg py-2.5 text-sm font-bold transition ${
                mode === "login"
                  ? "bg-white text-teal-800 shadow-xs"
                  : "text-zinc-600 hover:text-zinc-900"
              }`}
            >
              Entrar
            </button>
            <button
              type="button"
              onClick={() => {
                setMode("signup");
                setError(null);
              }}
              className={`rounded-lg py-2.5 text-sm font-bold transition ${
                mode === "signup"
                  ? "bg-white text-teal-800 shadow-xs"
                  : "text-zinc-600 hover:text-zinc-900"
              }`}
            >
              Crear cuenta
            </button>
          </div>

          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label
                htmlFor="auth-email"
                className="mb-1.5 block text-sm font-semibold text-zinc-800"
              >
                Correo electrónico
              </label>
              <input
                id="auth-email"
                type="email"
                required
                autoComplete="email"
                placeholder="ejemplo@correo.com"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="w-full rounded-xl border border-zinc-300 bg-white px-4 py-3 text-base text-zinc-900 placeholder:text-zinc-400 focus:border-teal-600 focus:ring-2 focus:ring-teal-600/20 focus:outline-none"
              />
            </div>

            <div>
              <label
                htmlFor="auth-password"
                className="mb-1.5 block text-sm font-semibold text-zinc-800"
              >
                Contraseña
              </label>
              <div className="relative">
                <input
                  id="auth-password"
                  type={showPassword ? "text" : "password"}
                  required
                  minLength={6}
                  autoComplete={
                    mode === "login" ? "current-password" : "new-password"
                  }
                  placeholder="Mínimo 6 caracteres"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="w-full rounded-xl border border-zinc-300 bg-white py-3 pr-12 pl-4 text-base text-zinc-900 placeholder:text-zinc-400 focus:border-teal-600 focus:ring-2 focus:ring-teal-600/20 focus:outline-none"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((prev) => !prev)}
                  aria-label="Mostrar u ocultar contraseña"
                  className="absolute top-1/2 right-3 -translate-y-1/2 rounded-lg p-1.5 text-zinc-500 hover:bg-zinc-100 hover:text-zinc-800"
                >
                  {showPassword ? (
                    <EyeOff className="h-5 w-5" />
                  ) : (
                    <Eye className="h-5 w-5" />
                  )}
                </button>
              </div>
            </div>

            {error && (
              <div className="rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-sm font-medium text-red-700">
                {error}
              </div>
            )}

            {info && (
              <div className="rounded-xl border border-teal-200 bg-teal-50 px-3.5 py-2.5 text-sm font-medium text-teal-800">
                {info}
              </div>
            )}

            <button
              type="submit"
              disabled={submitting}
              className="flex w-full items-center justify-center gap-2 rounded-xl bg-teal-700 py-3.5 text-base font-bold text-white shadow-xs transition hover:bg-teal-800 active:scale-[0.99] disabled:opacity-60"
            >
              {submitting && <Loader2 className="h-5 w-5 animate-spin" />}
              {mode === "login" ? "Ingresar a la bodega" : "Crear mi cuenta"}
            </button>
          </form>

          <p className="mt-4 text-center text-xs text-zinc-500">
            Tu sesión queda abierta en el celular para que no tengas que iniciar
            sesión cada vez.
          </p>
        </div>
      </div>
    </div>
  );
}
