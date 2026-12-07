import { createRouteOgImage, routeOgSize } from "@/app/_og/route-card";

export const alt = "Zenith Companion Valaron Lore Archive preview";
export const size = routeOgSize;
export const contentType = "image/png";

export default function Image() {
  return createRouteOgImage({
    accent: "#a78bfa",
    eyebrow: "Chronicles of Valaron",
    panelTag: "LORE WIKI",
    title: "Lore Archive",
    description:
      "Explore realms, celestial deities, ancient relics, character relationships, and mysteries across the Chronicles of Valaron.",
    stats: ["Interactive board", "Timeline & atlas", "Mystery threads"],
    highlights: [
      { label: "Archive Views", value: "6 Lenses", note: "Atlas, Timeline, Board & more" },
      { label: "Cross-Links", value: "Deities & Relics", note: "Item flavor & wiki lore" },
      { label: "Community Intel", value: "Curated Theories", note: "Indexed & searchable" },
    ],
  });
}
