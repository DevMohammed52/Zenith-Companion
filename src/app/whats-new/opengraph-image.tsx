import { createRouteOgImage, routeOgSize } from "@/app/_og/route-card";

export const alt = "Zenith Companion Changelog preview";
export const size = routeOgSize;
export const contentType = "image/png";

export default function Image() {
  return createRouteOgImage({
    accent: "#4ade80",
    eyebrow: "Companion Updates",
    panelTag: "CHANGELOG",
    title: "What's New in Zenith",
    description:
      "Browse official Zenith Companion release notes, new calculators, market pricing improvements, UI overhauls, and bug fixes.",
    stats: ["Chronological log", "Categorized changes", "Feature tracking"],
    highlights: [
      { label: "Release Notes", value: "Player-First", note: "Features, calculators & fixes" },
      { label: "Category Filters", value: "Added & Fixed", note: "Instant keyword search" },
      { label: "Fresh Updates", value: "2026-12-06", note: "Mobile, Bartering & Tables" },
    ],
  });
}
