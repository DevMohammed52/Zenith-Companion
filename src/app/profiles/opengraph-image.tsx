import { createRouteOgImage, routeOgSize } from "@/app/_og/route-card";

export const alt = "Zenith Companion Character Profiles & Sync preview";
export const size = routeOgSize;
export const contentType = "image/png";

export default function Image() {
  return createRouteOgImage({
    accent: "#38bdf8",
    title: "Profiles & Sync",
    description: "Import your character once to sync skills, gear, pets, and boosts everywhere.",
  });
}
