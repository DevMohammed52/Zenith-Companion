import { createRouteOgImage, routeOgSize } from "@/app/_og/route-card";

export const alt = "Zenith Companion Pet Comparison preview";
export const size = routeOgSize;
export const contentType = "image/png";

export default function Image() {
  return createRouteOgImage({
    accent: "#22c55e",
    title: "Pet Comparison",
    description: "Compare IdleMMO pet stats, evolution tiers, and exchange prices side by side.",
  });
}
