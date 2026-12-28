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
import type {
  CartItem,
  Category,
  PaymentMethod,
  PriceTier,
  Product,
  ProductInput,
  SaleCreateInput,
  SaleRecord,
  Store,
  StoreMember,
} from "@/types/database";

const CACHE_KEY = "bodega_la_esquina_cache_v4";

interface CachedSnapshot {
  userId: string;
  store: Store;
  role: StoreMember["role"];
  categories: Category[];
  products: Product[];
  sales: SaleRecord[];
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
  error: string | null;
  refreshData: () => Promise<void>;
  createStore: (name: string, withSamples: boolean) => Promise<void>;
  joinStoreByCode: (inviteCode: string) => Promise<void>;
  updateStoreName: (name: string) => Promise<void>;
  createProduct: (input: ProductInput) => Promise<Product>;
  createBulkProducts: (inputs: ProductInput[]) => Promise<number>;
  updateProduct: (id: string, input: ProductInput) => Promise<Product>;
  deleteProduct: (id: string) => Promise<void>;
  recordSale: (input: SaleCreateInput) => Promise<SaleRecord>;
  updateSaleDetails: (
    id: string,
    updates: {
      customer_name?: string | null;
      payment_method?: PaymentMethod;
      notes?: string | null;
    }
  ) => Promise<SaleRecord>;
  deleteSale: (id: string) => Promise<void>;
  autoClassifyExistingProducts: () => Promise<number>;
  createCategory: (name: string, icon?: string) => Promise<Category>;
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

function sortProductsEs(list: Product[]): Product[] {
  return [...list].sort((a, b) => a.name.localeCompare(b.name, "es"));
}

function sortSalesDesc(list: SaleRecord[]): SaleRecord[] {
  return [...list].sort((a, b) => b.created_at.localeCompare(a.created_at));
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
      savedAt: new Date().toISOString(),
    });
  }, [user, store, role, categories, products, sales]);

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
        setLoading(false);
      }

      setSyncing(true);
      setError(null);

      try {
        const supabase = createClient();

        const { data: membership, error: memberError } = await supabase
          .from("store_members")
          .select(
            "store_id, role, stores(id, name, currency, invite_code, created_at)"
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
          setLoading(false);
          setSyncing(false);
          return;
        }

        const rawStore = Array.isArray(membership.stores)
          ? membership.stores[0]
          : membership.stores;
        const activeStore = rawStore as Store;
        const activeRole = membership.role as StoreMember["role"];

        const [catRes, prodRes, salesRes] = await Promise.all([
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
        ]);

        if (catRes.error) throw catRes.error;
        if (prodRes.error) throw prodRes.error;
        if (salesRes.error) throw salesRes.error;

        const loadedCategories = (catRes.data ?? []) as Category[];
        const loadedProducts = sortProductsEs(
          (prodRes.data ?? []).map((row) =>
            normalizeProductRow(row as Record<string, unknown>)
          )
        );
        const loadedSales = sortSalesDesc(
          (salesRes.data ?? []).map((row) =>
            normalizeSaleRow(row as Record<string, unknown>)
          )
        );

        setStore(activeStore);
        setRole(activeRole);
        setCategories(loadedCategories);
        setProducts(loadedProducts);
        setSales(loadedSales);
      } catch (err) {
        if (cached && cached.userId === currentUser.id) {
          setError(
            "Modo sin internet: mostrando los precios y cuentas guardados en tu celular."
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
            if (oldId) {
              setProducts((prev) => prev.filter((p) => p.id !== oldId));
            }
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
            if (oldId) {
              setSales((prev) => prev.filter((s) => s.id !== oldId));
            }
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

  const recordSale = useCallback(
    async (input: SaleCreateInput): Promise<SaleRecord> => {
      if (!store) throw new Error("No hay una bodega activa.");
      if (input.items.length === 0) {
        throw new Error("La cuenta no tiene productos.");
      }

      const created = await withNetworkRetry(async () => {
        const supabase = createClient();
        const { data, error: saleErr } = await supabase
          .from("sales")
          .insert({
            store_id: store.id,
            customer_name: input.customer_name?.trim() || null,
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
        const exists = prev.some((s) => s.id === created.id);
        const next = exists
          ? prev.map((s) => (s.id === created.id ? created : s))
          : [created, ...prev];
        return sortSalesDesc(next).slice(0, 200);
      });

      return created;
    },
    [store, user?.id]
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

  const createCategory = useCallback(
    async (name: string, icon = "📦"): Promise<Category> => {
      if (!store) throw new Error("No hay una bodega activa.");
      const created = await withNetworkRetry(async () => {
        const supabase = createClient();
        const { data, error: catErr } = await supabase
          .from("categories")
          .insert({
            store_id: store.id,
            name: name.trim(),
            icon,
            sort_order: categories.length + 1,
          })
          .select("*")
          .single();
        if (catErr) throw new Error(catErr.message);
        return data as Category;
      });
      setCategories((prev) => [...prev, created]);
      return created;
    },
    [store, categories.length]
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
      error,
      refreshData,
      createStore,
      joinStoreByCode,
      updateStoreName,
      createProduct,
      createBulkProducts,
      updateProduct,
      deleteProduct,
      recordSale,
      updateSaleDetails,
      deleteSale,
      autoClassifyExistingProducts,
      createCategory,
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
      error,
      refreshData,
      createStore,
      joinStoreByCode,
      updateStoreName,
      createProduct,
      createBulkProducts,
      updateProduct,
      deleteProduct,
      recordSale,
      updateSaleDetails,
      deleteSale,
      autoClassifyExistingProducts,
      createCategory,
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
