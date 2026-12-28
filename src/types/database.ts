export type SaleType = "unit" | "weight" | "pack";

export type DisplayUnit =
  | "unit"
  | "kg"
  | "half_kg"
  | "quarter_kg"
  | "100g"
  | "pack";

export type PaymentMethod = "cash" | "yape_plin" | "credit";

export interface PriceTier {
  id: string;
  /** Ej: "7 unid.", "½ ciento (50)", "3 x", "Six-pack" */
  label: string;
  /** Precio total de esa oferta o presentación en soles (ej: 1.00, 5.00) */
  price: number;
}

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
  price_tiers: PriceTier[];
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
  price_tiers?: PriceTier[];
  barcode?: string | null;
}

export interface CartItem {
  /** Identificador único dentro de la cuenta */
  lineId: string;
  productId: string;
  name: string;
  brandOrNote: string | null;
  saleType: SaleType | "tier" | "custom";
  /** Cantidad de unidades o paquetes */
  quantity: number;
  /** Precio unitario original o precio por kilo */
  unitPrice: number;
  /** Gramos totales si saleType === 'weight' */
  grams?: number;
  /** Etiqueta legible */
  detailLabel: string;
  /** Subtotal calculado normal (antes de rebaja puntual, si la hubo) */
  originalSubtotal?: number;
  /** Subtotal final en soles (puede ser negativo si es un descuento/redondeo) */
  subtotal: number;
}

export interface SaleRecord {
  id: string;
  store_id: string;
  customer_name: string | null;
  payment_method: PaymentMethod;
  items: CartItem[];
  total: number;
  amount_paid: number | null;
  change_given: number | null;
  notes: string | null;
  created_at: string;
  created_by: string | null;
}

export interface SaleCreateInput {
  customer_name?: string | null;
  payment_method: PaymentMethod;
  items: CartItem[];
  total: number;
  amount_paid?: number | null;
  change_given?: number | null;
  notes?: string | null;
}
