import { getCatalogCounts } from "@/app/_og/catalog-counts";
import { createRouteOgImage, routeOgSize } from "@/app/_og/route-card";

export const alt = "Zenith Companion Pet Comparison tool preview";
export const size = routeOgSize;
export const contentType = "image/png";

export default function Image() {
  const counts = getCatalogCounts();
  return createRouteOgImage({
    accent: "#22c55e",
    eyebrow: "Companion Comparison",
    panelTag: "COMPARE PETS",
    title: "Pet Comparison",
    description:
      "Compare IdleMMO pet stats, combat scaling, evolution tiers, Mastery bonuses, and exchange values side by side.",
    stats: [`${counts.pets} species`, "Lv 1 to 100 scaling", "Mastery multiplier"],
    highlights: [
      { label: "Side-by-Side", value: "Combat Stats", note: "AP, Prot, Agi, Acc & Crit" },
      { label: "Growth Curves", value: "Lv 1–100", note: "Supports Evo I & Evo II" },
      { label: "Value Check", value: "Market Exchange", note: "Live purchase comparison" },
    ],
  });
}
