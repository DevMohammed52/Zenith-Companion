import { createRouteOgImage, routeOgSize } from "@/app/_og/route-card";

export const alt = "Zenith Companion Weather Guide preview";
export const size = routeOgSize;
export const contentType = "image/png";

export default function Image() {
  return createRouteOgImage({
    accent: "#38bdf8",
    title: "Weather Guide",
    description: "Track live zone weather, upcoming Magic Storms, and Magic Find windows.",
  });
}
