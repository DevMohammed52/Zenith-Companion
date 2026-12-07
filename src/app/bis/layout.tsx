import type { ReactNode } from "react";
import { createRouteMetadata } from "@/lib/route-metadata";
import { RouteJsonLd } from "@/components/RouteJsonLd";

const DESCRIPTION = "Compare all 306 IdleMMO weapons, armor slots, tier scaling, Crit %, Crit Dmg, gold-per-stat efficiency, and next gear upgrades.";

export const metadata = createRouteMetadata({
  title: "IdleMMO Best-in-Slot Gear",
  description: DESCRIPTION,
  path: "/bis",
  keywords: ["IdleMMO best in slot", "IdleMMO gear", "Zenith Companion BiS"],
});

export default function BisLayout({ children }: { children: ReactNode }) {
  return (
    <>
      <RouteJsonLd
        name="IdleMMO Best-in-Slot Gear"
        description={DESCRIPTION}
        path="/bis"
        breadcrumbs={[{ name: "Best-in-Slot Gear", path: "/bis" }]}
      />
      {children}
    </>
  );
}
