import { createRouteOgImage, routeOgSize } from "@/app/_og/route-card";

export const alt = "Zenith Companion Forge Planner preview";
export const size = routeOgSize;
export const contentType = "image/png";

export default function Image() {
  return createRouteOgImage({
    accent: "#a78bfa",
    eyebrow: "Skill & Gear Forge",
    panelTag: "FORGE",
    title: "Forge Planner",
    description:
      "Optimize Forge mastery lessons, bar and wood gold/EXP efficiency, Temper Shard returns, and Strength EXP per crafted piece.",
    stats: ["Lessons & Crafts", "Goal Planner", "Stock deduction"],
    highlights: [
      { label: "Lesson Optimizer", value: "Gold / EXP", note: "Cheapest & fastest mats" },
      { label: "Craft Calculator", value: "81+ Gear Recipes", note: "Armors, Weapons & Bows" },
      { label: "Loadout Effects", value: "Cursed / Forsaken", note: "Blacksmith & Pool buffs" },
    ],
  });
}
