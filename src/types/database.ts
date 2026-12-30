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
  label: string;
  price: number;
}

export interface Store {
  id: string;
  name: string;
  currency: string;
  invite_code: string;
  yape_webhook_token?: string;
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
  stock: number | null;
  expiration_date: string | null;
  bottle_deposit: number | null;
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
  stock?: number | null;
  expiration_date?: string | null;
  bottle_deposit?: number | null;
}

export interface CartItem {
  lineId: string;
  productId: string;
  name: string;
  brandOrNote: string | null;
  saleType: SaleType | "tier" | "custom";
  quantity: number;
  unitPrice: number;
  grams?: number;
  bottleDepositUnit?: number;
  missingBottles?: number;
  detailLabel: string;
  originalSubtotal?: number;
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
  /** Si payment_method === 'credit', se puede pasar debtor_id existente o crear/buscar por customer_name */
  debtor_id?: string | null;
  payment_method: PaymentMethod;
  items: CartItem[];
  total: number;
  amount_paid?: number | null;
  change_given?: number | null;
  notes?: string | null;
}

export interface Debtor {
  id: string;
  store_id: string;
  name: string;
  phone: string | null;
  notes: string | null;
  is_settled: boolean;
  started_at: string;
  settled_at: string | null;
  updated_at: string;
}

export interface DebtorEntry {
  id: string;
  store_id: string;
  debtor_id: string;
  sale_id: string | null;
  entry_type: "item" | "payment";
  description: string;
  amount: number;
  acquired_at: string;
  created_by: string | null;
}

export interface YapeNotification {
  id: string;
  store_id: string;
  sender_name: string;
  amount: number;
  security_code: string | null;
  raw_text: string;
  source: "webhook" | "test" | "manual";
  received_at: string;
}

export interface BottleDeposit {
  id: string;
  store_id: string;
  sale_id: string | null;
  product_id: string | null;
  customer_name: string;
  product_name: string;
  quantity: number;
  returned_quantity: number;
  deposit_per_bottle: number;
  status: "pending" | "returned";
  notes: string | null;
  created_at: string;
  returned_at: string | null;
}
