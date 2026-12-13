import { getCatalogCounts } from "@/app/_og/catalog-counts";
import { createRouteOgImage, routeOgSize } from "@/app/_og/route-card";

export const alt = "Zenith Companion Guild Database preview";
export const size = routeOgSize;
export const contentType = "image/png";

export default function Image() {
  const counts = getCatalogCounts();
  return createRouteOgImage({
    accent: "#a78bfa",
    title: "Guild Database",
    description: `Browse ${counts.guilds.toLocaleString()} IdleMMO guilds, seasonal ranks, and open slots.`,
  });
}
