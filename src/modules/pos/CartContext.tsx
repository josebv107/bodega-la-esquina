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
import type { CartItem, PriceTier, Product } from "@/types/database";

const CART_STORAGE_KEY = "bodega_la_esquina_cart_v2";

interface CartContextValue {
  items: CartItem[];
  itemCount: number;
  total: number;
  addUnitProduct: (product: Product, quantity?: number) => void;
  addTierProduct: (product: Product, tier: PriceTier) => void;
  addWeightProduct: (
    product: Product,
    grams: number,
    explicitAmount?: number
  ) => void;
  addCustomLine: (label: string, amount: number) => void;
  setLineMissingBottles: (lineId: string, missingCount: number) => void;
  overrideLineSubtotal: (lineId: string, newSubtotal: number) => void;
  resetLineSubtotal: (lineId: string) => void;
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
    const depositUnit =
      product.bottle_deposit && product.bottle_deposit > 0
        ? roundMoney(Number(product.bottle_deposit))
        : undefined;

    setItems((prev) => {
      const existing = prev.find(
        (item) =>
          item.lineId === `${product.id}-unit` &&
          (item.saleType === "unit" || item.saleType === "pack")
      );
      if (existing) {
        const nextQty = existing.quantity + quantity;
        const unitWord = product.sale_type === "pack" ? "paq." : "unid.";
        const effectiveDeposit = existing.bottleDepositUnit ?? depositUnit;
        const missing = Math.min(existing.missingBottles ?? 0, nextQty);
        const depositExtra =
          effectiveDeposit && missing > 0
            ? roundMoney(missing * effectiveDeposit)
            : 0;
        const normalSubtotal = roundMoney(nextQty * unitPrice + depositExtra);
        const depositNote =
          missing > 0 && effectiveDeposit
            ? ` + ${missing} env. (S/ ${depositExtra.toFixed(2)})`
            : "";
        return prev.map((item) =>
          item.lineId === existing.lineId
            ? {
                ...item,
                quantity: nextQty,
                bottleDepositUnit: effectiveDeposit,
                missingBottles: missing,
                detailLabel: `${nextQty} ${unitWord} × S/ ${unitPrice.toFixed(2)}${depositNote}`,
                originalSubtotal: undefined,
                subtotal: normalSubtotal,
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
        bottleDepositUnit: depositUnit,
        missingBottles: 0,
        detailLabel: `${quantity} ${unitWord} × S/ ${unitPrice.toFixed(2)}`,
        subtotal: roundMoney(quantity * unitPrice),
      };
      return [...prev, nextItem];
    });
  }, []);

