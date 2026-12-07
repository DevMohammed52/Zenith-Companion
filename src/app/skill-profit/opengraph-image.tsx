import { createRouteOgImage, routeOgSize } from "@/app/_og/route-card";

export const alt = "Zenith Companion Skill Profit Planner preview";
export const size = routeOgSize;
export const contentType = "image/png";

export default function Image() {
  return createRouteOgImage({
    accent: "#4ade80",
    eyebrow: "Profit Engine",
    panelTag: "GOLD / HR",
    title: "Skill Profit",
    description:
      "Compare gathering, refining, and crafting gold/hr with live market prices, bartering bonuses, tools, and profile defaults.",
    stats: ["Market vs vendor", "Liquidity filters", "Profile boosts"],
    highlights: [
      { label: "Rate Views", value: "Hourly & Session", note: "Includes active idle caps" },
      { label: "Market Integrity", value: "Tax & Liquidity", note: "12% Member / 15% Free" },
      { label: "Loadout Sync", value: "Class & Tools", note: "Conquest + Bartering" },
    ],
  });
}
