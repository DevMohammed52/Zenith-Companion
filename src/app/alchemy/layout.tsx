import type { ReactNode } from "react";
import { createRouteMetadata } from "@/lib/route-metadata";
import { RouteJsonLd } from "@/components/RouteJsonLd";

const DESCRIPTION = "Calculate IdleMMO alchemy potion and essence crystal profit/hr, market tax, vendor returns, and EXP/hr with profile-aware efficiency.";

export const metadata = createRouteMetadata({
  title: "IdleMMO Alchemy Calculator",
  description: DESCRIPTION,
  path: "/alchemy",
  keywords: ["IdleMMO alchemy", "IdleMMO recipes", "Zenith Companion alchemy", "IdleMMO alchemy calculator"],
});

export default function AlchemyLayout({ children }: { children: ReactNode }) {
  return (
    <>
      <RouteJsonLd
        name="IdleMMO Alchemy Calculator"
        description={DESCRIPTION}
        path="/alchemy"
        breadcrumbs={[{ name: "Alchemy Profit", path: "/alchemy" }]}
      />
      {children}
    </>
  );
}
