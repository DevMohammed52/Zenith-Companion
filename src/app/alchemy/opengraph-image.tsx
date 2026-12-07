import { createRouteOgImage, routeOgSize } from "@/app/_og/route-card";

export const alt = "Zenith Companion Alchemy Profit preview";
export const size = routeOgSize;
export const contentType = "image/png";

export default function Image() {
  return createRouteOgImage({
    accent: "#4ade80",
    eyebrow: "Profit Engine",
    panelTag: "ALCHEMY",
    title: "Alchemy Profit",
    description:
      "Calculate potion and essence crystal profit/hr, market tax, vendor bartering returns, and Alchemy + Speed EXP yields.",
    stats: ["51 recipes", "What-If Loadout", "Queue shopping"],
    highlights: [
      { label: "Recipe Coverage", value: "51 Brews", note: "Potions & Crystals" },
      { label: "Profit Paths", value: "Market | Vendor", note: "Break-even checks" },
      { label: "Buff Simulation", value: "Alchemist & Rig", note: "Conquest + Ascension" },
    ],
  });
}
