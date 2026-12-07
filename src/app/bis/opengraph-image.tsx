import { createRouteOgImage, routeOgSize } from "@/app/_og/route-card";

export const alt = "Zenith Companion Best-in-Slot Gear preview";
export const size = routeOgSize;
export const contentType = "image/png";

export default function Image() {
  return createRouteOgImage({
    accent: "#38bdf8",
    eyebrow: "Combat Gear",
    panelTag: "306 ITEMS",
    title: "Best-in-Slot Gear",
    description:
      "Compare weapons, offhands, and armor across T1 Base, Optimal Tier, and Max Tier with Crit %, Crit Dmg, and gold/stat value.",
    stats: ["9 gear slots", "Tier scaling", "Upgrade planner"],
    highlights: [
      { label: "Combat Catalog", value: "306 Items", note: "Includes forged sets" },
      { label: "Dual & Hybrid", value: "All 9 Slots", note: "Weapons, Shields & Armor" },
      { label: "Value Metric", value: "Gold / Stat", note: "Optimal vs Max tier checks" },
    ],
  });
}
