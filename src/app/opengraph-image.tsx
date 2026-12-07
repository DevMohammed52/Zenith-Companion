import { getCatalogCounts } from "@/app/_og/catalog-counts";
import { createRouteOgImage, routeOgSize } from "@/app/_og/route-card";

export const alt = "Zenith Companion — IdleMMO Market & Character Tools";
export const size = routeOgSize;
export const contentType = "image/png";

export default function Image() {
  const counts = getCatalogCounts();
  return createRouteOgImage({
    accent: "#38bdf8",
    eyebrow: "IdleMMO Toolkit",
    panelTag: "COMMAND CENTER",
    title: "Zenith Companion",
    description:
      "Live market prices, skilling and alchemy profit calculators, best-in-slot gear, dungeon EV, and boss timers.",
    stats: [`${counts.items.toLocaleString()} items indexed`, "Profile-aware math", "Hourly market sync"],
    highlights: [
      { label: "Item Registry", value: `${counts.items.toLocaleString()} Items`, note: "Market & vendor prices" },
      { label: "Dungeons & BiS", value: `${counts.dungeons} Dungeons`, note: "EV, shards & tier scaling" },
      { label: "Guild & Pet Data", value: `${counts.guilds.toLocaleString()} Guilds`, note: `${counts.pets} pets tracked` },
    ],
  });
}
