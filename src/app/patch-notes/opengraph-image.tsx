import { createRouteOgImage, routeOgSize } from "@/app/_og/route-card";

export const alt = "Zenith Companion IdleMMO Patch Notes archive preview";
export const size = routeOgSize;
export const contentType = "image/png";

export default function Image() {
  return createRouteOgImage({
    accent: "#38bdf8",
    eyebrow: "Game Archive",
    panelTag: "PATCH NOTES",
    title: "IdleMMO Patch Notes",
    description:
      "Search the complete official IdleMMO game patch note archive filtered by version, mechanic, year, and keyword.",
    stats: ["Searchable history", "Mechanic tags", "Direct version jump"],
    highlights: [
      { label: "Coverage", value: "All Releases", note: "Indexed from official logs" },
      { label: "Fast Filtering", value: "By Mechanic", note: "Combat, Skills, Pets & Guilds" },
      { label: "Companion Scope", value: "App-Separated", note: "Zenith changelog on /whats-new" },
    ],
  });
}
