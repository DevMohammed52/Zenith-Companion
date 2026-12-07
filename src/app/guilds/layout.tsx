import type { ReactNode } from "react";
import { createRouteMetadata } from "@/lib/route-metadata";
import { RouteJsonLd } from "@/components/RouteJsonLd";

const DESCRIPTION = "Browse IdleMMO guild rankings, seasonal tiers, member capacities, open recruitment slots, leadership rosters, and Conquest activity.";

export const metadata = createRouteMetadata({
  title: "IdleMMO Guild Database",
  description: DESCRIPTION,
  path: "/guilds",
  keywords: ["IdleMMO guilds", "IdleMMO guild registry", "Zenith Companion guilds", "IdleMMO guild leaderboard"],
});

export default function GuildsLayout({ children }: { children: ReactNode }) {
  return (
    <>
      <RouteJsonLd
        name="IdleMMO Guild Database"
        schemaType="Dataset"
        description={DESCRIPTION}
        path="/guilds"
        breadcrumbs={[{ name: "Guild Database", path: "/guilds" }]}
      />
      {children}
    </>
  );
}
