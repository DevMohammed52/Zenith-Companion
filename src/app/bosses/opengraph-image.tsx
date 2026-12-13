import { getCatalogCounts } from "@/app/_og/catalog-counts";
import { createRouteOgImage, routeOgSize } from "@/app/_og/route-card";

export const alt = "Zenith Companion World Bosses tracker preview";
export const size = routeOgSize;
export const contentType = "image/png";

export default function Image() {
  const counts = getCatalogCounts();
  return createRouteOgImage({
    accent: "#f87171",
    title: "Boss Planner",
    description: `Live respawn timers, teleport costs, and expected loot for ${counts.worldBosses} world bosses.`,
  });
}
