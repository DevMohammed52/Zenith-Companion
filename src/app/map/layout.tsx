import type { ReactNode } from "react";
import { createRouteMetadata } from "@/lib/route-metadata";
import { RouteJsonLd } from "@/components/RouteJsonLd";

const DESCRIPTION = "Explore the Solaris Isle IdleMMO world map with zone level requirements, active weather, Conquest control, enemies, drops, and teleport fees.";

export const metadata = createRouteMetadata({
  title: "IdleMMO World Map",
  description: DESCRIPTION,
  path: "/map",
  keywords: ["IdleMMO map", "IdleMMO locations", "Zenith Companion map"],
});

export default function MapLayout({ children }: { children: ReactNode }) {
  return (
    <>
      <RouteJsonLd
        name="IdleMMO World Map"
        schemaType="Dataset"
        description={DESCRIPTION}
        path="/map"
        breadcrumbs={[{ name: "World Map", path: "/map" }]}
      />
      {children}
    </>
  );
}
