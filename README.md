# Bodega La Esquina — PWA de Precios, Fracciones y Cuenta Rápida

Sistema web instalable en celular (**PWA**) construido con **Next.js (App Router) + TypeScript + Tailwind CSS + Supabase + Vercel**, diseñado para la atención rápida en mostrador de una bodega peruana.

## Funciones del Hito 1
- **Buscador ultrarrápido:** busca por nombre, marca, saco o código de barras sin importar tildes ni mayúsculas.
- **Precios por unidad y a granel:** guarda cada producto con la referencia que recuerdas (`unidad`, `1 kg`, `½ kg`, `¼ kg`, `100 g`, `paquete`) y calcula automáticamente todas las fracciones.
- **Calculadora de balanza:** modo *"Dame S/ ___"* (te dice cuántos gramos pesar) y modo *"Pesa ___ g"* (te dice cuánto cobrar).
- **Cuenta rápida del cliente + vuelto:** suma pedidos y calcula el vuelto exacto con botones rápidos de billetes peruanos (`S/ 5` a `S/ 100`).
- **Sincronización en tiempo real:** los cambios hechos en un celular aparecen al instante en el otro (mediante Supabase Realtime + código de invitación familiar).
- **PWA instalable + caché offline:** funciona incluso si el Wi-Fi falla momentáneamente.

## Arquitectura preparada para escalar
- `supabase/migrations/0001_initial_schema.sql`: tablas con Row Level Security (RLS), `store_id` multi-usuario y campo `barcode` ya listo para escaneo QR/barras.
- `src/modules/`: separación modular (`auth`, `store`, `catalog`, `pos`, `settings`) lista para sumar módulos de **Escáner QR**, **Fiados / Deudores** y **Ventas diarias**.
