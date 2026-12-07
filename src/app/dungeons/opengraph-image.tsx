import { getCatalogCounts } from "@/app/_og/catalog-counts";
import { createRouteOgImage, routeOgSize } from "@/app/_og/route-card";

export const alt = "Zenith Companion Dungeon Planner preview";
export const size = routeOgSize;
export const contentType = "image/png";

export default function Image() {
  const counts = getCatalogCounts();
  return createRouteOgImage({
    accent: "#f87171",
    eyebrow: "Loot & Shards",
    panelTag: "DROP EV",
    title: "Dungeon Planner",
    description:
      "Calculate net profit per dungeon run, shard conversion value, key costs, Magic Find scaling, and profile level readiness.",
    stats: [`${counts.dungeons} dungeons`, "Shard valuation", "Readiness check"],
    highlights: [
      { label: "Dungeon Index", value: `${counts.dungeons} Dungeons`, note: "Full monster & drop tables" },
      { label: "Valuation Modes", value: "Safe EV Controls", note: "Vendor, Manual & Exclude" },
      { label: "Run Limits", value: "Idle Action Caps", note: "Housing & MF integrated" },
    ],
  });
}
