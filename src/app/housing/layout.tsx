import type { ReactNode } from "react";
import { createRouteMetadata } from "@/lib/route-metadata";
import { RouteJsonLd } from "@/components/RouteJsonLd";

const DESCRIPTION = "Model IdleMMO housing room levels, Altar, Garden, Workshop, Pet Quarters, and Remote Conduit bonuses synced across your saved characters.";

export const metadata = createRouteMetadata({
  title: "IdleMMO House Planner",
  description: DESCRIPTION,
  path: "/housing",
  keywords: ["IdleMMO housing", "IdleMMO buffs", "Zenith Companion housing", "IdleMMO housing calculator"],
});

export default function HousingLayout({ children }: { children: ReactNode }) {
  return (
    <>
      <RouteJsonLd
        name="IdleMMO House Planner"
        description={DESCRIPTION}
        path="/housing"
        breadcrumbs={[{ name: "Housing", path: "/housing" }]}
      />
      {children}
    </>
  );
}
