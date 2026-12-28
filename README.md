# Bodega La Esquina — PWA de Precios, Fracciones, Cuenta e Historial

Sistema web instalable en celular (**PWA**) construido con **Next.js (App Router) + TypeScript + Tailwind CSS + Supabase + Vercel**, diseñado para la atención rápida en mostrador de **Bodega La Esquina**.

## Funciones actuales
- **Buscador ultrarrápido y paginado:** busca por nombre, marca, saco o código de barras tolerando tildes y espacios omitidos (`500mL` / `500 mL`), con filtros por tipo (`A granel` / `Unidad`) y orden.
- **Categorización automática:** clasifica productos automáticamente mientras escribes, más **Carga rápida por lista** para pegar varios productos de una sola vez.
- **Precios por unidad, a granel y ofertas por cantidad:** soporta `Unidad`, `1 kg`, `½ kg`, `¼ kg`, calculadora de balanza (*"Dame S/ ___"* y *"Pesa ___ g"*) y ofertas dentro del mismo producto (ej. *Limón: 7 unid. → S/ 1.00, ½ ciento → S/ 5.00*).
- **Cuenta del cliente + rebajas puntuales + vuelto:** permite ajustar un precio solo en la venta actual (sin alterar el catálogo), redondear cuentas en 1 toque y calcular el vuelto exacto.
- **Historial de cuentas y comprobante:** guarda cada venta con fecha y hora exacta, nombre opcional del cliente, medio de pago (`Efectivo`, `Yape / Plin`, `Fiado`), monto entregado, vuelto dado, buscador por cliente o producto comprado y envío de la cuenta por WhatsApp.
