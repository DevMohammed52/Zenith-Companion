import { getCatalogCounts } from "@/app/_og/catalog-counts";
import { createRouteOgImage, routeOgSize } from "@/app/_og/route-card";

export const alt = "Zenith Companion World Bosses tracker preview";
export const size = routeOgSize;
export const contentType = "image/png";

export default function Image() {
  const counts = getCatalogCounts();
  return createRouteOgImage({
    accent: "#f87171",
    eyebrow: "World Bosses",
    panelTag: "LIVE RADAR",
    title: "Boss Planner",
    description:
      "Track live IdleMMO world boss respawn countdowns, market-weighted loot expectations, teleport choices, and fight circuits.",
    stats: [`${counts.worldBosses} World Bosses`, "Routine planner", "Magic Find EV"],
    highlights: [
      { label: "Spawn Tracking", value: "Live Timers", note: "Active, Ready & Respawning" },
      { label: "Circuit Routing", value: "Teleport Math", note: "Stamina vs gold travel" },
      { label: "Loot Value", value: "MF Scaled", note: "Synced with Magic Find" },
    ],
  });
}
