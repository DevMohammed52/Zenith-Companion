import type { ReactNode } from "react";
import { createRouteMetadata } from "@/lib/route-metadata";
import { RouteJsonLd } from "@/components/RouteJsonLd";

const DESCRIPTION = "Calculate IdleMMO dungeon gold EV per run, shard value, entry key costs, level readiness, and idle run caps with profile stats.";

export const metadata = createRouteMetadata({
  title: "IdleMMO Dungeon Drops & EV",
  description: DESCRIPTION,
  path: "/dungeons",
  keywords: ["IdleMMO dungeons", "IdleMMO dungeon drops", "Zenith Companion dungeons", "IdleMMO dungeon guide"],
});

export default function DungeonsLayout({ children }: { children: ReactNode }) {
  return (
    <>
      <RouteJsonLd
        name="IdleMMO Dungeon Drops & EV"
        description={DESCRIPTION}
        path="/dungeons"
        breadcrumbs={[{ name: "Dungeons", path: "/dungeons" }]}
      />
      {children}
    </>
  );
}
