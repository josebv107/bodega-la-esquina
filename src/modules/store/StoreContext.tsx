"use client";

import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from "react";
import type { User } from "@supabase/supabase-js";
import {
  createClient,
  humanizeSupabaseError,
  isSupabaseConfigured,
  withNetworkRetry,
} from "@/lib/supabase/client";
import {
  calculatePricePerKg,
  cleanProductName,
  normalizeSearch,
  roundMoney,
  saleTypeFromDisplayUnit,
} from "@/lib/pricing";
import { detectCategoryForProduct } from "@/lib/categoryDetector";
import { playYapeChime } from "@/lib/yapeSound";
import type {
  BottleDeposit,
  CartItem,
  Category,
  Debtor,
  DebtorEntry,
  PaymentMethod,
  PriceTier,
  Product,
  ProductInput,
  SaleCreateInput,
  SaleRecord,
  Store,
  StoreMember,
  YapeNotification,
} from "@/types/database";

const CACHE_KEY = "bodega_la_esquina_cache_v6";

interface CachedSnapshot {
  userId: string;
  store: Store;
  role: StoreMember["role"];
  categories: Category[];
  products: Product[];
  sales: SaleRecord[];
  debtors: Debtor[];
  debtorEntries: DebtorEntry[];
  yapeNotifications?: YapeNotification[];
  bottleDeposits?: BottleDeposit[];
  savedAt: string;
}

interface StoreContextValue {
  configured: boolean;
  loading: boolean;
  isOnline: boolean;
  syncing: boolean;
  user: User | null;
  store: Store | null;
  role: StoreMember["role"] | null;
  categories: Category[];
  products: Product[];
  sales: SaleRecord[];
  debtors: Debtor[];
  debtorEntries: DebtorEntry[];
  yapeNotifications: YapeNotification[];
  bottleDeposits: BottleDeposit[];
  createBottleDeposit: (input: {
    customer_name?: string;
    product_name: string;
    quantity: number;
    deposit_per_bottle: number;
    notes?: string;
  }) => Promise<BottleDeposit>;
  returnBottleDeposit: (
    id: string,
    qtyToReturn: number
  ) => Promise<BottleDeposit>;
  deleteBottleDeposit: (id: string) => Promise<void>;
  latestYapeAlert: YapeNotification | null;
  dismissYapeAlert: () => void;
  sendTestYapeNotification: () => Promise<void>;
  registerManualYapeNotification: (
    senderName: string,
    amount: number,
    securityCode?: string
  ) => Promise<void>;
  deleteYapeNotification: (id: string) => Promise<void>;
  regenerateYapeWebhookToken: () => Promise<string>;
  error: string | null;
  refreshData: () => Promise<void>;
  createStore: (name: string, withSamples: boolean) => Promise<void>;
  joinStoreByCode: (inviteCode: string) => Promise<void>;
  updateStoreName: (name: string) => Promise<void>;
  createProduct: (input: ProductInput) => Promise<Product>;
  createBulkProducts: (inputs: ProductInput[]) => Promise<number>;
  updateProduct: (id: string, input: ProductInput) => Promise<Product>;
  updateProductStock: (
    id: string,
    nextStock: number | null
  ) => Promise<Product>;
  assignProductBarcode: (id: string, barcode: string) => Promise<Product>;
  deleteProduct: (id: string) => Promise<void>;
  recordSale: (
    input: SaleCreateInput
  ) => Promise<{ sale: SaleRecord; debtorId: string | null }>;
  updateSaleDetails: (
    id: string,
    updates: {
      customer_name?: string | null;
      payment_method?: PaymentMethod;
      notes?: string | null;
    }
  ) => Promise<SaleRecord>;
  deleteSale: (id: string) => Promise<void>;
  createDebtor: (
    name: string,
    phone?: string,
    notes?: string
  ) => Promise<Debtor>;
  updateDebtorInfo: (
    id: string,
    updates: { name: string; phone?: string | null; notes?: string | null }
  ) => Promise<Debtor>;
  addDebtorItem: (
    debtorId: string,
    description: string,
    amount: number
  ) => Promise<DebtorEntry>;
  addDebtorPayment: (
    debtorId: string,
    amount: number,
    note?: string
  ) => Promise<DebtorEntry>;
  settleDebtorAccount: (
    debtorId: string,
    remainingBalance: number
  ) => Promise<void>;
  reopenDebtorAccount: (debtorId: string) => Promise<void>;
  deleteDebtorEntry: (entryId: string) => Promise<void>;
  deleteDebtor: (debtorId: string) => Promise<void>;
  autoClassifyExistingProducts: () => Promise<number>;
  normalizeAllProductNames: () => Promise<number>;
  createCategory: (name: string, icon?: string) => Promise<Category>;
  updateCategory: (
    id: string,
    updates: { name: string; icon?: string }
  ) => Promise<Category>;
  deleteCategory: (id: string) => Promise<void>;
  signOut: () => Promise<void>;
}

const StoreContext = createContext<StoreContextValue | null>(null);

function normalizePriceTiers(raw: unknown): PriceTier[] {
  if (!Array.isArray(raw)) return [];
  const tiers: PriceTier[] = [];
  for (const item of raw) {
    if (!item || typeof item !== "object") continue;
    const obj = item as Record<string, unknown>;
    const label = String(obj.label ?? "").trim();
    const price = roundMoney(Number(obj.price ?? NaN));
    if (!label || !Number.isFinite(price) || price < 0) continue;
    tiers.push({
      id: String(obj.id || `${label}-${price}`),
      label,
      price,
    });
  }
  return tiers;
}

function normalizeProductRow(row: Record<string, unknown>): Product {
  return {
    id: String(row.id),
    store_id: String(row.store_id),
    category_id: row.category_id ? String(row.category_id) : null,
    name: String(row.name ?? ""),
    brand_or_note: row.brand_or_note ? String(row.brand_or_note) : null,
    sale_type: row.sale_type as Product["sale_type"],
    display_unit: row.display_unit as Product["display_unit"],
    display_price: Number(row.display_price ?? 0),
    price_per_kg:
      row.price_per_kg !== null && row.price_per_kg !== undefined
        ? Number(row.price_per_kg)
        : null,
    price_tiers: normalizePriceTiers(row.price_tiers),
    barcode: row.barcode ? String(row.barcode) : null,
    stock:
      row.stock !== null && row.stock !== undefined ? Number(row.stock) : null,
    expiration_date: row.expiration_date
      ? String(row.expiration_date).slice(0, 10)
      : null,
    bottle_deposit:
      row.bottle_deposit !== null && row.bottle_deposit !== undefined
        ? Number(row.bottle_deposit)
        : null,
    image_url: row.image_url ? String(row.image_url) : null,
    is_active: Boolean(row.is_active),
    created_at: String(row.created_at ?? new Date().toISOString()),
    updated_at: String(row.updated_at ?? new Date().toISOString()),
    updated_by: row.updated_by ? String(row.updated_by) : null,
  };
}

function normalizeSaleRow(row: Record<string, unknown>): SaleRecord {
  const rawItems = Array.isArray(row.items) ? (row.items as CartItem[]) : [];
  return {
    id: String(row.id),
    store_id: String(row.store_id),
    customer_name: row.customer_name ? String(row.customer_name) : null,
    payment_method: (row.payment_method as PaymentMethod) || "cash",
    items: rawItems,
    total: Number(row.total ?? 0),
    amount_paid:
      row.amount_paid !== null && row.amount_paid !== undefined
        ? Number(row.amount_paid)
        : null,
    change_given:
      row.change_given !== null && row.change_given !== undefined
        ? Number(row.change_given)
        : null,
    notes: row.notes ? String(row.notes) : null,
    created_at: String(row.created_at ?? new Date().toISOString()),
    created_by: row.created_by ? String(row.created_by) : null,
  };
}

function normalizeDebtorRow(row: Record<string, unknown>): Debtor {
  return {
    id: String(row.id),
    store_id: String(row.store_id),
    name: String(row.name ?? ""),
    phone: row.phone ? String(row.phone) : null,
    notes: row.notes ? String(row.notes) : null,
    is_settled: Boolean(row.is_settled),
    started_at: String(row.started_at ?? new Date().toISOString()),
    settled_at: row.settled_at ? String(row.settled_at) : null,
    updated_at: String(row.updated_at ?? new Date().toISOString()),
  };
}

function normalizeDebtorEntryRow(row: Record<string, unknown>): DebtorEntry {
  return {
    id: String(row.id),
    store_id: String(row.store_id),
    debtor_id: String(row.debtor_id),
    sale_id: row.sale_id ? String(row.sale_id) : null,
    entry_type: row.entry_type === "payment" ? "payment" : "item",
    description: String(row.description ?? ""),
    amount: Number(row.amount ?? 0),
    acquired_at: String(row.acquired_at ?? new Date().toISOString()),
    created_by: row.created_by ? String(row.created_by) : null,
  };
}

