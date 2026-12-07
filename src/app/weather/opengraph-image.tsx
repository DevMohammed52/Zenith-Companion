import { createRouteOgImage, routeOgSize } from "@/app/_og/route-card";

export const alt = "Zenith Companion Weather Forecast preview";
export const size = routeOgSize;
export const contentType = "image/png";

export default function Image() {
  return createRouteOgImage({
    accent: "#38bdf8",
    eyebrow: "Zone Meteorology",
    panelTag: "WEATHER",
    title: "Weather Guide",
    description:
      "Track live and upcoming IdleMMO weather windows, Magic Storm schedules, zone Magic Find bonuses, and enemy modifiers.",
    stats: ["Magic Storm alerts", "10 zone timelines", "Enemy synergies"],
    highlights: [
      { label: "Active Forecast", value: "Magic Storm", note: "+25% Battle / +20% Dungeon MF" },
      { label: "Rotation Schedule", value: "10 World Zones", note: "Bluebell Hollow to Citadel" },
      { label: "Bestiary Match", value: "Favored Mobs", note: "Filter boosted encounters" },
    ],
  });
}
