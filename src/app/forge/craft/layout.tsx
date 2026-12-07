import type { ReactNode } from "react";
import { createRouteMetadata } from "@/lib/route-metadata";
import { RouteJsonLd } from "@/components/RouteJsonLd";

const DESCRIPTION = "Calculate IdleMMO forged weapon and armor recipe costs, Temper Shards, Strength EXP yields, and market-value ingredient stock.";

export const metadata = createRouteMetadata({
  title: "IdleMMO Forge Recipe Crafting",
  description: DESCRIPTION,
  path: "/forge/craft",
  keywords: ["IdleMMO forge craft", "IdleMMO recipe crafting", "Zenith Companion forge"],
});

export default function ForgeCraftLayout({ children }: { children: ReactNode }) {
  return (
    <>
      <RouteJsonLd
        name="IdleMMO Forge Recipe Crafting"
        description={DESCRIPTION}
        path="/forge/craft"
        breadcrumbs={[
          { name: "Forge Planner", path: "/forge" },
          { name: "Forge Crafting", path: "/forge/craft" },
        ]}
      />
      {children}
    </>
  );
}
