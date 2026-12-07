import { getCatalogCounts } from "@/app/_og/catalog-counts";
import { createRouteOgImage, routeOgSize } from "@/app/_og/route-card";

export const alt = "Zenith Companion Enemy Database preview";
export const size = routeOgSize;
export const contentType = "image/png";

export default function Image() {
  const counts = getCatalogCounts();
  return createRouteOgImage({
    accent: "#f87171",
    eyebrow: "Combat Bestiary",
    panelTag: "ENEMIES",
    title: "Enemy Database",
    description:
      "Search IdleMMO enemies by zone location, combat level, stat profiles, loot drop tables, and weather favorability.",
    stats: [`${counts.enemies} enemies`, "Loot drop tables", "Weather effects"],
    highlights: [
      { label: "Bestiary Coverage", value: `${counts.enemies} Enemies`, note: "Overworld & zone mobs" },
      { label: "Combat Intel", value: "Drop Sources", note: "Linked to Item Directory" },
      { label: "Zone Bonuses", value: "Weather Sync", note: "Favored & penalized rolls" },
    ],
  });
}
