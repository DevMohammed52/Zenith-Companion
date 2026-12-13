import { createRouteOgImage, routeOgSize } from "@/app/_og/route-card";

export const alt = "Zenith Companion Best-in-Slot Gear preview";
export const size = routeOgSize;
export const contentType = "image/png";

export default function Image() {
  return createRouteOgImage({
    accent: "#38bdf8",
    title: "Best-in-Slot Gear",
    description: "Compare top weapons, armor, and tier upgrades without overspending.",
  });
}
