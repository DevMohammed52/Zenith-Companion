import { createRouteOgImage, routeOgSize } from "@/app/_og/route-card";

export const alt = "Zenith Companion Mythic Alchemy Lab preview";
export const size = routeOgSize;
export const contentType = "image/png";

export default function Image() {
  return createRouteOgImage({
    accent: "#f48a00",
    title: "Mythic Lab",
    description: "Batch margins and recipe costs across all 21 level 90 mythic brews.",
  });
}
