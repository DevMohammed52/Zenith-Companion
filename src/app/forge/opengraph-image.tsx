import { createRouteOgImage, routeOgSize } from "@/app/_og/route-card";

export const alt = "Zenith Companion Forge Mastery & Crafting preview";
export const size = routeOgSize;
export const contentType = "image/png";

export default function Image() {
  return createRouteOgImage({
    accent: "#a78bfa",
    title: "Forge Planner",
    description: "Plan Forge mastery lessons, Strength EXP, and Temper Shard returns.",
  });
}