function normalizeYapeRow(row: Record<string, unknown>): YapeNotification {
  const src = row.source;
  return {
    id: String(row.id),
    store_id: String(row.store_id),
    sender_name: String(row.sender_name ?? "Pago Yape"),
    amount: Number(row.amount ?? 0),
    security_code: row.security_code ? String(row.security_code) : null,
    raw_text: String(row.raw_text ?? ""),
    source: src === "test" || src === "manual" ? src : "webhook",
    received_at: String(row.received_at ?? new Date().toISOString()),
  };
}

function normalizeBottleDepositRow(
  row: Record<string, unknown>
): BottleDeposit {
  return {
    id: String(row.id),
    store_id: String(row.store_id),
    sale_id: row.sale_id ? String(row.sale_id) : null,
    product_id: row.product_id ? String(row.product_id) : null,
    customer_name: String(row.customer_name ?? "Cliente mostrador"),
    product_name: String(row.product_name ?? "Envase retornable"),
    quantity: Number(row.quantity ?? 1),
    returned_quantity: Number(row.returned_quantity ?? 0),
    deposit_per_bottle: Number(row.deposit_per_bottle ?? 2),
    status: row.status === "returned" ? "returned" : "pending",
    notes: row.notes ? String(row.notes) : null,
    created_at: String(row.created_at ?? new Date().toISOString()),
    returned_at: row.returned_at ? String(row.returned_at) : null,
  };
}

function sortBottleDepositsDesc(list: BottleDeposit[]): BottleDeposit[] {
  return [...list].sort((a, b) => b.created_at.localeCompare(a.created_at));
}

function sortProductsEs(list: Product[]): Product[] {
  return [...list].sort((a, b) => a.name.localeCompare(b.name, "es"));
}

function sortSalesDesc(list: SaleRecord[]): SaleRecord[] {
  return [...list].sort((a, b) => b.created_at.localeCompare(a.created_at));
}

function sortEntriesAsc(list: DebtorEntry[]): DebtorEntry[] {
  return [...list].sort((a, b) => a.acquired_at.localeCompare(b.acquired_at));
}

function sortYapeDesc(list: YapeNotification[]): YapeNotification[] {
  return [...list].sort((a, b) => b.received_at.localeCompare(a.received_at));
}

function saveCache(snapshot: CachedSnapshot) {
  try {
    localStorage.setItem(CACHE_KEY, JSON.stringify(snapshot));
  } catch {
    // Ignore storage quota errors
  }
}

function readCache(): CachedSnapshot | null {
  try {
    const raw = localStorage.getItem(CACHE_KEY);
    if (!raw) return null;
    return JSON.parse(raw) as CachedSnapshot;
  } catch {
    return null;
  }
}

function clearCache() {
  try {
    localStorage.removeItem(CACHE_KEY);
  } catch {
    // Ignore
  }
}

