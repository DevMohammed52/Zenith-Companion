import type { ReactNode } from "react";
import { createRouteMetadata } from "@/lib/route-metadata";
import { RouteJsonLd } from "@/components/RouteJsonLd";

const DESCRIPTION = "Optimize IdleMMO Forge leveling, bar and wood lesson gold-per-EXP rates, Temper Shards, Strength EXP, and gear crafting costs.";

export const metadata = createRouteMetadata({
  title: "IdleMMO Forge Planner",
  description: DESCRIPTION,
  path: "/forge",
  keywords: ["IdleMMO forge", "IdleMMO upgrades", "Zenith Companion forge", "IdleMMO forge costs"],
});

export default function ForgeLayout({ children }: { children: ReactNode }) {
  return (
    <>
      <RouteJsonLd
        name="IdleMMO Forge Planner"
        description={DESCRIPTION}
        path="/forge"
        breadcrumbs={[{ name: "Forge Planner", path: "/forge" }]}
      />
      {children}
    </>
  );
}
