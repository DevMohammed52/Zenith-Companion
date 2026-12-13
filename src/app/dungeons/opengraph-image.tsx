import { getCatalogCounts } from "@/app/_og/catalog-counts";
import { createRouteOgImage, routeOgSize } from "@/app/_og/route-card";

export const alt = "Zenith Companion Dungeon Planner preview";
export const size = routeOgSize;
export const contentType = "image/png";

export default function Image() {
  const counts = getCatalogCounts();
  return createRouteOgImage({
    accent: "#f87171",
    title: "Dungeon Planner",
    description: `Key costs, shard returns, and net run EV across ${counts.dungeons} dungeons.`,
  });
}
