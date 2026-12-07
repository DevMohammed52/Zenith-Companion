import { createRouteOgImage, routeOgSize } from "@/app/_og/route-card";

export const alt = "Zenith Companion Mythic Alchemy Lab preview";
export const size = routeOgSize;
export const contentType = "image/png";

export default function Image() {
  return createRouteOgImage({
    accent: "#f48a00",
    eyebrow: "Level 90 Recipes",
    panelTag: "MYTHIC LAB",
    title: "Mythic Lab",
    description:
      "Compare all 21 level 90 Mythic recipes, 30-use recipe pricing vs owned copies, batch net profit, and 8,000 Alchemy EXP/craft.",
    stats: ["21 Mythic recipes", "30-use tracking", "8,000 EXP / craft"],
    highlights: [
      { label: "Mythic Matrix", value: "21 Recipes", note: "Lvl 90 batch profitability" },
      { label: "Recipe Costing", value: "30u vs Owned", note: "Tracks uses remaining" },
      { label: "Experience Rate", value: "+8,000 Alk EXP", note: "Plus 570 Speed EXP/ea" },
    ],
  });
}
