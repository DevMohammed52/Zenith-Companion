import { createRouteOgImage, routeOgSize } from "@/app/_og/route-card";

export const alt = "Zenith Companion Skill Profit calculator preview";
export const size = routeOgSize;
export const contentType = "image/png";

export default function Image() {
  return createRouteOgImage({
    accent: "#4ade80",
    title: "Skill Profit",
    description: "Compare gold and XP per hour across gathering, refining, and crafting.",
  });
}
