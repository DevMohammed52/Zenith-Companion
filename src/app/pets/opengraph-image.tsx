import { getCatalogCounts } from "@/app/_og/catalog-counts";
import { createRouteOgImage, routeOgSize } from "@/app/_og/route-card";

export const alt = "Zenith Companion Pet Database preview";
export const size = routeOgSize;
export const contentType = "image/png";

export default function Image() {
  const counts = getCatalogCounts();
  return createRouteOgImage({
    accent: "#22c55e",
    title: "Pet Database",
    description: `Stat scaling, evolution tiers, and prices across ${counts.pets} pets.`,
  });
}
