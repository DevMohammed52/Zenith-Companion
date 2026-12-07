import { getCatalogCounts } from "@/app/_og/catalog-counts";
import { createRouteOgImage, routeOgSize } from "@/app/_og/route-card";

export const alt = "Zenith Companion Owned Pets tracker preview";
export const size = routeOgSize;
export const contentType = "image/png";

export default function Image() {
  const counts = getCatalogCounts();
  return createRouteOgImage({
    accent: "#22c55e",
    eyebrow: "Pet Collection",
    panelTag: "OWNED PETS",
    title: "Owned Pets",
    description:
      "Manage imported and owned IdleMMO pets locally, inspect stat rolls, track rarities, and spot missing species.",
    stats: [`${counts.pets} total species`, "Synced rosters", "Stat roll checks"],
    highlights: [
      { label: "Roster Tracking", value: "Profile-Synced", note: "Imported & manual pets" },
      { label: "Rarity Breakdown", value: "Standard–Unique", note: "Track equipped bonuses" },
      { label: "Collection Gaps", value: "Completion Check", note: "Compare against catalog" },
    ],
  });
}
