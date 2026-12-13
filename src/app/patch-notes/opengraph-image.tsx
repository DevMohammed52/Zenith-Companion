import { createRouteOgImage, routeOgSize } from "@/app/_og/route-card";

export const alt = "Zenith Companion IdleMMO Patch Notes Archive preview";
export const size = routeOgSize;
export const contentType = "image/png";

export default function Image() {
  return createRouteOgImage({
    accent: "#38bdf8",
    title: "IdleMMO Patch Notes",
    description: "Search official IdleMMO game updates by version, mechanic, or year.",
  });
}
