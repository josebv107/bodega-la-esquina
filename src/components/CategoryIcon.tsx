import React from "react";
import {
  Apple,
  Baby,
  Cookie,
  Croissant,
  CupSoda,
  IceCreamCone,
  Milk,
  Package,
  PawPrint,
  Pencil,
  Pill,
  Sparkles,
  SprayCan,
  Wheat,
  Wine,
} from "lucide-react";
import { normalizeSearch } from "@/lib/pricing";

export interface CategoryIconOption {
  key: string;
  label: string;
}

export const CATEGORY_ICON_OPTIONS: CategoryIconOption[] = [
  { key: "wheat", label: "Abarrotes" },
  { key: "cup", label: "Bebidas" },
  { key: "milk", label: "Lácteos" },
  { key: "cookie", label: "Golosinas" },
  { key: "spray", label: "Limpieza" },
  { key: "sparkles", label: "Cuidado" },
  { key: "paw", label: "Mascotas" },
  { key: "apple", label: "Frutas" },
  { key: "croissant", label: "Panadería" },
  { key: "icecream", label: "Helados" },
  { key: "baby", label: "Bebés" },
  { key: "pill", label: "Farmacia" },
  { key: "pencil", label: "Librería" },
  { key: "wine", label: "Licores" },
  { key: "package", label: "General" },
];

interface CategoryIconProps {
  name?: string | null;
  icon?: string | null;
  className?: string;
}

function renderByKey(key: string, className: string) {
  switch (key) {
    case "wheat":
      return <Wheat className={className} aria-hidden />;
    case "cup":
      return <CupSoda className={className} aria-hidden />;
    case "milk":
      return <Milk className={className} aria-hidden />;
    case "cookie":
      return <Cookie className={className} aria-hidden />;
    case "spray":
      return <SprayCan className={className} aria-hidden />;
    case "sparkles":
      return <Sparkles className={className} aria-hidden />;
    case "paw":
      return <PawPrint className={className} aria-hidden />;
    case "apple":
      return <Apple className={className} aria-hidden />;
    case "croissant":
      return <Croissant className={className} aria-hidden />;
    case "icecream":
      return <IceCreamCone className={className} aria-hidden />;
    case "baby":
      return <Baby className={className} aria-hidden />;
    case "pill":
      return <Pill className={className} aria-hidden />;
    case "pencil":
      return <Pencil className={className} aria-hidden />;
    case "wine":
      return <Wine className={className} aria-hidden />;
    case "package":
      return <Package className={className} aria-hidden />;
    default:
      return null;
  }
}

/**
 * Renderiza íconos SVG vectoriales limpios por clave explícita o nombre de categoría.
 */
export function CategoryIcon({
  name,
  icon,
  className = "h-4 w-4",
}: CategoryIconProps) {
  const iconKey = (icon ?? "").trim().toLowerCase();
  if (iconKey) {
    const direct = renderByKey(iconKey, className);
    if (direct) return direct;
  }

  const norm = normalizeSearch(name ?? "");

  if (norm.includes("mascota") || norm.includes("perro") || norm.includes("gato")) {
    return <PawPrint className={className} aria-hidden />;
  }
  if (
    norm.includes("cuidado") ||
    norm.includes("personal") ||
    norm.includes("higiene") ||
    norm.includes("belleza")
  ) {
    return <Sparkles className={className} aria-hidden />;
  }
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
  if (norm.includes("golosina") || norm.includes("snack")) {
    return <Cookie className={className} aria-hidden />;
  }
  if (norm.includes("panaderia")) {
    return <Croissant className={className} aria-hidden />;
  }
  if (norm.includes("abarrote")) {
    return <Wheat className={className} aria-hidden />;
  }
  if (norm.includes("helado")) {
    return <IceCreamCone className={className} aria-hidden />;
  }
  if (norm.includes("bebe")) {
    return <Baby className={className} aria-hidden />;
  }
  if (norm.includes("farmacia") || norm.includes("medic")) {
    return <Pill className={className} aria-hidden />;
  }
  if (norm.includes("util") || norm.includes("libreria")) {
    return <Pencil className={className} aria-hidden />;
  }
  if (norm.includes("licor") || norm.includes("cerveza")) {
    return <Wine className={className} aria-hidden />;
  }

  return <Package className={className} aria-hidden />;
}