  const addTierProduct = useCallback((product: Product, tier: PriceTier) => {
    const tierPrice = roundMoney(Number(tier.price));
    const lineId = `${product.id}-tier-${tier.id}`;

    setItems((prev) => {
      const existing = prev.find((item) => item.lineId === lineId);
      if (existing) {
        const nextQty = existing.quantity + 1;
        return prev.map((item) =>
          item.lineId === lineId
            ? {
                ...item,
                quantity: nextQty,
                detailLabel:
                  nextQty === 1
                    ? `Oferta: ${tier.label}`
                    : `${nextQty} × (${tier.label} · S/ ${tierPrice.toFixed(2)})`,
                originalSubtotal: undefined,
                subtotal: roundMoney(nextQty * tierPrice),
              }
            : item
        );
      }

      return [
        ...prev,
        {
          lineId,
          productId: product.id,
          name: `${product.name} (${tier.label})`,
          brandOrNote: product.brand_or_note,
          saleType: "tier",
          quantity: 1,
          unitPrice: tierPrice,
          detailLabel: `Oferta: ${tier.label}`,
          subtotal: tierPrice,
        },
      ];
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

  const addCustomLine = useCallback((label: string, amount: number) => {
    const cleanAmount = roundMoney(amount);
    if (!Number.isFinite(cleanAmount) || cleanAmount === 0) return;

    const lineId = `custom-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    setItems((prev) => [
      ...prev,
      {
        lineId,
        productId: "custom",
        name: label.trim() || (cleanAmount < 0 ? "Descuento / Rebaja" : "Monto suelto"),
        brandOrNote: null,
        saleType: "custom",
        quantity: 1,
        unitPrice: cleanAmount,
        detailLabel:
          cleanAmount < 0 ? "Rebaja solo en esta cuenta" : "Monto libre",
        subtotal: cleanAmount,
      },
    ]);
  }, []);

  const setLineMissingBottles = useCallback(
    (lineId: string, missingCount: number) => {
      setItems((prev) =>
        prev.map((item) => {
          if (item.lineId !== lineId || !item.bottleDepositUnit) return item;
          const clamped = Math.max(
            0,
            Math.min(item.quantity, Math.round(missingCount))
          );
          const depositExtra = roundMoney(clamped * item.bottleDepositUnit);
          const baseTotal = roundMoney(item.quantity * item.unitPrice);
          const unitWord = item.saleType === "pack" ? "paq." : "unid.";
          const depositNote =
            clamped > 0
              ? ` + ${clamped} env. (S/ ${depositExtra.toFixed(2)})`
              : "";
          return {
            ...item,
            missingBottles: clamped,
            detailLabel: `${item.quantity} ${unitWord} × S/ ${item.unitPrice.toFixed(2)}${depositNote}`,
            originalSubtotal: undefined,
            subtotal: roundMoney(baseTotal + depositExtra),
          };
        })
      );
    },
    []
  );

  const overrideLineSubtotal = useCallback(
    (lineId: string, newSubtotal: number) => {
      const clean = roundMoney(Math.max(0, newSubtotal));
      setItems((prev) =>
        prev.map((item) => {
          if (item.lineId !== lineId) return item;
          const baseOriginal = item.originalSubtotal ?? item.subtotal;
          if (clean === baseOriginal) {
            return {
              ...item,
              originalSubtotal: undefined,
              subtotal: baseOriginal,
            };
          }
          return {
            ...item,
            originalSubtotal: baseOriginal,
            subtotal: clean,
          };
        })
      );
    },
    []
  );

  const resetLineSubtotal = useCallback((lineId: string) => {
    setItems((prev) =>
      prev.map((item) => {
        if (item.lineId !== lineId || item.originalSubtotal === undefined) {
          return item;
        }
        return {
          ...item,
          subtotal: item.originalSubtotal,
          originalSubtotal: undefined,
        };
      })
    );
  }, []);

  const incrementItem = useCallback((lineId: string) => {
    setItems((prev) =>
      prev.map((item) => {
        if (
          item.lineId !== lineId ||
          item.saleType === "weight" ||
          item.saleType === "custom"
        ) {
          return item;
        }
        const nextQty = item.quantity + 1;
        if (item.saleType === "tier") {
          return {
            ...item,
            quantity: nextQty,
            detailLabel: `${nextQty} × S/ ${item.unitPrice.toFixed(2)}`,
            originalSubtotal: undefined,
            subtotal: roundMoney(nextQty * item.unitPrice),
          };
        }
        const unitWord = item.saleType === "pack" ? "paq." : "unid.";
        const missing = item.missingBottles ?? 0;
        const depositExtra =
          item.bottleDepositUnit && missing > 0
            ? roundMoney(missing * item.bottleDepositUnit)
            : 0;
        const depositNote =
          missing > 0 && item.bottleDepositUnit
            ? ` + ${missing} env. (S/ ${depositExtra.toFixed(2)})`
            : "";
        return {
          ...item,
          quantity: nextQty,
          detailLabel: `${nextQty} ${unitWord} × S/ ${item.unitPrice.toFixed(2)}${depositNote}`,
          originalSubtotal: undefined,
          subtotal: roundMoney(nextQty * item.unitPrice + depositExtra),
        };
      })
    );
  }, []);

  const decrementItem = useCallback((lineId: string) => {
    setItems((prev) =>
      prev
        .map((item) => {
          if (
            item.lineId !== lineId ||
            item.saleType === "weight" ||
            item.saleType === "custom"
          ) {
            return item;
          }
          const nextQty = item.quantity - 1;
          if (nextQty <= 0) return null;
          if (item.saleType === "tier") {
            return {
              ...item,
              quantity: nextQty,
              detailLabel:
                nextQty === 1
                  ? "Oferta especial"
                  : `${nextQty} × S/ ${item.unitPrice.toFixed(2)}`,
              originalSubtotal: undefined,
              subtotal: roundMoney(nextQty * item.unitPrice),
            };
          }
          const unitWord = item.saleType === "pack" ? "paq." : "unid.";
          const missing = Math.min(item.missingBottles ?? 0, nextQty);
          const depositExtra =
            item.bottleDepositUnit && missing > 0
              ? roundMoney(missing * item.bottleDepositUnit)
              : 0;
          const depositNote =
            missing > 0 && item.bottleDepositUnit
              ? ` + ${missing} env. (S/ ${depositExtra.toFixed(2)})`
              : "";
          return {
            ...item,
            quantity: nextQty,
            missingBottles: missing,
            detailLabel: `${nextQty} ${unitWord} × S/ ${item.unitPrice.toFixed(2)}${depositNote}`,
            originalSubtotal: undefined,
            subtotal: roundMoney(nextQty * item.unitPrice + depositExtra),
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
      items.reduce((acc, item) => {
        if (item.saleType === "custom" && item.subtotal < 0) return acc;
        return acc + (item.saleType === "weight" ? 1 : item.quantity);
      }, 0),
    [items]
  );

  const total = useMemo(
    () =>
      Math.max(
        0,
        roundMoney(items.reduce((acc, item) => acc + item.subtotal, 0))
      ),
    [items]
  );

  const value = useMemo<CartContextValue>(
    () => ({
      items,
      itemCount,
      total,
      addUnitProduct,
      addTierProduct,
      addWeightProduct,
      addCustomLine,
      setLineMissingBottles,
      overrideLineSubtotal,
      resetLineSubtotal,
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
      addTierProduct,
      addWeightProduct,
      addCustomLine,
      setLineMissingBottles,
      overrideLineSubtotal,
      resetLineSubtotal,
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
