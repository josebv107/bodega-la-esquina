export type SaleType = "unit" | "weight" | "pack";

export type DisplayUnit =
  | "unit"
  | "kg"
  | "half_kg"
  | "quarter_kg"
  | "100g"
  | "pack";

export interface Store {
  id: string;
  name: string;
  currency: string;
  invite_code: string;
  created_at: string;
}

export interface StoreMember {
  store_id: string;
  user_id: string;
  role: "owner" | "staff";
  created_at: string;
}

export interface Category {
  id: string;
  store_id: string;
  name: string;
  icon: string;
  sort_order: number;
  created_at: string;
}

export interface Product {
  id: string;
  store_id: string;
  category_id: string | null;
  name: string;
  brand_or_note: string | null;
  sale_type: SaleType;
  display_unit: DisplayUnit;
  display_price: number;
  price_per_kg: number | null;
  barcode: string | null;
  image_url: string | null;
  is_active: boolean;
  created_at: string;
  updated_at: string;
  updated_by: string | null;
}

export interface ProductInput {
  name: string;
  brand_or_note?: string | null;
  category_id?: string | null;
  sale_type: SaleType;
  display_unit: DisplayUnit;
  display_price: number;
  barcode?: string | null;
}

export interface CartItem {
  /** Identificador único dentro de la cuenta (permite distintos pesos del mismo producto) */
  lineId: string;
  productId: string;
  name: string;
  brandOrNote: string | null;
  saleType: SaleType;
  /** Cantidad para productos por unidad/paquete (ej: 2 unidades) */
  quantity: number;
  /** Precio unitario (para unidad/paquete) o precio por kilo (para peso) */
  unitPrice: number;
  /** Gramos totales si saleType === 'weight' (ej: 250 para 1/4 kg) */
  grams?: number;
  /** Etiqueta legible (ej: "1/4 kg (250 g)", "S/ 2.00 · 500 g", "2 unid.") */
  detailLabel: string;
  /** Subtotal en soles redondeado a 2 decimales */
  subtotal: number;
}
