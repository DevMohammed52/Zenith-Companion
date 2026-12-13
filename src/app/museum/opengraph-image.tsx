import { createRouteOgImage, routeOgSize } from "@/app/_og/route-card";

export const alt = "Zenith Companion Museum Collection preview";
export const size = routeOgSize;
export const contentType = "image/png";

export default function Image() {
  return createRouteOgImage({
    accent: "#f5b041",
    title: "Museum Collection",
    description: "Spot missing collection items and check what finishing sets actually costs.",
  });
}
