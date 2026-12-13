import { createRouteOgImage, routeOgSize } from "@/app/_og/route-card";

export const alt = "Zenith Companion Lore Archive preview";
export const size = routeOgSize;
export const contentType = "image/png";

export default function Image() {
  return createRouteOgImage({
    accent: "#a78bfa",
    title: "Lore Archive",
    description: "Characters, deities, relics, and timelines from the Chronicles of Valaron.",
  });
}
