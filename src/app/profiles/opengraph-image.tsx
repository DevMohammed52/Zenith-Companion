import { createRouteOgImage, routeOgSize } from "@/app/_og/route-card";

export const alt = "Zenith Companion Profiles & Character Sync preview";
export const size = routeOgSize;
export const contentType = "image/png";

export default function Image() {
  return createRouteOgImage({
    accent: "#38bdf8",
    eyebrow: "Character Profiles",
    panelTag: "LIVE SYNC",
    title: "Profiles & Sync",
    description:
      "Import your IdleMMO character skills, bartering, gear, pets, and housing locally to drive accurate math across every tool.",
    stats: ["Up to 5 profiles", "Live API import", "JSON backups"],
    highlights: [
      { label: "Auto-Synced Stats", value: "All 21 Skills", note: "Includes Bartering & Mastery" },
      { label: "Safe Privacy", value: "Browser-Local", note: "No account sign-up needed" },
      { label: "What-If Controls", value: "Manual Locks", note: "Preserves custom overrides" },
    ],
  });
}
