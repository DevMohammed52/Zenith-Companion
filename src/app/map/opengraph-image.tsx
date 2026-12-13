import { createRouteOgImage, routeOgSize } from "@/app/_og/route-card";

export const alt = "Zenith Companion Solaris Isle World Map preview";
export const size = routeOgSize;
export const contentType = "image/png";

export default function Image() {
  return createRouteOgImage({
    accent: "#38bdf8",
    title: "World Map",
    description: "Explore Solaris Isle zones with level gates, drops, enemies, and weather.",
  });
}
