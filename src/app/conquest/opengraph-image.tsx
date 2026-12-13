import { createRouteOgImage, routeOgSize } from "@/app/_og/route-card";

export const alt = "Zenith Companion Guild Conquest overview preview";
export const size = routeOgSize;
export const contentType = "image/png";

export default function Image() {
  return createRouteOgImage({
    accent: "#a78bfa",
    title: "Guild Conquest",
    description: "Live zone control shares, seasonal rankings, and active assault buffs.",
  });
}
