import type { ReactNode } from "react";
import { createRouteMetadata } from "@/lib/route-metadata";
import { RouteJsonLd } from "@/components/RouteJsonLd";

const DESCRIPTION = "Search the complete IdleMMO enemy bestiary by level, zone location, combat stats, item drops, and favored or penalized weather conditions.";

export const metadata = createRouteMetadata({
  title: "IdleMMO Enemy Database",
  description: DESCRIPTION,
  path: "/enemies",
  keywords: ["IdleMMO enemies", "IdleMMO enemy drops", "Zenith Companion enemies", "IdleMMO enemy database"],
});

export default function EnemiesLayout({ children }: { children: ReactNode }) {
  return (
    <>
      <RouteJsonLd
        name="IdleMMO Enemy Database"
        schemaType="Dataset"
        description={DESCRIPTION}
        path="/enemies"
        breadcrumbs={[{ name: "Enemy Database", path: "/enemies" }]}
      />
      {children}
    </>
  );
}
