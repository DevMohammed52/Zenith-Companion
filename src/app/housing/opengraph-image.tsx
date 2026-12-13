import { createRouteOgImage, routeOgSize } from "@/app/_og/route-card";

export const alt = "Zenith Companion House & Remote Conduit preview";
export const size = routeOgSize;
export const contentType = "image/png";

export default function Image() {
  return createRouteOgImage({
    accent: "#22c55e",
    title: "House Planner",
    description: "Model Altar, Garden, Workshop, Pet Quarters, and Remote Conduit buffs.",
  });
}
