import type { ReactNode } from "react";
import { createRouteMetadata } from "@/lib/route-metadata";
import { RouteJsonLd } from "@/components/RouteJsonLd";

const DESCRIPTION = "Search every IdleMMO pet species with evolution stat scaling, Pet Mastery multipliers, rarity filters, drop sources, and live exchange prices.";

export const metadata = createRouteMetadata({
  title: "IdleMMO Pet Database",
  description: DESCRIPTION,
  path: "/pets",
  keywords: ["IdleMMO pets", "IdleMMO pet database", "Zenith Companion pets", "IdleMMO pet exchange"],
});

export default function PetsLayout({ children }: { children: ReactNode }) {
  return (
    <>
      <RouteJsonLd
        name="IdleMMO Pet Database"
        schemaType="Dataset"
        description={DESCRIPTION}
        path="/pets"
        breadcrumbs={[{ name: "Pet Database", path: "/pets" }]}
      />
      {children}
    </>
  );
}
