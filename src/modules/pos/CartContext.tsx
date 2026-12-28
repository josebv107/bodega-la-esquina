"use client";

import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from "react";
import {
  calculateWeightPrice,
  formatWeight,
  getEffectivePricePerKg,
  roundMoney,
} from "@/lib/pricing";
import type { CartItem, Product } from "@/types/database";

const CART_STORAGE_KEY = "bodega_la_esquina_cart_v1";

interface CartContextValue {
  items: CartItem[];
  itemCount: number;
  total: number;
  addUnitProduct: (product: Product, quantity?: number) => void;
  addWeightProduct: (
    product: Product,
    grams: number,
    explicitAmount?: number
  ) => void;
  incrementItem: (lineId: string) => void;
  decrementItem: (lineId: string) => void;
  removeItem: (lineId: string) => void;
  clearCart: () => void;
}

const CartContext = createContext<CartContextValue | null>(null);

export function CartProvider({ children }: { children: React.ReactNode }) {
  const [items, setItems] = useState<CartItem[]>([]);
  const [hydrated, setHydrated] = useState(false);

  useEffect(() => {
    try {
      const raw = localStorage.getItem(CART_STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as CartItem[];
        if (Array.isArray(parsed)) setItems(parsed);
      }
    } catch {
      // Ignore corrupted local cart
    } finally {
      setHydrated(true);
    }
  }, []);

  useEffect(() => {
    if (!hydrated) return;
    try {
      localStorage.setItem(CART_STORAGE_KEY, JSON.stringify(items));
    } catch {
      // Ignore storage quota errors
    }
  }, [items, hydrated]);

  const addUnitProduct = useCallback((product: Product, quantity = 1) => {
    const unitPrice = roundMoney(Number(product.display_price));
    setItems((prev) => {
      const existing = prev.find(
        (item) => item.productId === product.id && item.saleType !== "weight"
      );
      if (existing) {
        const nextQty = existing.quantity + quantity;
        const unitWord = product.sale_type === "pack" ? "paq." : "unid.";
        return prev.map((item) =>
          item.lineId === existing.lineId
            ? {
                ...item,
                quantity: nextQty,
                detailLabel: `${nextQty} ${unitWord} × S/ ${unitPrice.toFixed(2)}`,
                subtotal: roundMoney(nextQty * unitPrice),
              }
            : item
        );
      }

      const unitWord = product.sale_type === "pack" ? "paq." : "unid.";
      const nextItem: CartItem = {
        lineId: `${product.id}-unit`,
        productId: product.id,
        name: product.name,
        brandOrNote: product.brand_or_note,
        saleType: product.sale_type,
        quantity,
        unitPrice,
        detailLabel: `${quantity} ${unitWord} × S/ ${unitPrice.toFixed(2)}`,
        subtotal: roundMoney(quantity * unitPrice),
      };
      return [...prev, nextItem];
    });
  }, []);

  const addWeightProduct = useCallback(
    (product: Product, grams: number, explicitAmount?: number) => {
      const safeGrams = Math.max(1, Math.round(grams));
      const pricePerKg = getEffectivePricePerKg(product);
      const subtotal =
        explicitAmount !== undefined
          ? roundMoney(explicitAmount)
          : calculateWeightPrice(pricePerKg, safeGrams);

      const detailLabel = formatWeight(safeGrams);
      const lineId = `${product.id}-w-${Date.now()}-${Math.random()
        .toString(36)
        .slice(2, 6)}`;

      setItems((prev) => [
        ...prev,
        {
          lineId,
          productId: product.id,
          name: product.name,
          brandOrNote: product.brand_or_note,
          saleType: "weight",
          quantity: 1,
          unitPrice: pricePerKg,
          grams: safeGrams,
          detailLabel,
          subtotal,
        },
      ]);
    },
    []
  );

  const incrementItem = useCallback((lineId: string) => {
    setItems((prev) =>
      prev.map((item) => {
        if (item.lineId !== lineId || item.saleType === "weight") return item;
        const nextQty = item.quantity + 1;
        const unitWord = item.saleType === "pack" ? "paq." : "unid.";
        return {
          ...item,
          quantity: nextQty,
          detailLabel: `${nextQty} ${unitWord} × S/ ${item.unitPrice.toFixed(2)}`,
          subtotal: roundMoney(nextQty * item.unitPrice),
        };
      })
    );
  }, []);

  const decrementItem = useCallback((lineId: string) => {
    setItems((prev) =>
      prev
        .map((item) => {
          if (item.lineId !== lineId || item.saleType === "weight") return item;
          const nextQty = item.quantity - 1;
          if (nextQty <= 0) return null;
          const unitWord = item.saleType === "pack" ? "paq." : "unid.";
          return {
            ...item,
            quantity: nextQty,
            detailLabel: `${nextQty} ${unitWord} × S/ ${item.unitPrice.toFixed(2)}`,
            subtotal: roundMoney(nextQty * item.unitPrice),
          };
        })
        .filter((x): x is CartItem => x !== null)
    );
  }, []);

  const removeItem = useCallback((lineId: string) => {
    setItems((prev) => prev.filter((item) => item.lineId !== lineId));
  }, []);

  const clearCart = useCallback(() => {
    setItems([]);
  }, []);

  const itemCount = useMemo(
    () =>
      items.reduce(
        (acc, item) => acc + (item.saleType === "weight" ? 1 : item.quantity),
        0
      ),
    [items]
  );

  const total = useMemo(
    () => roundMoney(items.reduce((acc, item) => acc + item.subtotal, 0)),
    [items]
  );

  const value = useMemo<CartContextValue>(
    () => ({
      items,
      itemCount,
      total,
      addUnitProduct,
      addWeightProduct,
      incrementItem,
      decrementItem,
      removeItem,
      clearCart,
    }),
    [
      items,
      itemCount,
      total,
      addUnitProduct,
      addWeightProduct,
      incrementItem,
      decrementItem,
      removeItem,
      clearCart,
    ]
  );

  return <CartContext.Provider value={value}>{children}</CartContext.Provider>;
}

export function useCart() {
  const ctx = useContext(CartContext);
  if (!ctx) {
    throw new Error("useCart debe usarse dentro de CartProvider");
  }
  return ctx;
}
