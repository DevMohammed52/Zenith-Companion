import { getCatalogCounts } from "@/app/_og/catalog-counts";
import { createRouteOgImage, routeOgSize } from "@/app/_og/route-card";

export const alt = "Zenith Companion Item Directory preview";
export const size = routeOgSize;
export const contentType = "image/png";

export default function Image() {
  const counts = getCatalogCounts();
  return createRouteOgImage({
    accent: "#38bdf8",
    title: "Item Directory",
    description: `Prices, drop sources, and recipe trees across ${counts.items.toLocaleString()} items.`,
  });
}
