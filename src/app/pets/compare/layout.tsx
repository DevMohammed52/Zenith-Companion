import type { ReactNode } from "react";
import { createRouteMetadata } from "@/lib/route-metadata";
import { RouteJsonLd } from "@/components/RouteJsonLd";

const DESCRIPTION = "Compare IdleMMO pet stats, combat bonuses, evolution tiers, Mastery scaling, and exchange costs side by side to pick the best companion.";

export const metadata = createRouteMetadata({
  title: "IdleMMO Pet Compare",
  description: DESCRIPTION,
  path: "/pets/compare",
  keywords: ["IdleMMO pet compare", "IdleMMO pets", "Zenith Companion pets"],
});

export default function PetCompareLayout({ children }: { children: ReactNode }) {
  return (
    <>
      <RouteJsonLd
        name="IdleMMO Pet Compare"
        description={DESCRIPTION}
        path="/pets/compare"
        breadcrumbs={[
          { name: "Pet Database", path: "/pets" },
          { name: "Compare Pets", path: "/pets/compare" },
        ]}
      />
      {children}
    </>
  );
}
