import type { ReactNode } from "react";
import { createRouteMetadata } from "@/lib/route-metadata";
import { RouteJsonLd } from "@/components/RouteJsonLd";

const DESCRIPTION = "Track live IdleMMO world boss respawn timers, travel routing, teleport costs, Magic Find scaling, and expected loot value.";

export const metadata = createRouteMetadata({
  title: "IdleMMO World Boss Timers",
  description: DESCRIPTION,
  path: "/bosses",
  keywords: ["IdleMMO world bosses", "IdleMMO boss route", "Zenith Companion bosses", "IdleMMO boss timers"],
});

export default function BossesLayout({ children }: { children: ReactNode }) {
  return (
    <>
      <RouteJsonLd
        name="IdleMMO World Boss Timers"
        description={DESCRIPTION}
        path="/bosses"
        breadcrumbs={[{ name: "World Bosses", path: "/bosses" }]}
      />
      {children}
    </>
  );
}
