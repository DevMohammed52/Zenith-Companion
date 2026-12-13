import { createRouteOgImage, routeOgSize } from "@/app/_og/route-card";

export const alt = "Zenith Companion Alchemy Profit preview";
export const size = routeOgSize;
export const contentType = "image/png";

export default function Image() {
  return createRouteOgImage({
    accent: "#4ade80",
    title: "Alchemy Profit",
    description: "See which potions and essence crystals pay the most gold per hour.",
  });
}
