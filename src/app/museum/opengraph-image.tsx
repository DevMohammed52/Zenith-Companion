import { createRouteOgImage, routeOgSize } from "@/app/_og/route-card";

export const alt = "Zenith Companion Museum Collection preview";
export const size = routeOgSize;
export const contentType = "image/png";

export default function Image() {
  return createRouteOgImage({
    accent: "#f5b041",
    eyebrow: "Collection Tracker",
    panelTag: "MUSEUM",
    title: "Museum Collection",
    description:
      "Track missing IdleMMO Museum items across equipment, consumables, materials, pets, and relics with live completion costs.",
    stats: ["Missing item costs", "Per-character sync", "Category filters"],
    highlights: [
      { label: "Completion Gap", value: "All Categories", note: "Gear, Pets, Relics & Brews" },
      { label: "Character Sync", value: "Isolated Museum", note: "Per-character collections" },
      { label: "Budget Estimate", value: "Live Buy Cost", note: "Market lookup per gap" },
    ],
  });
}
