import { createRouteOgImage, routeOgSize } from "@/app/_og/route-card";

export const alt = "Zenith Companion What's New changelog preview";
export const size = routeOgSize;
export const contentType = "image/png";

export default function Image() {
  return createRouteOgImage({
    accent: "#4ade80",
    title: "What's New",
    description: "Recent calculators, pricing fixes, and updates shipped in Zenith Companion.",
  });
}
