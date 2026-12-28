import React from "react";
import {
  Apple,
  Cookie,
  Croissant,
  CupSoda,
  Milk,
  Package,
  SprayCan,
  Wheat,
} from "lucide-react";
import { normalizeSearch } from "@/lib/pricing";

interface CategoryIconProps {
  name?: string | null;
  className?: string;
}

/**
 * Renderiza íconos SVG vectoriales limpios en lugar de emojis para cada categoría.
 */
export function CategoryIcon({
  name,
  className = "h-4 w-4",
}: CategoryIconProps) {
  const norm = normalizeSearch(name ?? "");

  if (norm.includes("bebida")) {
    return <CupSoda className={className} aria-hidden />;
  }
  if (norm.includes("verdura") || norm.includes("fruta")) {
    return <Apple className={className} aria-hidden />;
  }
  if (norm.includes("limpieza")) {
    return <SprayCan className={className} aria-hidden />;
  }
  if (norm.includes("embutido") || norm.includes("lacteo")) {
    return <Milk className={className} aria-hidden />;
  }
  if (norm.includes("golosina")) {
    return <Cookie className={className} aria-hidden />;
  }
  if (norm.includes("panaderia")) {
    return <Croissant className={className} aria-hidden />;
  }
  if (norm.includes("abarrote")) {
    return <Wheat className={className} aria-hidden />;
  }

  return <Package className={className} aria-hidden />;
}
