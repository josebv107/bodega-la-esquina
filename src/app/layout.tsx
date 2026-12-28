import type { Metadata, Viewport } from "next";
import "./globals.css";
import { PwaRegister } from "@/components/PwaRegister";
import { StoreProvider } from "@/modules/store/StoreContext";
import { CartProvider } from "@/modules/pos/CartContext";

export const metadata: Metadata = {
  title: "Bodega La Esquina — Precios y Cuenta Rápida",
  description:
    "Sistema rápido de precios, calculadora a granel y cuenta del cliente para Bodega La Esquina.",
  applicationName: "Bodega La Esquina",
  appleWebApp: {
    capable: true,
    statusBarStyle: "default",
    title: "La Esquina",
  },
  formatDetection: {
    telephone: false,
  },
  icons: {
    icon: [
      { url: "/favicon.ico", sizes: "32x32" },
      { url: "/icon.svg", type: "image/svg+xml" },
      { url: "/icon-192.png", sizes: "192x192", type: "image/png" },
      { url: "/icon-512.png", sizes: "512x512", type: "image/png" },
    ],
    shortcut: "/favicon.ico",
    apple: [
      { url: "/apple-touch-icon.png", sizes: "180x180", type: "image/png" },
    ],
  },
};

export const viewport: Viewport = {
  themeColor: "#0F766E",
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="es-PE">
      <body className="min-h-dvh antialiased selection:bg-teal-100 selection:text-teal-900">
        <PwaRegister />
        <StoreProvider>
          <CartProvider>{children}</CartProvider>
        </StoreProvider>
      </body>
    </html>
  );
}
