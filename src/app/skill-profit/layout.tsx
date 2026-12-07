import type { ReactNode } from "react";
import { createRouteMetadata } from "@/lib/route-metadata";
import { RouteJsonLd } from "@/components/RouteJsonLd";

const DESCRIPTION = "Compare IdleMMO gathering, refining, and crafting gold/hr across all skills with live market prices, bartering, tools, and profile stats.";

export const metadata = createRouteMetadata({
  title: "IdleMMO Skill Profit Calculator",
  description: DESCRIPTION,
  path: "/skill-profit",
  keywords: ["IdleMMO skill profit", "IdleMMO profit calculator", "Zenith Companion skill profit", "IdleMMO money making"],
});

export default function SkillProfitLayout({ children }: { children: ReactNode }) {
  return (
    <>
      <RouteJsonLd
        name="IdleMMO Skill Profit Calculator"
        description={DESCRIPTION}
        path="/skill-profit"
        breadcrumbs={[{ name: "Skill Profit", path: "/skill-profit" }]}
      />
      {children}
    </>
  );
}
