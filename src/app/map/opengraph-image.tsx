import { createRouteOgImage, routeOgSize } from "@/app/_og/route-card";

export const alt = "Zenith Companion World Map preview";
export const size = routeOgSize;
export const contentType = "image/png";

export default function Image() {
  return createRouteOgImage({
    accent: "#38bdf8",
    eyebrow: "Solaris Isle Atlas",
    panelTag: "WORLD MAP",
    title: "World Map",
    description:
      "Explore Solaris Isle regions, level requirements, active zone weather buffs, Conquest control, enemies, and gathering sources.",
    stats: ["10 World Zones", "Weather overlays", "Enemy & loot links"],
    highlights: [
      { label: "Region Dossiers", value: "Solaris Isle", note: "Level caps & travel fees" },
      { label: "Live Context", value: "Weather & Control", note: "Synced with Forecast" },
      { label: "Resource Mapping", value: "Drops & Nodes", note: "Gatherable & mob loot" },
    ],
  });
}
