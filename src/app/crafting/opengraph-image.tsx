import { createRouteOgImage, routeOgSize } from "@/app/_og/route-card";

export const alt = "Zenith Companion Crafting Queue preview";
export const size = routeOgSize;
export const contentType = "image/png";

export default function Image() {
  return createRouteOgImage({
    accent: "#4ade80",
    eyebrow: "Shopping Planner",
    panelTag: "CRAFTING",
    title: "Crafting Cart",
    description:
      "Build repeatable IdleMMO potion queues with ingredient shopping lists, bank ownership checks, market tax, and net return.",
    stats: ["In-Bank deductions", "One-click copy", "NPC vial pricing"],
    highlights: [
      { label: "Material Tally", value: "Live Rollups", note: "Grouped ingredients & gold" },
      { label: "Inventory Sync", value: "Bank Offsets", note: "Check off owned supplies" },
      { label: "Sale Breakdown", value: "Tax & Barter", note: "Market vs Vendor comparison" },
    ],
  });
}
