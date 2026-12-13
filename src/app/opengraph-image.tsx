import { createRouteOgImage, routeOgSize } from "@/app/_og/route-card";

export const alt = "Zenith Companion — IdleMMO Market & Character Tools";
export const size = routeOgSize;
export const contentType = "image/png";

export default function Image() {
  return createRouteOgImage({
    accent: "#38bdf8",
    title: "Zenith Companion",
    description: "Market checks, profit math, and gear planning built for IdleMMO.",
    isHome: true,
  });
}
