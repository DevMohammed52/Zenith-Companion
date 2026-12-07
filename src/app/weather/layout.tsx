import type { ReactNode } from "react";
import { createRouteMetadata } from "@/lib/route-metadata";
import { RouteJsonLd } from "@/components/RouteJsonLd";

const DESCRIPTION = "Track live and upcoming IdleMMO weather windows, Magic Storm schedules, zone Magic Find bonuses, and favored or penalized enemies.";

export const metadata = createRouteMetadata({
  title: "IdleMMO Weather Forecast",
  description: DESCRIPTION,
  path: "/weather",
  keywords: ["IdleMMO weather", "IdleMMO weather forecast", "IdleMMO locations", "Zenith Companion weather"],
});

export default function WeatherLayout({ children }: { children: ReactNode }) {
  return (
    <>
      <RouteJsonLd
        name="IdleMMO Weather Forecast"
        schemaType="Dataset"
        description={DESCRIPTION}
        path="/weather"
        breadcrumbs={[{ name: "Weather Guide", path: "/weather" }]}
      />
      {children}
    </>
  );
}
