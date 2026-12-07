import { getCatalogCounts } from "@/app/_og/catalog-counts";
import { createRouteOgImage, routeOgSize } from "@/app/_og/route-card";

export const alt = "Zenith Companion Item Directory preview";
export const size = routeOgSize;
export const contentType = "image/png";

export default function Image() {
  const counts = getCatalogCounts();
  return createRouteOgImage({
    accent: "#38bdf8",
    eyebrow: "Items & Market Data",
    panelTag: "DATABASE",
    title: "Item Directory",
    description:
      "Search equipment, materials, potions, and recipes with live market values, drop sources, and crafting costs.",
    stats: [`${counts.items.toLocaleString()} items`, "Spike protection", "Source links"],
    highlights: [
      { label: "Indexed Catalog", value: `${counts.items.toLocaleString()} Items`, note: "All 41 IdleMMO types" },
      { label: "Price Safety", value: "3-Day Median", note: "Outlier spike filtering" },
      { label: "Relational Graph", value: "Drop & Recipe", note: "Used-by & loot sources" },
    ],
  });
}
