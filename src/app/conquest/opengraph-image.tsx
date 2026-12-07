import { createRouteOgImage, routeOgSize } from "@/app/_og/route-card";

export const alt = "Zenith Companion Guild Conquest preview";
export const size = routeOgSize;
export const contentType = "image/png";

export default function Image() {
  return createRouteOgImage({
    accent: "#a78bfa",
    eyebrow: "Guild Territory",
    panelTag: "SEASONAL",
    title: "Guild Conquest",
    description:
      "Track live IdleMMO Conquest seasonal rankings, active assault buffs, zone control percentages, and territory pressure.",
    stats: ["Control shares", "Season rankings", "Assault buffs"],
    highlights: [
      { label: "Zone Control", value: "Live Shares", note: "Per-zone guild standings" },
      { label: "Seasonal Progress", value: "Historical Seasons", note: "Compare past territories" },
      { label: "Buff Thresholds", value: "Tier Multipliers", note: "Synced with calculators" },
    ],
  });
}
