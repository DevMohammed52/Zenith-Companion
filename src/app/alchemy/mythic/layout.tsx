import type { ReactNode } from "react";
import { createRouteMetadata } from "@/lib/route-metadata";
import { RouteJsonLd } from "@/components/RouteJsonLd";

const DESCRIPTION = "Compare all 21 level 90 IdleMMO Mythic alchemy recipes, 30-use recipe value, batch profit, market liquidity, and Alchemy EXP/hr.";

export const metadata = createRouteMetadata({
  title: "IdleMMO Mythic Alchemy",
  description: DESCRIPTION,
  path: "/alchemy/mythic",
  keywords: ["IdleMMO mythic alchemy", "IdleMMO mythic recipes", "Zenith Companion alchemy"],
});

export default function MythicAlchemyLayout({ children }: { children: ReactNode }) {
  return (
    <>
      <RouteJsonLd
        name="IdleMMO Mythic Alchemy"
        description={DESCRIPTION}
        path="/alchemy/mythic"
        breadcrumbs={[
          { name: "Alchemy Profit", path: "/alchemy" },
          { name: "Mythic Lab", path: "/alchemy/mythic" },
        ]}
      />
      {children}
    </>
  );
}
