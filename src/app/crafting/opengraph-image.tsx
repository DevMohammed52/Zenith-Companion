import { createRouteOgImage, routeOgSize } from "@/app/_og/route-card";

export const alt = "Zenith Companion Crafting Cart preview";
export const size = routeOgSize;
export const contentType = "image/png";

export default function Image() {
  return createRouteOgImage({
    accent: "#4ade80",
    title: "Crafting Cart",
    description: "Queue potion batches, deduct bank stock, and build a clean shopping list.",
  });
}
