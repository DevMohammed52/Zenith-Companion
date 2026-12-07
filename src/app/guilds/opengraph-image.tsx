import { getCatalogCounts } from "@/app/_og/catalog-counts";
import { createRouteOgImage, routeOgSize } from "@/app/_og/route-card";

export const alt = "Zenith Companion Guild Database preview";
export const size = routeOgSize;
export const contentType = "image/png";

export default function Image() {
  const counts = getCatalogCounts();
  return createRouteOgImage({
    accent: "#a78bfa",
    eyebrow: "Guild Registry",
    panelTag: "CONQUEST",
    title: "Guild Database",
    description:
      "Compare seasonal rankings, check roster capacity and open recruitment slots, inspect leadership, and trace Conquest activity.",
    stats: [`${counts.guilds.toLocaleString()} guilds`, "Open slots filter", "Seasonal tiers"],
    highlights: [
      { label: "Tracked Guilds", value: `${counts.guilds.toLocaleString()} Guilds`, note: "Updated regularly" },
      { label: "Recruitment", value: "Open Slots", note: "Filter active rosters" },
      { label: "Territory Control", value: "Conquest", note: "Seasonal zone shares" },
    ],
  });
}
