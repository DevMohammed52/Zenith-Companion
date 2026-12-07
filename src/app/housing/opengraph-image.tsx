import { createRouteOgImage, routeOgSize } from "@/app/_og/route-card";

export const alt = "Zenith Companion House Planner preview";
export const size = routeOgSize;
export const contentType = "image/png";

export default function Image() {
  return createRouteOgImage({
    accent: "#22c55e",
    eyebrow: "Housing & Conduit",
    panelTag: "HOUSING",
    title: "House Planner",
    description:
      "Model IdleMMO Altar, Garden, Workshop, Pet Quarters, and Remote Conduit buffs synced cleanly with your active character loadout.",
    stats: ["All room tiers", "Remote Conduit", "Buff breakdown"],
    highlights: [
      { label: "Room Upgrades", value: "Tier Simulation", note: "Altar, Garden & Workshop" },
      { label: "Zone Scope", value: "Remote Conduit", note: "Global vs home-zone buffs" },
      { label: "Calculator Link", value: "Instant Sync", note: "Drives Skilling & Alchemy" },
    ],
  });
}