export function StoreProvider({ children }: { children: React.ReactNode }) {
  const configured = isSupabaseConfigured();
  const [loading, setLoading] = useState(true);
  const [syncing, setSyncing] = useState(false);
  const [isOnline, setIsOnline] = useState(true);
  const [user, setUser] = useState<User | null>(null);
  const [store, setStore] = useState<Store | null>(null);
  const [role, setRole] = useState<StoreMember["role"] | null>(null);
  const [categories, setCategories] = useState<Category[]>([]);
  const [products, setProducts] = useState<Product[]>([]);
  const [sales, setSales] = useState<SaleRecord[]>([]);
  const [debtors, setDebtors] = useState<Debtor[]>([]);
  const [debtorEntries, setDebtorEntries] = useState<DebtorEntry[]>([]);
  const [yapeNotifications, setYapeNotifications] = useState<
    YapeNotification[]
  >([]);
  const [bottleDeposits, setBottleDeposits] = useState<BottleDeposit[]>([]);
  const [latestYapeAlert, setLatestYapeAlert] =
    useState<YapeNotification | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (typeof window === "undefined") return;
    setIsOnline(navigator.onLine);
    const onOnline = () => setIsOnline(true);
    const onOffline = () => setIsOnline(false);
    window.addEventListener("online", onOnline);
    window.addEventListener("offline", onOffline);
    return () => {
      window.removeEventListener("online", onOnline);
      window.removeEventListener("offline", onOffline);
    };
  }, []);

  useEffect(() => {
    if (!user || !store || !role) return;
    saveCache({
      userId: user.id,
      store,
      role,
      categories,
      products,
      sales: sales.slice(0, 150),
      debtors,
      debtorEntries,
      yapeNotifications: yapeNotifications.slice(0, 40),
      bottleDeposits: bottleDeposits.slice(0, 120),
      savedAt: new Date().toISOString(),
    });
  }, [
    user,
    store,
    role,
    categories,
    products,
    sales,
    debtors,
    debtorEntries,
    yapeNotifications,
    bottleDeposits,
  ]);

  const loadStoreForUser = useCallback(
    async (currentUser: User | null) => {
      if (!configured) {
        setLoading(false);
        return;
      }

      if (!currentUser) {
        setStore(null);
        setRole(null);
        setCategories([]);
        setProducts([]);
        setSales([]);
        setDebtors([]);
        setDebtorEntries([]);
        setYapeNotifications([]);
        setBottleDeposits([]);
        setLatestYapeAlert(null);
        setError(null);
        setLoading(false);
        return;
      }

      const cached = readCache();
      if (cached && cached.userId === currentUser.id) {
        setStore((prev) => prev ?? cached.store);
        setRole((prev) => prev ?? cached.role);
        setCategories((prev) => (prev.length > 0 ? prev : cached.categories));
        setProducts((prev) => (prev.length > 0 ? prev : cached.products));
        setSales((prev) => (prev.length > 0 ? prev : cached.sales ?? []));
        setDebtors((prev) => (prev.length > 0 ? prev : cached.debtors ?? []));
        setDebtorEntries((prev) =>
          prev.length > 0 ? prev : cached.debtorEntries ?? []
        );
        setYapeNotifications((prev) =>
          prev.length > 0 ? prev : cached.yapeNotifications ?? []
        );
        setBottleDeposits((prev) =>
          prev.length > 0 ? prev : cached.bottleDeposits ?? []
        );
        setLoading(false);
      }

      setSyncing(true);
      setError(null);

      try {
        const supabase = createClient();

        const { data: membership, error: memberError } = await supabase
          .from("store_members")
          .select(
            "store_id, role, stores(id, name, currency, invite_code, yape_webhook_token, created_at)"
          )
          .eq("user_id", currentUser.id)
          .order("created_at", { ascending: true })
          .limit(1)
          .maybeSingle();

        if (memberError) throw memberError;

        if (!membership || !membership.stores) {
          setStore(null);
          setRole(null);
          setCategories([]);
          setProducts([]);
          setSales([]);
          setDebtors([]);
          setDebtorEntries([]);
          setYapeNotifications([]);
          setLoading(false);
          setSyncing(false);
          return;
        }

        const rawStore = Array.isArray(membership.stores)
          ? membership.stores[0]
          : membership.stores;
        const activeStore = rawStore as Store;
        const activeRole = membership.role as StoreMember["role"];

        const [
          catRes,
          prodRes,
          salesRes,
          debtorsRes,
          entriesRes,
          yapeRes,
          depositsRes,
        ] = await Promise.all([
            supabase
              .from("categories")
              .select("*")
              .eq("store_id", activeStore.id)
              .order("sort_order", { ascending: true })
              .order("name", { ascending: true }),
            supabase
              .from("products")
              .select("*")
              .eq("store_id", activeStore.id)
              .eq("is_active", true)
              .order("name", { ascending: true }),
            supabase
              .from("sales")
              .select("*")
              .eq("store_id", activeStore.id)
              .order("created_at", { ascending: false })
              .limit(200),
            supabase
              .from("debtors")
              .select("*")
              .eq("store_id", activeStore.id)
              .order("updated_at", { ascending: false }),
            supabase
              .from("debtor_entries")
              .select("*")
              .eq("store_id", activeStore.id)
              .order("acquired_at", { ascending: true }),
            supabase
              .from("yape_notifications")
              .select("*")
              .eq("store_id", activeStore.id)
              .order("received_at", { ascending: false })
              .limit(40),
            supabase
              .from("bottle_deposits")
              .select("*")
              .eq("store_id", activeStore.id)
              .order("created_at", { ascending: false })
              .limit(120),
          ]);

        if (catRes.error) throw catRes.error;
        if (prodRes.error) throw prodRes.error;
        if (salesRes.error) throw salesRes.error;
        if (debtorsRes.error) throw debtorsRes.error;
        if (entriesRes.error) throw entriesRes.error;

        setStore(activeStore);
        setRole(activeRole);
        setCategories((catRes.data ?? []) as Category[]);
        setProducts(
          sortProductsEs(
            (prodRes.data ?? []).map((row) =>
              normalizeProductRow(row as Record<string, unknown>)
            )
          )
        );
        setSales(
          sortSalesDesc(
            (salesRes.data ?? []).map((row) =>
              normalizeSaleRow(row as Record<string, unknown>)
            )
          )
        );
        setDebtors(
          (debtorsRes.data ?? []).map((row) =>
            normalizeDebtorRow(row as Record<string, unknown>)
          )
        );
        setDebtorEntries(
          sortEntriesAsc(
            (entriesRes.data ?? []).map((row) =>
              normalizeDebtorEntryRow(row as Record<string, unknown>)
            )
          )
        );
        if (!yapeRes.error) {
          setYapeNotifications(
            sortYapeDesc(
              (yapeRes.data ?? []).map((row) =>
                normalizeYapeRow(row as Record<string, unknown>)
              )
            )
          );
        }
        if (!depositsRes.error) {
          setBottleDeposits(
            sortBottleDepositsDesc(
              (depositsRes.data ?? []).map((row) =>
                normalizeBottleDepositRow(row as Record<string, unknown>)
              )
            )
          );
        }
      } catch (err) {
        if (cached && cached.userId === currentUser.id) {
          setError(
            "Modo sin internet: mostrando precios, cuentas y fiados guardados en tu celular."
          );
        } else {
          setError(humanizeSupabaseError(err));
        }
      } finally {
        setLoading(false);
        setSyncing(false);
      }
    },
    [configured]
  );

  useEffect(() => {
    if (!configured) {
      setLoading(false);
      return;
    }

    const supabase = createClient();
    let mounted = true;

    supabase.auth
      .getUser()
      .then(({ data }) => {
        if (!mounted) return;
        const nextUser = data.user ?? null;
        setUser(nextUser);
        return loadStoreForUser(nextUser);
      })
      .catch(() => {
        if (!mounted) return;
        const cached = readCache();
        if (cached) {
          setStore(cached.store);
          setRole(cached.role);
          setCategories(cached.categories);
          setProducts(cached.products);
          setSales(cached.sales ?? []);
          setDebtors(cached.debtors ?? []);
          setDebtorEntries(cached.debtorEntries ?? []);
        }
        setLoading(false);
      });

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((event, session) => {
      const nextUser = session?.user ?? null;
      setUser(nextUser);
      if (
        event === "SIGNED_IN" ||
        event === "SIGNED_OUT" ||
        event === "USER_UPDATED"
      ) {
        void loadStoreForUser(nextUser);
      }
    });

    return () => {
      mounted = false;
      subscription.unsubscribe();
    };
  }, [configured, loadStoreForUser]);

  useEffect(() => {
    if (!configured || !store?.id) return;

    const supabase = createClient();
    const channel = supabase
      .channel(`store-sync-${store.id}`)
      .on(
        "postgres_changes",
        {
          event: "*",
          schema: "public",
          table: "products",
          filter: `store_id=eq.${store.id}`,
        },
        (payload) => {
          if (payload.eventType === "DELETE") {
            const oldId = (payload.old as { id?: string })?.id;
            if (oldId) setProducts((prev) => prev.filter((p) => p.id !== oldId));
            return;
          }
          if (payload.new && typeof payload.new === "object") {
            const incoming = normalizeProductRow(
              payload.new as Record<string, unknown>
            );
            setProducts((prev) => {
              if (!incoming.is_active) {
                return prev.filter((p) => p.id !== incoming.id);
              }
              const exists = prev.some((p) => p.id === incoming.id);
              const next = exists
                ? prev.map((p) => (p.id === incoming.id ? incoming : p))
                : [...prev, incoming];
              return sortProductsEs(next);
            });
          }
        }
      )
      .on(
        "postgres_changes",
        {
          event: "*",
          schema: "public",
          table: "categories",
          filter: `store_id=eq.${store.id}`,
        },
        (payload) => {
          if (payload.eventType === "INSERT" && payload.new) {
            const cat = payload.new as Category;
            setCategories((prev) =>
              prev.some((c) => c.id === cat.id) ? prev : [...prev, cat]
            );
          } else if (payload.eventType === "UPDATE" && payload.new) {
            const cat = payload.new as Category;
            setCategories((prev) =>
              prev.map((c) => (c.id === cat.id ? cat : c))
            );
          } else if (payload.eventType === "DELETE" && payload.old) {
            const oldId = (payload.old as { id?: string }).id;
            setCategories((prev) => prev.filter((c) => c.id !== oldId));
          }
        }
      )
      .on(
        "postgres_changes",
        {
          event: "*",
          schema: "public",
          table: "sales",
          filter: `store_id=eq.${store.id}`,
        },
        (payload) => {
          if (payload.eventType === "DELETE") {
            const oldId = (payload.old as { id?: string })?.id;
            if (oldId) setSales((prev) => prev.filter((s) => s.id !== oldId));
            return;
          }
          if (payload.new && typeof payload.new === "object") {
            const incoming = normalizeSaleRow(
              payload.new as Record<string, unknown>
            );
            setSales((prev) => {
              const exists = prev.some((s) => s.id === incoming.id);
              const next = exists
                ? prev.map((s) => (s.id === incoming.id ? incoming : s))
                : [incoming, ...prev];
              return sortSalesDesc(next).slice(0, 200);
            });
          }
        }
      )
      .on(
        "postgres_changes",
        {
          event: "*",
          schema: "public",
          table: "debtors",
          filter: `store_id=eq.${store.id}`,
        },
        (payload) => {
          if (payload.eventType === "DELETE") {
            const oldId = (payload.old as { id?: string })?.id;
            if (oldId) setDebtors((prev) => prev.filter((d) => d.id !== oldId));
            return;
          }
          if (payload.new && typeof payload.new === "object") {
            const incoming = normalizeDebtorRow(
              payload.new as Record<string, unknown>
            );
            setDebtors((prev) => {
              const exists = prev.some((d) => d.id === incoming.id);
              return exists
                ? prev.map((d) => (d.id === incoming.id ? incoming : d))
                : [incoming, ...prev];
            });
          }
        }
      )
      .on(
        "postgres_changes",
        {
          event: "*",
          schema: "public",
          table: "debtor_entries",
          filter: `store_id=eq.${store.id}`,
        },
        (payload) => {
          if (payload.eventType === "DELETE") {
            const oldId = (payload.old as { id?: string })?.id;
            if (oldId) {
              setDebtorEntries((prev) => prev.filter((e) => e.id !== oldId));
            }
            return;
          }
          if (payload.new && typeof payload.new === "object") {
            const incoming = normalizeDebtorEntryRow(
              payload.new as Record<string, unknown>
            );
            setDebtorEntries((prev) => {
              const exists = prev.some((e) => e.id === incoming.id);
              const next = exists
                ? prev.map((e) => (e.id === incoming.id ? incoming : e))
                : [...prev, incoming];
              return sortEntriesAsc(next);
            });
          }
        }
      )
      .on(
        "postgres_changes",
        {
          event: "*",
          schema: "public",
          table: "yape_notifications",
          filter: `store_id=eq.${store.id}`,
        },
        (payload) => {
          if (payload.eventType === "DELETE") {
            const oldId = (payload.old as { id?: string })?.id;
            if (oldId) {
              setYapeNotifications((prev) =>
                prev.filter((n) => n.id !== oldId)
              );
            }
            return;
          }
          if (
            payload.eventType === "INSERT" &&
            payload.new &&
            typeof payload.new === "object"
          ) {
            const incoming = normalizeYapeRow(
              payload.new as Record<string, unknown>
            );
            setYapeNotifications((prev) => {
              if (prev.some((n) => n.id === incoming.id)) return prev;
              return sortYapeDesc([incoming, ...prev]).slice(0, 40);
            });
            setLatestYapeAlert(incoming);
            playYapeChime();
          }
        }
      )
      .on(
        "postgres_changes",
        {
          event: "*",
          schema: "public",
          table: "bottle_deposits",
          filter: `store_id=eq.${store.id}`,
        },
        (payload) => {
          if (payload.eventType === "DELETE") {
            const oldId = (payload.old as { id?: string })?.id;
            if (oldId) {
              setBottleDeposits((prev) => prev.filter((b) => b.id !== oldId));
            }
            return;
          }
          if (payload.new && typeof payload.new === "object") {
            const incoming = normalizeBottleDepositRow(
              payload.new as Record<string, unknown>
            );
            setBottleDeposits((prev) => {
              const exists = prev.some((b) => b.id === incoming.id);
              const next = exists
                ? prev.map((b) => (b.id === incoming.id ? incoming : b))
                : [incoming, ...prev];
              return sortBottleDepositsDesc(next).slice(0, 120);
            });
          }
        }
      )
      .subscribe();

    return () => {
      void supabase.removeChannel(channel);
    };
  }, [configured, store?.id]);

  const refreshData = useCallback(async () => {
    await loadStoreForUser(user);
  }, [loadStoreForUser, user]);

  const createStore = useCallback(
    async (name: string, withSamples: boolean) => {
      await withNetworkRetry(async () => {
        const supabase = createClient();
        const { error: rpcError } = await supabase.rpc(
          "create_store_with_defaults",
          {
            p_name: name.trim() || "Bodega La Esquina",
            p_with_samples: withSamples,
          }
        );
        if (rpcError) throw new Error(rpcError.message);
      });
      await loadStoreForUser(user);
    },
    [loadStoreForUser, user]
  );

  const joinStoreByCode = useCallback(
    async (inviteCode: string) => {
      await withNetworkRetry(async () => {
        const supabase = createClient();
        const { error: rpcError } = await supabase.rpc(
          "join_store_by_invite_code",
          {
            p_invite_code: inviteCode.trim(),
          }
        );
        if (rpcError) throw new Error(rpcError.message);
      });
      await loadStoreForUser(user);
    },
    [loadStoreForUser, user]
  );

  const updateStoreName = useCallback(
    async (name: string) => {
      if (!store) return;
      const clean = name.trim();
      if (!clean) throw new Error("El nombre no puede estar vacío.");
      await withNetworkRetry(async () => {
        const supabase = createClient();
        const { error: updateErr } = await supabase
          .from("stores")
          .update({ name: clean })
          .eq("id", store.id);
        if (updateErr) throw new Error(updateErr.message);
      });
      setStore((prev) => (prev ? { ...prev, name: clean } : prev));
    },
    [store]
  );

  const createProduct = useCallback(
    async (input: ProductInput): Promise<Product> => {
      if (!store) throw new Error("No hay una bodega activa.");

      const cleanName = cleanProductName(input.name);
      if (!cleanName) throw new Error("Escribe el nombre del producto.");

      const saleType = saleTypeFromDisplayUnit(input.display_unit);
      const pricePerKg = calculatePricePerKg(
        input.display_price,
        input.display_unit
      );
      const cleanTiers = normalizePriceTiers(input.price_tiers ?? []);

      const resolvedCategoryId =
        input.category_id ||
        detectCategoryForProduct(
          cleanName,
          input.brand_or_note ?? "",
          categories
        ).category?.id ||
        null;

      const created = await withNetworkRetry(async () => {
        const supabase = createClient();
        const { data, error: insertErr } = await supabase
          .from("products")
          .insert({
            store_id: store.id,
            category_id: resolvedCategoryId,
            name: cleanName,
            brand_or_note: input.brand_or_note?.trim() || null,
            sale_type: saleType,
            display_unit: input.display_unit,
            display_price: input.display_price,
            price_per_kg: pricePerKg,
            price_tiers: cleanTiers,
            barcode: input.barcode?.trim() || null,
            stock:
              input.stock !== undefined && input.stock !== null
                ? Math.max(0, roundMoney(Number(input.stock)))
                : null,
            expiration_date: input.expiration_date?.trim() || null,
            bottle_deposit:
              input.bottle_deposit !== undefined &&
              input.bottle_deposit !== null &&
              Number(input.bottle_deposit) > 0
                ? roundMoney(Number(input.bottle_deposit))
                : null,
          })
          .select("*")
          .single();

        if (insertErr) throw new Error(insertErr.message);
        if (!data) throw new Error("No se recibió confirmación del servidor.");
        return normalizeProductRow(data as Record<string, unknown>);
      });

      setProducts((prev) => {
        const exists = prev.some((p) => p.id === created.id);
        const next = exists
          ? prev.map((p) => (p.id === created.id ? created : p))
          : [...prev, created];
        return sortProductsEs(next);
      });
      return created;
    },
    [store, categories]
  );

  const createBulkProducts = useCallback(
    async (inputs: ProductInput[]): Promise<number> => {
      if (!store) throw new Error("No hay una bodega activa.");
      if (inputs.length === 0) return 0;

      const rows = inputs.map((input) => {
        const cleanName = cleanProductName(input.name);
        const saleType = saleTypeFromDisplayUnit(input.display_unit);
        const pricePerKg = calculatePricePerKg(
          input.display_price,
          input.display_unit
        );
        const resolvedCategoryId =
          input.category_id ||
          detectCategoryForProduct(
            cleanName,
            input.brand_or_note ?? "",
            categories
          ).category?.id ||
          null;

        return {
          store_id: store.id,
          category_id: resolvedCategoryId,
          name: cleanName,
          brand_or_note: input.brand_or_note?.trim() || null,
          sale_type: saleType,
          display_unit: input.display_unit,
          display_price: input.display_price,
          price_per_kg: pricePerKg,
          price_tiers: normalizePriceTiers(input.price_tiers ?? []),
          barcode: input.barcode?.trim() || null,
          stock:
            input.stock !== undefined && input.stock !== null
              ? Math.max(0, roundMoney(Number(input.stock)))
              : null,
          expiration_date: input.expiration_date?.trim() || null,
          bottle_deposit:
            input.bottle_deposit !== undefined &&
            input.bottle_deposit !== null &&
            Number(input.bottle_deposit) > 0
              ? roundMoney(Number(input.bottle_deposit))
              : null,
        };
      });

      const createdRows = await withNetworkRetry(async () => {
        const supabase = createClient();
        const { data, error: bulkErr } = await supabase
          .from("products")
          .insert(rows)
          .select("*");
        if (bulkErr) throw new Error(bulkErr.message);
        return (data ?? []).map((r) =>
          normalizeProductRow(r as Record<string, unknown>)
        );
      });

      setProducts((prev) => {
        const byId = new Map(prev.map((p) => [p.id, p]));
        for (const item of createdRows) {
          byId.set(item.id, item);
        }
        return sortProductsEs(Array.from(byId.values()));
      });

      return createdRows.length;
    },
    [store, categories]
  );

  const updateProduct = useCallback(
    async (id: string, input: ProductInput): Promise<Product> => {
      if (!store) throw new Error("No hay una bodega activa.");

      const cleanName = cleanProductName(input.name);
      if (!cleanName) throw new Error("Escribe el nombre del producto.");

      const saleType = saleTypeFromDisplayUnit(input.display_unit);
      const pricePerKg = calculatePricePerKg(
        input.display_price,
        input.display_unit
      );
      const cleanTiers = normalizePriceTiers(input.price_tiers ?? []);

      const updated = await withNetworkRetry(async () => {
        const supabase = createClient();
        const { data, error: updateErr } = await supabase
          .from("products")
          .update({
            category_id: input.category_id || null,
            name: cleanName,
            brand_or_note: input.brand_or_note?.trim() || null,
            sale_type: saleType,
            display_unit: input.display_unit,
            display_price: input.display_price,
            price_per_kg: pricePerKg,
            price_tiers: cleanTiers,
            barcode: input.barcode?.trim() || null,
            stock:
              input.stock !== undefined
                ? input.stock !== null
                  ? Math.max(0, roundMoney(Number(input.stock)))
                  : null
                : undefined,
            expiration_date:
              input.expiration_date !== undefined
                ? input.expiration_date?.trim() || null
                : undefined,
            bottle_deposit:
              input.bottle_deposit !== undefined
                ? input.bottle_deposit !== null &&
                  Number(input.bottle_deposit) > 0
                  ? roundMoney(Number(input.bottle_deposit))
                  : null
                : undefined,
          })
          .eq("id", id)
          .eq("store_id", store.id)
          .select("*")
          .single();

        if (updateErr) throw new Error(updateErr.message);
        if (!data) throw new Error("No se pudo actualizar el producto.");
        return normalizeProductRow(data as Record<string, unknown>);
      });

      setProducts((prev) =>
        sortProductsEs(prev.map((p) => (p.id === id ? updated : p)))
      );
      return updated;
    },
    [store]
  );

  const updateProductStock = useCallback(
    async (id: string, nextStock: number | null): Promise<Product> => {
      if (!store) throw new Error("No hay una bodega activa.");
      const safeStock =
        nextStock !== null && Number.isFinite(nextStock)
          ? Math.max(0, roundMoney(nextStock))
          : null;

      const updated = await withNetworkRetry(async () => {
        const supabase = createClient();
        const { data, error: updateErr } = await supabase
          .from("products")
          .update({ stock: safeStock })
          .eq("id", id)
          .eq("store_id", store.id)
          .select("*")
          .single();

        if (updateErr) throw new Error(updateErr.message);
        if (!data) throw new Error("No se pudo actualizar el stock.");
        return normalizeProductRow(data as Record<string, unknown>);
      });

      setProducts((prev) =>
        sortProductsEs(prev.map((p) => (p.id === id ? updated : p)))
      );
      return updated;
    },
    [store]
  );

  const assignProductBarcode = useCallback(
    async (id: string, barcode: string): Promise<Product> => {
      if (!store) throw new Error("No hay una bodega activa.");
      const cleanCode = barcode.trim();
      if (!cleanCode) throw new Error("El código de barras está vacío.");

      const updated = await withNetworkRetry(async () => {
        const supabase = createClient();
        const { data, error: updateErr } = await supabase
          .from("products")
          .update({ barcode: cleanCode })
          .eq("id", id)
          .eq("store_id", store.id)
          .select("*")
          .single();

        if (updateErr) throw new Error(updateErr.message);
        if (!data) throw new Error("No se pudo guardar el código de barras.");
        return normalizeProductRow(data as Record<string, unknown>);
      });

      setProducts((prev) =>
        sortProductsEs(prev.map((p) => (p.id === id ? updated : p)))
      );
      return updated;
    },
    [store]
  );

  const deleteProduct = useCallback(
    async (id: string) => {
      if (!store) throw new Error("No hay una bodega activa.");
      await withNetworkRetry(async () => {
        const supabase = createClient();
        const { error: delErr } = await supabase
          .from("products")
          .update({ is_active: false })
          .eq("id", id)
          .eq("store_id", store.id);
        if (delErr) throw new Error(delErr.message);
      });
      setProducts((prev) => prev.filter((p) => p.id !== id));
    },
    [store]
  );

  const createDebtor = useCallback(
    async (name: string, phone?: string, notes?: string): Promise<Debtor> => {
      if (!store) throw new Error("No hay una bodega activa.");
      const cleanName = name.trim();
      if (!cleanName) throw new Error("Escribe el nombre de la persona.");

      // Si ya existe una hoja activa con el mismo nombre, reutilizarla en vez de duplicar a la persona
      const normTarget = normalizeSearch(cleanName);
      const existingActive = debtors.find(
        (d) => !d.is_settled && normalizeSearch(d.name) === normTarget
      );
      if (existingActive) return existingActive;

      const created = await withNetworkRetry(async () => {
        const supabase = createClient();
        const { data, error: err } = await supabase
          .from("debtors")
          .insert({
            store_id: store.id,
            name: cleanName,
            phone: phone?.trim() || null,
            notes: notes?.trim() || null,
          })
          .select("*")
          .single();
        if (err) throw new Error(err.message);
        return normalizeDebtorRow(data as Record<string, unknown>);
      });

      setDebtors((prev) =>
        prev.some((d) => d.id === created.id) ? prev : [created, ...prev]
      );
      return created;
    },
    [store, debtors]
  );

  const updateDebtorInfo = useCallback(
    async (
      id: string,
      updates: { name: string; phone?: string | null; notes?: string | null }
    ): Promise<Debtor> => {
      if (!store) throw new Error("No hay una bodega activa.");
      const cleanName = updates.name.trim();
      if (!cleanName) throw new Error("El nombre no puede estar vacío.");

      const updated = await withNetworkRetry(async () => {
        const supabase = createClient();
        const { data, error: err } = await supabase
          .from("debtors")
          .update({
            name: cleanName,
            phone: updates.phone?.trim() || null,
            notes: updates.notes?.trim() || null,
            updated_at: new Date().toISOString(),
          })
          .eq("id", id)
          .eq("store_id", store.id)
          .select("*")
          .single();
        if (err) throw new Error(err.message);
        return normalizeDebtorRow(data as Record<string, unknown>);
      });

      setDebtors((prev) => prev.map((d) => (d.id === id ? updated : d)));
      return updated;
    },
    [store]
  );

  const recordSale = useCallback(
    async (
      input: SaleCreateInput
    ): Promise<{ sale: SaleRecord; debtorId: string | null }> => {
      if (!store) throw new Error("No hay una bodega activa.");
      if (input.items.length === 0) {
        throw new Error("La cuenta no tiene productos.");
      }

      let targetDebtor: Debtor | null = null;

      if (input.payment_method === "credit") {
        if (input.debtor_id) {
          targetDebtor =
            debtors.find((d) => d.id === input.debtor_id) ?? null;
        }
        const cleanCustomer = input.customer_name?.trim() || targetDebtor?.name || "";
        if (!cleanCustomer) {
          throw new Error(
            "Para guardar en Fiado debes escribir o elegir el nombre de la persona."
          );
        }
        if (!targetDebtor) {
          targetDebtor = await createDebtor(cleanCustomer);
        } else if (targetDebtor.is_settled) {
          // Si estaba liquidada, reabrir una nueva hoja limpia para esa persona
          targetDebtor = await createDebtor(cleanCustomer);
        }
      }

      const createdSale = await withNetworkRetry(async () => {
        const supabase = createClient();
        const { data, error: saleErr } = await supabase
          .from("sales")
          .insert({
            store_id: store.id,
            customer_name:
              targetDebtor?.name || input.customer_name?.trim() || null,
            payment_method: input.payment_method,
            items: input.items,
            total: roundMoney(input.total),
            amount_paid:
              input.amount_paid !== null && input.amount_paid !== undefined
                ? roundMoney(input.amount_paid)
                : null,
            change_given:
              input.change_given !== null && input.change_given !== undefined
                ? roundMoney(input.change_given)
                : null,
            notes: input.notes?.trim() || null,
            created_by: user?.id ?? null,
          })
          .select("*")
          .single();

        if (saleErr) throw new Error(saleErr.message);
        if (!data) throw new Error("No se pudo registrar la cuenta.");
        return normalizeSaleRow(data as Record<string, unknown>);
      });

      setSales((prev) => {
        const exists = prev.some((s) => s.id === createdSale.id);
        const next = exists
          ? prev.map((s) => (s.id === createdSale.id ? createdSale : s))
          : [createdSale, ...prev];
        return sortSalesDesc(next).slice(0, 200);
      });

      // Descontar stock automáticamente para productos que lleven inventario
      const stockDeductions: { product_id: string; delta: number }[] = [];
      const deductionMap = new Map<string, number>();

      for (const item of input.items) {
        if (!item.productId || item.saleType === "custom") continue;
        const prod = products.find((p) => p.id === item.productId);
        if (!prod || prod.stock === null) continue;

        let delta = 0;
        if (item.saleType === "unit" || item.saleType === "pack") {
          delta = item.quantity;
        } else if (item.saleType === "tier") {
          const unitMatch = item.detailLabel.match(/^(\d+)\s*(?:unid|u\b)/i);
          delta = unitMatch ? Number(unitMatch[1]) * item.quantity : item.quantity;
        } else if (item.saleType === "weight") {
          delta = item.grams ? roundMoney((item.grams / 1000) * item.quantity) : 0;
        }

        if (delta > 0) {
          deductionMap.set(prod.id, roundMoney((deductionMap.get(prod.id) ?? 0) + delta));
        }
      }

      deductionMap.forEach((delta, product_id) => {
        stockDeductions.push({ product_id, delta });
      });

      if (stockDeductions.length > 0) {
        try {
          const supabase = createClient();
          await supabase.rpc("decrement_product_stock", {
            p_store_id: store.id,
            p_items: stockDeductions,
          });
          setProducts((prev) =>
            prev.map((p) => {
              const dec = deductionMap.get(p.id);
              if (!dec || p.stock === null) return p;
              return { ...p, stock: Math.max(0, roundMoney(p.stock - dec)) };
            })
          );
        } catch {
          // No bloqueamos el registro de la venta si falla el descuento de stock
        }
      }

      // Registrar automáticamente garantías de envases retornables sin botella
      const depositItems = input.items.filter(
        (it) =>
          it.bottleDepositUnit &&
          it.bottleDepositUnit > 0 &&
          it.missingBottles &&
          it.missingBottles > 0
      );

      if (depositItems.length > 0) {
        try {
          const supabase = createClient();
          const depositRows = depositItems.map((it) => ({
            store_id: store.id,
            sale_id: createdSale.id,
            product_id: it.productId !== "custom" ? it.productId : null,
            customer_name:
              targetDebtor?.name ||
              input.customer_name?.trim() ||
              "Cliente mostrador",
            product_name: it.name,
            quantity: it.missingBottles!,
            returned_quantity: 0,
            deposit_per_bottle: roundMoney(it.bottleDepositUnit!),
            status: "pending",
            notes: input.notes?.trim() || null,
          }));

          const { data: insertedDeposits } = await supabase
            .from("bottle_deposits")
            .insert(depositRows)
            .select("*");

          if (insertedDeposits && insertedDeposits.length > 0) {
            const normalized = insertedDeposits.map((r) =>
              normalizeBottleDepositRow(r as Record<string, unknown>)
            );
            setBottleDeposits((prev) =>
              sortBottleDepositsDesc([
                ...normalized,
                ...prev.filter((p) => !normalized.some((n) => n.id === p.id)),
              ]).slice(0, 120)
            );
          }
        } catch {
          // No bloqueamos la venta si falla el registro secundario de envases
        }
      }

      // Si es FIADO, agregar cada producto de la compra directamente a la lista corrida de esa persona
      if (targetDebtor) {
        const nowMs = Date.now();
        const entryRows: Record<string, unknown>[] = [];

        input.items.forEach((item, idx) => {
          const entryTime = new Date(nowMs + idx * 10).toISOString();
          if (item.subtotal < 0) {
            entryRows.push({
              store_id: store.id,
              debtor_id: targetDebtor.id,
              sale_id: createdSale.id,
              entry_type: "payment",
              description: item.name || "Descuento / Redondeo",
              amount: roundMoney(Math.abs(item.subtotal)),
              acquired_at: entryTime,
              created_by: user?.id ?? null,
            });
          } else {
            const detail =
              item.saleType === "weight"
                ? ` · ${item.detailLabel}`
                : item.quantity > 1
                  ? ` × ${item.quantity}`
                  : "";
            entryRows.push({
              store_id: store.id,
              debtor_id: targetDebtor.id,
              sale_id: createdSale.id,
              entry_type: "item",
              description: `${item.name}${detail}`,
              amount: roundMoney(item.subtotal),
              acquired_at: entryTime,
              created_by: user?.id ?? null,
            });
          }
        });

        // Si el cliente dejó una parte pagada al momento (ej. cuenta S/ 18, dejó S/ 10 a cuenta)
        if (
          input.amount_paid &&
          input.amount_paid > 0 &&
          input.amount_paid < input.total
        ) {
          entryRows.push({
            store_id: store.id,
            debtor_id: targetDebtor.id,
            sale_id: createdSale.id,
            entry_type: "payment",
            description: "Dejó a cuenta al comprar",
            amount: roundMoney(input.amount_paid),
            acquired_at: new Date(nowMs + 500).toISOString(),
            created_by: user?.id ?? null,
          });
        }

        const insertedEntries = await withNetworkRetry(async () => {
          const supabase = createClient();
          const { data, error: entryErr } = await supabase
            .from("debtor_entries")
            .insert(entryRows)
            .select("*");
          if (entryErr) throw new Error(entryErr.message);

          await supabase
            .from("debtors")
            .update({ updated_at: new Date().toISOString() })
            .eq("id", targetDebtor.id)
            .eq("store_id", store.id);

          return (data ?? []).map((r) =>
            normalizeDebtorEntryRow(r as Record<string, unknown>)
          );
        });

        setDebtorEntries((prev) => {
          const byId = new Map(prev.map((e) => [e.id, e]));
          for (const e of insertedEntries) byId.set(e.id, e);
          return sortEntriesAsc(Array.from(byId.values()));
        });
      }

      return { sale: createdSale, debtorId: targetDebtor?.id ?? null };
    },
    [store, user?.id, debtors, products, createDebtor]
  );

  const addDebtorItem = useCallback(
    async (
      debtorId: string,
      description: string,
      amount: number
    ): Promise<DebtorEntry> => {
      if (!store) throw new Error("No hay una bodega activa.");
      const cleanDesc = description.trim();
      if (!cleanDesc) throw new Error("Escribe el nombre del producto.");
      if (!Number.isFinite(amount) || amount <= 0) {
        throw new Error("Escribe un precio válido.");
      }

      const created = await withNetworkRetry(async () => {
        const supabase = createClient();
        const { data, error: err } = await supabase
          .from("debtor_entries")
          .insert({
            store_id: store.id,
            debtor_id: debtorId,
            entry_type: "item",
            description: cleanDesc,
            amount: roundMoney(amount),
            created_by: user?.id ?? null,
          })
          .select("*")
          .single();
        if (err) throw new Error(err.message);

        await supabase
          .from("debtors")
          .update({ updated_at: new Date().toISOString(), is_settled: false })
          .eq("id", debtorId)
          .eq("store_id", store.id);

        return normalizeDebtorEntryRow(data as Record<string, unknown>);
      });

      setDebtorEntries((prev) =>
        prev.some((e) => e.id === created.id)
          ? prev
          : sortEntriesAsc([...prev, created])
      );
      return created;
    },
    [store, user?.id]
  );

  const addDebtorPayment = useCallback(
    async (
      debtorId: string,
      amount: number,
      note?: string
    ): Promise<DebtorEntry> => {
      if (!store) throw new Error("No hay una bodega activa.");
      if (!Number.isFinite(amount) || amount <= 0) {
        throw new Error("Escribe un monto de abono válido.");
      }

      const created = await withNetworkRetry(async () => {
        const supabase = createClient();
        const { data, error: err } = await supabase
          .from("debtor_entries")
          .insert({
            store_id: store.id,
            debtor_id: debtorId,
            entry_type: "payment",
            description: note?.trim() || "Abono a cuenta",
            amount: roundMoney(amount),
            created_by: user?.id ?? null,
          })
          .select("*")
          .single();
        if (err) throw new Error(err.message);

        await supabase
          .from("debtors")
          .update({ updated_at: new Date().toISOString() })
          .eq("id", debtorId)
          .eq("store_id", store.id);

        return normalizeDebtorEntryRow(data as Record<string, unknown>);
      });

      setDebtorEntries((prev) =>
        prev.some((e) => e.id === created.id)
          ? prev
          : sortEntriesAsc([...prev, created])
      );
      return created;
    },
    [store, user?.id]
  );

  const settleDebtorAccount = useCallback(
    async (debtorId: string, remainingBalance: number) => {
      if (!store) throw new Error("No hay una bodega activa.");
      const cleanRem = roundMoney(remainingBalance);

      await withNetworkRetry(async () => {
        const supabase = createClient();
        if (cleanRem > 0) {
          const { data, error: payErr } = await supabase
            .from("debtor_entries")
            .insert({
              store_id: store.id,
              debtor_id: debtorId,
              entry_type: "payment",
              description: "Canceló toda la cuenta",
              amount: cleanRem,
              created_by: user?.id ?? null,
            })
            .select("*")
            .single();
          if (payErr) throw new Error(payErr.message);
          if (data) {
            const entry = normalizeDebtorEntryRow(
              data as Record<string, unknown>
            );
            setDebtorEntries((prev) =>
              prev.some((e) => e.id === entry.id)
                ? prev
                : sortEntriesAsc([...prev, entry])
            );
          }
        }

        const nowIso = new Date().toISOString();
        const { error: updErr } = await supabase
          .from("debtors")
          .update({
            is_settled: true,
            settled_at: nowIso,
            updated_at: nowIso,
          })
          .eq("id", debtorId)
          .eq("store_id", store.id);
        if (updErr) throw new Error(updErr.message);
      });

      const nowIso = new Date().toISOString();
      setDebtors((prev) =>
        prev.map((d) =>
          d.id === debtorId
            ? { ...d, is_settled: true, settled_at: nowIso, updated_at: nowIso }
            : d
        )
      );
    },
    [store, user?.id]
  );

  const reopenDebtorAccount = useCallback(
    async (debtorId: string) => {
      if (!store) throw new Error("No hay una bodega activa.");
      await withNetworkRetry(async () => {
        const supabase = createClient();
        const { error: err } = await supabase
          .from("debtors")
          .update({
            is_settled: false,
            settled_at: null,
            updated_at: new Date().toISOString(),
          })
          .eq("id", debtorId)
          .eq("store_id", store.id);
        if (err) throw new Error(err.message);
      });
      setDebtors((prev) =>
        prev.map((d) =>
          d.id === debtorId ? { ...d, is_settled: false, settled_at: null } : d
        )
      );
    },
    [store]
  );

  const deleteDebtorEntry = useCallback(
    async (entryId: string) => {
      if (!store) throw new Error("No hay una bodega activa.");
      await withNetworkRetry(async () => {
        const supabase = createClient();
        const { error: err } = await supabase
          .from("debtor_entries")
          .delete()
          .eq("id", entryId)
          .eq("store_id", store.id);
        if (err) throw new Error(err.message);
      });
      setDebtorEntries((prev) => prev.filter((e) => e.id !== entryId));
    },
    [store]
  );

  const deleteDebtor = useCallback(
    async (debtorId: string) => {
      if (!store) throw new Error("No hay una bodega activa.");
      await withNetworkRetry(async () => {
        const supabase = createClient();
        const { error: err } = await supabase
          .from("debtors")
          .delete()
          .eq("id", debtorId)
          .eq("store_id", store.id);
        if (err) throw new Error(err.message);
      });
      setDebtors((prev) => prev.filter((d) => d.id !== debtorId));
      setDebtorEntries((prev) => prev.filter((e) => e.debtor_id !== debtorId));
    },
    [store]
  );

  const updateSaleDetails = useCallback(
    async (
      id: string,
      updates: {
        customer_name?: string | null;
        payment_method?: PaymentMethod;
        notes?: string | null;
      }
    ): Promise<SaleRecord> => {
      if (!store) throw new Error("No hay una bodega activa.");

      const payload: Record<string, unknown> = {};
      if (updates.customer_name !== undefined) {
        payload.customer_name = updates.customer_name?.trim() || null;
      }
      if (updates.payment_method !== undefined) {
        payload.payment_method = updates.payment_method;
      }
      if (updates.notes !== undefined) {
        payload.notes = updates.notes?.trim() || null;
      }

      const updated = await withNetworkRetry(async () => {
        const supabase = createClient();
        const { data, error: updErr } = await supabase
          .from("sales")
          .update(payload)
          .eq("id", id)
          .eq("store_id", store.id)
          .select("*")
          .single();

        if (updErr) throw new Error(updErr.message);
        if (!data) throw new Error("No se pudo actualizar la cuenta.");
        return normalizeSaleRow(data as Record<string, unknown>);
      });

      setSales((prev) => prev.map((s) => (s.id === id ? updated : s)));
      return updated;
    },
    [store]
  );

  const deleteSale = useCallback(
    async (id: string) => {
      if (!store) throw new Error("No hay una bodega activa.");
      await withNetworkRetry(async () => {
        const supabase = createClient();
        const { error: delErr } = await supabase
          .from("sales")
          .delete()
          .eq("id", id)
          .eq("store_id", store.id);
        if (delErr) throw new Error(delErr.message);
      });
      setSales((prev) => prev.filter((s) => s.id !== id));
    },
    [store]
  );

  const autoClassifyExistingProducts = useCallback(async (): Promise<number> => {
    if (!store || categories.length === 0) return 0;

    const defaultCategoryIds = new Set(
      categories
        .filter((c) => {
          const n = normalizeSearch(c.name);
          return n.includes("abarrote") || n.includes("otro");
        })
        .map((c) => c.id)
    );

    const updates: { id: string; category_id: string }[] = [];
    for (const p of products) {
      if (p.category_id && !defaultCategoryIds.has(p.category_id)) continue;
      const detected = detectCategoryForProduct(
        p.name,
        p.brand_or_note ?? "",
        categories
      );
      if (
        detected.confident &&
        detected.category &&
        detected.category.id !== p.category_id
      ) {
        updates.push({ id: p.id, category_id: detected.category.id });
      }
    }

    if (updates.length === 0) return 0;

    const supabase = createClient();
    await Promise.all(
      updates.map((u) =>
        withNetworkRetry(async () => {
          const { error: err } = await supabase
            .from("products")
            .update({ category_id: u.category_id })
            .eq("id", u.id)
            .eq("store_id", store.id);
          if (err) throw new Error(err.message);
        })
      )
    );

    const updateMap = new Map(updates.map((u) => [u.id, u.category_id]));
    setProducts((prev) =>
      prev.map((p) =>
        updateMap.has(p.id)
          ? { ...p, category_id: updateMap.get(p.id) ?? p.category_id }
          : p
      )
    );

    return updates.length;
  }, [store, categories, products]);

  const normalizeAllProductNames = useCallback(async (): Promise<number> => {
    if (!store) return 0;

    const updates: { id: string; name: string }[] = [];
    for (const p of products) {
      const formatted = cleanProductName(p.name);
      if (formatted && formatted !== p.name) {
        updates.push({ id: p.id, name: formatted });
      }
    }

    if (updates.length === 0) return 0;

    const supabase = createClient();
    const chunkSize = 15;
    for (let i = 0; i < updates.length; i += chunkSize) {
      const slice = updates.slice(i, i + chunkSize);
      await Promise.all(
        slice.map((u) =>
          withNetworkRetry(async () => {
            const { error: err } = await supabase
              .from("products")
              .update({ name: u.name })
              .eq("id", u.id)
              .eq("store_id", store.id);
            if (err) throw new Error(err.message);
          })
        )
      );
    }

    const map = new Map(updates.map((u) => [u.id, u.name]));
    setProducts((prev) =>
      sortProductsEs(
        prev.map((p) => (map.has(p.id) ? { ...p, name: map.get(p.id)! } : p))
      )
    );
    return updates.length;
  }, [store, products]);

  const createCategory = useCallback(
    async (name: string, icon = "package"): Promise<Category> => {
      if (!store) throw new Error("No hay una bodega activa.");
      const cleanName = cleanProductName(name);
      if (!cleanName) throw new Error("Escribe el nombre de la categoría.");
      const created = await withNetworkRetry(async () => {
        const supabase = createClient();
        const { data, error: catErr } = await supabase
          .from("categories")
          .insert({
            store_id: store.id,
            name: cleanName,
            icon,
            sort_order: categories.length + 1,
          })
          .select("*")
          .single();
        if (catErr) throw new Error(catErr.message);
        return data as Category;
      });
      setCategories((prev) =>
        prev.some((c) => c.id === created.id) ? prev : [...prev, created]
      );
      return created;
    },
    [store, categories.length]
  );

  const updateCategory = useCallback(
    async (
      id: string,
      updates: { name: string; icon?: string }
    ): Promise<Category> => {
      if (!store) throw new Error("No hay una bodega activa.");
      const cleanName = cleanProductName(updates.name);
      if (!cleanName) throw new Error("El nombre no puede estar vacío.");

      const payload: Record<string, unknown> = { name: cleanName };
      if (updates.icon) payload.icon = updates.icon;

      const updated = await withNetworkRetry(async () => {
        const supabase = createClient();
        const { data, error: catErr } = await supabase
          .from("categories")
          .update(payload)
          .eq("id", id)
          .eq("store_id", store.id)
          .select("*")
          .single();
        if (catErr) throw new Error(catErr.message);
        return data as Category;
      });

      setCategories((prev) => prev.map((c) => (c.id === id ? updated : c)));
      return updated;
    },
    [store]
  );

  const deleteCategory = useCallback(
    async (id: string) => {
      if (!store) throw new Error("No hay una bodega activa.");
      await withNetworkRetry(async () => {
        const supabase = createClient();
        const { error: catErr } = await supabase
          .from("categories")
          .delete()
          .eq("id", id)
          .eq("store_id", store.id);
        if (catErr) throw new Error(catErr.message);
      });
      setCategories((prev) => prev.filter((c) => c.id !== id));
      setProducts((prev) =>
        prev.map((p) => (p.category_id === id ? { ...p, category_id: null } : p))
      );
    },
    [store]
  );

  const dismissYapeAlert = useCallback(() => {
    setLatestYapeAlert(null);
  }, []);

  const sendTestYapeNotification = useCallback(async () => {
    if (!store) throw new Error("No hay una bodega activa.");
    const amount = roundMoney(Math.floor(Math.random() * 15) + 5.5);
    const code = String(Math.floor(100 + Math.random() * 900));
    const inserted = await withNetworkRetry(async () => {
      const supabase = createClient();
      const { data, error: err } = await supabase
        .from("yape_notifications")
        .insert({
          store_id: store.id,
          sender_name: "Prueba Bodega",
          amount,
          security_code: code,
          raw_text: `¡Yape! Prueba Bodega te envió un pago por S/ ${amount.toFixed(2)}. Cód. de seguridad: ${code}`,
          source: "test",
        })
        .select("*")
        .single();
      if (err) throw new Error(err.message);
      return normalizeYapeRow(data as Record<string, unknown>);
    });

    setYapeNotifications((prev) =>
      prev.some((n) => n.id === inserted.id)
        ? prev
        : sortYapeDesc([inserted, ...prev]).slice(0, 40)
    );
    setLatestYapeAlert(inserted);
    playYapeChime();
  }, [store]);

  const registerManualYapeNotification = useCallback(
    async (senderName: string, amount: number, securityCode?: string) => {
      if (!store) throw new Error("No hay una bodega activa.");
      if (!Number.isFinite(amount) || amount <= 0) {
        throw new Error("Escribe un monto válido.");
      }
      const cleanSender = senderName.trim() || "Cliente Yape";
      const cleanCode = securityCode?.trim() || null;
      const inserted = await withNetworkRetry(async () => {
        const supabase = createClient();
        const { data, error: err } = await supabase
          .from("yape_notifications")
          .insert({
            store_id: store.id,
            sender_name: cleanSender,
            amount: roundMoney(amount),
            security_code: cleanCode,
            raw_text: `Registro manual: ${cleanSender} - S/ ${roundMoney(amount).toFixed(2)}`,
            source: "manual",
          })
          .select("*")
          .single();
        if (err) throw new Error(err.message);
        return normalizeYapeRow(data as Record<string, unknown>);
      });

      setYapeNotifications((prev) =>
        prev.some((n) => n.id === inserted.id)
          ? prev
          : sortYapeDesc([inserted, ...prev]).slice(0, 40)
      );
      setLatestYapeAlert(inserted);
      playYapeChime();
    },
    [store]
  );

  const deleteYapeNotification = useCallback(
    async (id: string) => {
      if (!store) throw new Error("No hay una bodega activa.");
      await withNetworkRetry(async () => {
        const supabase = createClient();
        const { error: err } = await supabase
          .from("yape_notifications")
          .delete()
          .eq("id", id)
          .eq("store_id", store.id);
        if (err) throw new Error(err.message);
      });
      setYapeNotifications((prev) => prev.filter((n) => n.id !== id));
    },
    [store]
  );

  const regenerateYapeWebhookToken = useCallback(async (): Promise<string> => {
    if (!store) throw new Error("No hay una bodega activa.");
    const bytes = new Uint8Array(16);
    crypto.getRandomValues(bytes);
    const nextToken = Array.from(bytes, (b) =>
      b.toString(16).padStart(2, "0")
    ).join("");

    await withNetworkRetry(async () => {
      const supabase = createClient();
      const { error: err } = await supabase
        .from("stores")
        .update({ yape_webhook_token: nextToken })
        .eq("id", store.id);
      if (err) throw new Error(err.message);
    });

    setStore((prev) =>
      prev ? { ...prev, yape_webhook_token: nextToken } : prev
    );
    return nextToken;
  }, [store]);

  const createBottleDeposit = useCallback(
    async (input: {
      customer_name?: string;
      product_name: string;
      quantity: number;
      deposit_per_bottle: number;
      notes?: string;
    }): Promise<BottleDeposit> => {
      if (!store) throw new Error("No hay una bodega activa.");
      const cleanProduct = input.product_name.trim() || "Envase retornable";
      const safeQty = Math.max(1, Math.round(input.quantity));
      const safeDeposit = roundMoney(input.deposit_per_bottle);
      if (!Number.isFinite(safeDeposit) || safeDeposit <= 0) {
        throw new Error(
          "Escribe un monto de garantía válido (ej. S/ 1 o S/ 2)."
        );
      }

      const created = await withNetworkRetry(async () => {
        const supabase = createClient();
        const { data, error: err } = await supabase
          .from("bottle_deposits")
          .insert({
            store_id: store.id,
            customer_name: input.customer_name?.trim() || "Cliente mostrador",
            product_name: cleanProduct,
            quantity: safeQty,
            returned_quantity: 0,
            deposit_per_bottle: safeDeposit,
            status: "pending",
            notes: input.notes?.trim() || null,
          })
          .select("*")
          .single();
        if (err) throw new Error(err.message);
        return normalizeBottleDepositRow(data as Record<string, unknown>);
      });

      setBottleDeposits((prev) =>
        sortBottleDepositsDesc([
          created,
          ...prev.filter((b) => b.id !== created.id),
        ]).slice(0, 120)
      );
      return created;
    },
    [store]
  );

  const returnBottleDeposit = useCallback(
    async (id: string, qtyToReturn: number): Promise<BottleDeposit> => {
      if (!store) throw new Error("No hay una bodega activa.");
      const current = bottleDeposits.find((b) => b.id === id);
      if (!current) throw new Error("Registro de envase no encontrado.");

      const nextReturned = Math.min(
        current.quantity,
        current.returned_quantity + Math.max(1, Math.round(qtyToReturn))
      );
      const isDone = nextReturned >= current.quantity;

      const updated = await withNetworkRetry(async () => {
        const supabase = createClient();
        const { data, error: err } = await supabase
          .from("bottle_deposits")
          .update({
            returned_quantity: nextReturned,
            status: isDone ? "returned" : "pending",
            returned_at: isDone ? new Date().toISOString() : null,
          })
          .eq("id", id)
          .eq("store_id", store.id)
          .select("*")
          .single();
        if (err) throw new Error(err.message);
        return normalizeBottleDepositRow(data as Record<string, unknown>);
      });

      setBottleDeposits((prev) =>
        prev.map((b) => (b.id === id ? updated : b))
      );
      return updated;
    },
    [store, bottleDeposits]
  );

  const deleteBottleDeposit = useCallback(
    async (id: string) => {
      if (!store) throw new Error("No hay una bodega activa.");
      await withNetworkRetry(async () => {
        const supabase = createClient();
        const { error: err } = await supabase
          .from("bottle_deposits")
          .delete()
          .eq("id", id)
          .eq("store_id", store.id);
        if (err) throw new Error(err.message);
      });
      setBottleDeposits((prev) => prev.filter((b) => b.id !== id));
    },
    [store]
  );

  const signOut = useCallback(async () => {
    if (!configured) return;
    const supabase = createClient();
    clearCache();
    await supabase.auth.signOut();
    setUser(null);
    setStore(null);
    setRole(null);
    setCategories([]);
    setProducts([]);
    setSales([]);
    setDebtors([]);
    setDebtorEntries([]);
    setYapeNotifications([]);
    setBottleDeposits([]);
    setLatestYapeAlert(null);
  }, [configured]);

  const value = useMemo<StoreContextValue>(
    () => ({
      configured,
      loading,
      isOnline,
      syncing,
      user,
      store,
      role,
      categories,
      products,
      sales,
      debtors,
      debtorEntries,
      yapeNotifications,
      bottleDeposits,
      createBottleDeposit,
      returnBottleDeposit,
      deleteBottleDeposit,
      latestYapeAlert,
      dismissYapeAlert,
      sendTestYapeNotification,
      registerManualYapeNotification,
      deleteYapeNotification,
      regenerateYapeWebhookToken,
      error,
      refreshData,
      createStore,
      joinStoreByCode,
      updateStoreName,
      createProduct,
      createBulkProducts,
      updateProduct,
      updateProductStock,
      assignProductBarcode,
      deleteProduct,
      recordSale,
      updateSaleDetails,
      deleteSale,
      createDebtor,
      updateDebtorInfo,
      addDebtorItem,
      addDebtorPayment,
      settleDebtorAccount,
      reopenDebtorAccount,
      deleteDebtorEntry,
      deleteDebtor,
      autoClassifyExistingProducts,
      normalizeAllProductNames,
      createCategory,
      updateCategory,
      deleteCategory,
      signOut,
    }),
    [
      configured,
      loading,
      isOnline,
      syncing,
      user,
      store,
      role,
      categories,
      products,
      sales,
      debtors,
      debtorEntries,
      yapeNotifications,
      bottleDeposits,
      createBottleDeposit,
      returnBottleDeposit,
      deleteBottleDeposit,
      latestYapeAlert,
      dismissYapeAlert,
      sendTestYapeNotification,
      registerManualYapeNotification,
      deleteYapeNotification,
      regenerateYapeWebhookToken,
      error,
      refreshData,
      createStore,
      joinStoreByCode,
      updateStoreName,
      createProduct,
      createBulkProducts,
      updateProduct,
      updateProductStock,
      assignProductBarcode,
      deleteProduct,
      recordSale,
      updateSaleDetails,
      deleteSale,
      createDebtor,
      updateDebtorInfo,
      addDebtorItem,
      addDebtorPayment,
      settleDebtorAccount,
      reopenDebtorAccount,
      deleteDebtorEntry,
      deleteDebtor,
      autoClassifyExistingProducts,
      normalizeAllProductNames,
      createCategory,
      updateCategory,
      deleteCategory,
      signOut,
    ]
  );

  return (
    <StoreContext.Provider value={value}>{children}</StoreContext.Provider>
  );
}

export function useStore() {
  const ctx = useContext(StoreContext);
  if (!ctx) {
    throw new Error("useStore debe usarse dentro de StoreProvider");
  }
  return ctx;
}
