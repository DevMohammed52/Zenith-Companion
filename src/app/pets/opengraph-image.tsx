import { getCatalogCounts } from "@/app/_og/catalog-counts";
import { createRouteOgImage, routeOgSize } from "@/app/_og/route-card";

export const alt = "Zenith Companion Pet Database preview";
export const size = routeOgSize;
export const contentType = "image/png";

export default function Image() {
  const counts = getCatalogCounts();
  return createRouteOgImage({
    accent: "#22c55e",
    eyebrow: "Companion Bestiary",
    panelTag: "PET DATA",
    title: "Pet Database",
    description:
      "Search IdleMMO pet stats, two-tier evolution scaling, Pet Mastery multipliers, drop sources, and live exchange prices.",
    stats: [`${counts.pets} species`, "Evolution curves", "Side-by-side compare"],
    highlights: [
      { label: "Pet Species", value: `${counts.pets} Tracked`, note: "Stats & rarities" },
      { label: "Stat Curves", value: "Two-Tier Growth", note: "Lv 1 to 100 scaling" },
      { label: "Collection Tools", value: "Owned & Compare", note: "Synced with Mastery" },
    ],
  });
}
