import { createRouteOgImage, routeOgSize } from "@/app/_og/route-card";

export const alt = "Zenith Companion Owned Pets roster preview";
export const size = routeOgSize;
export const contentType = "image/png";

export default function Image() {
  return createRouteOgImage({
    accent: "#22c55e",
    title: "Owned Pets",
    description: "Check your pet rolls, track rarities, and spot missing species.",
  });
}
