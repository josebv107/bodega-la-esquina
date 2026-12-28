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
import { createClient, isSupabaseConfigured } from "@/lib/supabase/client";
import { calculatePricePerKg, saleTypeFromDisplayUnit } from "@/lib/pricing";
import type {
  Category,
  Product,
  ProductInput,
  Store,
  StoreMember,
} from "@/types/database";

const CACHE_KEY = "bodega_la_esquina_cache_v1";

interface CachedSnapshot {
  store: Store;
  role: StoreMember["role"];
  categories: Category[];
  products: Product[];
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
  error: string | null;
  refreshData: () => Promise<void>;
  createStore: (name: string, withSamples: boolean) => Promise<void>;
  joinStoreByCode: (inviteCode: string) => Promise<void>;
  updateStoreName: (name: string) => Promise<void>;
  createProduct: (input: ProductInput) => Promise<Product>;
  updateProduct: (id: string, input: ProductInput) => Promise<Product>;
  deleteProduct: (id: string) => Promise<void>;
  createCategory: (name: string, icon?: string) => Promise<Category>;
  signOut: () => Promise<void>;
}

const StoreContext = createContext<StoreContextValue | null>(null);

function normalizeProductRow(row: Record<string, unknown>): Product {
  return {
    id: String(row.id),
    store_id: String(row.store_id),
    category_id: row.category_id ? String(row.category_id) : null,
    name: String(row.name),
    brand_or_note: row.brand_or_note ? String(row.brand_or_note) : null,
    sale_type: row.sale_type as Product["sale_type"],
    display_unit: row.display_unit as Product["display_unit"],
    display_price: Number(row.display_price),
    price_per_kg: row.price_per_kg !== null && row.price_per_kg !== undefined
      ? Number(row.price_per_kg)
      : null,
    barcode: row.barcode ? String(row.barcode) : null,
    image_url: row.image_url ? String(row.image_url) : null,
    is_active: Boolean(row.is_active),
    created_at: String(row.created_at),
    updated_at: String(row.updated_at),
    updated_by: row.updated_by ? String(row.updated_by) : null,
  };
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

  const loadStoreForUser = useCallback(async (currentUser: User | null) => {
    if (!configured) {
      setLoading(false);
      return;
    }

    if (!currentUser) {
      setStore(null);
      setRole(null);
      setCategories([]);
      setProducts([]);
      setError(null);
      setLoading(false);
      return;
    }

    setSyncing(true);
    setError(null);

    try {
      const supabase = createClient();

      const { data: membership, error: memberError } = await supabase
        .from("store_members")
        .select("store_id, role, stores(id, name, currency, invite_code, created_at)")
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
        setLoading(false);
        setSyncing(false);
        return;
      }

      const rawStore = Array.isArray(membership.stores)
        ? membership.stores[0]
        : membership.stores;
      const activeStore = rawStore as Store;
      const activeRole = membership.role as StoreMember["role"];

      const [catRes, prodRes] = await Promise.all([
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
      ]);

      if (catRes.error) throw catRes.error;
      if (prodRes.error) throw prodRes.error;

      const loadedCategories = (catRes.data ?? []) as Category[];
      const loadedProducts = (prodRes.data ?? []).map((row) =>
        normalizeProductRow(row as Record<string, unknown>)
      );

      setStore(activeStore);
      setRole(activeRole);
      setCategories(loadedCategories);
      setProducts(loadedProducts);

      saveCache({
        store: activeStore,
        role: activeRole,
        categories: loadedCategories,
        products: loadedProducts,
        savedAt: new Date().toISOString(),
      });
    } catch (err) {
      const cached = readCache();
      if (cached) {
        setStore(cached.store);
        setRole(cached.role);
        setCategories(cached.categories);
        setProducts(cached.products);
        setError("Sin conexión: mostrando precios guardados en tu teléfono.");
      } else {
        setError(
          err instanceof Error
            ? err.message
            : "No se pudieron cargar los datos de la bodega."
        );
      }
    } finally {
      setLoading(false);
      setSyncing(false);
    }
  }, [configured]);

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
        setUser(data.user ?? null);
        return loadStoreForUser(data.user ?? null);
      })
      .catch(() => {
        if (!mounted) return;
        const cached = readCache();
        if (cached) {
          setStore(cached.store);
          setRole(cached.role);
          setCategories(cached.categories);
          setProducts(cached.products);
        }
        setLoading(false);
      });

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, session) => {
      const nextUser = session?.user ?? null;
      setUser(nextUser);
      void loadStoreForUser(nextUser);
    });

    return () => {
      mounted = false;
      subscription.unsubscribe();
    };
  }, [configured, loadStoreForUser]);

  // Suscripción en tiempo real para sincronizar entre celulares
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
        () => {
          void loadStoreForUser(user);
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
        () => {
          void loadStoreForUser(user);
        }
      )
      .subscribe();

    return () => {
      void supabase.removeChannel(channel);
    };
  }, [configured, store?.id, user, loadStoreForUser]);

  const refreshData = useCallback(async () => {
    await loadStoreForUser(user);
  }, [loadStoreForUser, user]);

  const createStore = useCallback(
    async (name: string, withSamples: boolean) => {
      const supabase = createClient();
      const { error: rpcError } = await supabase.rpc(
        "create_store_with_defaults",
        {
          p_name: name.trim() || "Bodega La Esquina",
          p_with_samples: withSamples,
        }
      );
      if (rpcError) throw new Error(rpcError.message);
      await loadStoreForUser(user);
    },
    [loadStoreForUser, user]
  );

  const joinStoreByCode = useCallback(
    async (inviteCode: string) => {
      const supabase = createClient();
      const { error: rpcError } = await supabase.rpc(
        "join_store_by_invite_code",
        {
          p_invite_code: inviteCode.trim(),
        }
      );
      if (rpcError) throw new Error(rpcError.message);
      await loadStoreForUser(user);
    },
    [loadStoreForUser, user]
  );

  const updateStoreName = useCallback(
    async (name: string) => {
      if (!store) return;
      const supabase = createClient();
      const clean = name.trim();
      if (!clean) throw new Error("El nombre no puede estar vacío.");
      const { error: updateErr } = await supabase
        .from("stores")
        .update({ name: clean })
        .eq("id", store.id);
      if (updateErr) throw new Error(updateErr.message);
      setStore((prev) => (prev ? { ...prev, name: clean } : prev));
    },
    [store]
  );

  const createProduct = useCallback(
    async (input: ProductInput): Promise<Product> => {
      if (!store) throw new Error("No hay una bodega activa.");
      const supabase = createClient();

      const saleType = saleTypeFromDisplayUnit(input.display_unit);
      const pricePerKg = calculatePricePerKg(
        input.display_price,
        input.display_unit
      );

      const { data, error: insertErr } = await supabase
        .from("products")
        .insert({
          store_id: store.id,
          category_id: input.category_id || null,
          name: input.name.trim(),
          brand_or_note: input.brand_or_note?.trim() || null,
          sale_type: saleType,
          display_unit: input.display_unit,
          display_price: input.display_price,
          price_per_kg: pricePerKg,
          barcode: input.barcode?.trim() || null,
        })
        .select("*")
        .single();

      if (insertErr) throw new Error(insertErr.message);
      const created = normalizeProductRow(data as Record<string, unknown>);
      setProducts((prev) =>
        [...prev, created].sort((a, b) => a.name.localeCompare(b.name, "es"))
      );
      return created;
    },
    [store]
  );

  const updateProduct = useCallback(
    async (id: string, input: ProductInput): Promise<Product> => {
      if (!store) throw new Error("No hay una bodega activa.");
      const supabase = createClient();

      const saleType = saleTypeFromDisplayUnit(input.display_unit);
      const pricePerKg = calculatePricePerKg(
        input.display_price,
        input.display_unit
      );

      const { data, error: updateErr } = await supabase
        .from("products")
        .update({
          category_id: input.category_id || null,
          name: input.name.trim(),
          brand_or_note: input.brand_or_note?.trim() || null,
          sale_type: saleType,
          display_unit: input.display_unit,
          display_price: input.display_price,
          price_per_kg: pricePerKg,
          barcode: input.barcode?.trim() || null,
        })
        .eq("id", id)
        .eq("store_id", store.id)
        .select("*")
        .single();

      if (updateErr) throw new Error(updateErr.message);
      const updated = normalizeProductRow(data as Record<string, unknown>);
      setProducts((prev) =>
        prev
          .map((p) => (p.id === id ? updated : p))
          .sort((a, b) => a.name.localeCompare(b.name, "es"))
      );
      return updated;
    },
    [store]
  );

  const deleteProduct = useCallback(
    async (id: string) => {
      if (!store) throw new Error("No hay una bodega activa.");
      const supabase = createClient();
      const { error: delErr } = await supabase
        .from("products")
        .update({ is_active: false })
        .eq("id", id)
        .eq("store_id", store.id);
      if (delErr) throw new Error(delErr.message);
      setProducts((prev) => prev.filter((p) => p.id !== id));
    },
    [store]
  );

  const createCategory = useCallback(
    async (name: string, icon = "📦"): Promise<Category> => {
      if (!store) throw new Error("No hay una bodega activa.");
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
      const created = data as Category;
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
      error,
      refreshData,
      createStore,
      joinStoreByCode,
      updateStoreName,
      createProduct,
      updateProduct,
      deleteProduct,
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
      error,
      refreshData,
      createStore,
      joinStoreByCode,
      updateStoreName,
      createProduct,
      updateProduct,
      deleteProduct,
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
