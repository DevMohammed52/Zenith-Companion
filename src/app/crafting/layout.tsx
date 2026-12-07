import type { ReactNode } from "react";
import { createRouteMetadata } from "@/lib/route-metadata";
import { RouteJsonLd } from "@/components/RouteJsonLd";

const DESCRIPTION = "Build IdleMMO potion and alchemy crafting shopping lists with ingredient totals, bank checkoffs, market tax, and one-click copy.";

export const metadata = createRouteMetadata({
  title: "IdleMMO Crafting Queue",
  description: DESCRIPTION,
  path: "/crafting",
  keywords: ["IdleMMO crafting", "IdleMMO crafting queue", "Zenith Companion crafting"],
});

export default function CraftingLayout({ children }: { children: ReactNode }) {
  return (
    <>
      <RouteJsonLd
        name="IdleMMO Crafting Queue"
        description={DESCRIPTION}
        path="/crafting"
        breadcrumbs={[{ name: "Crafting Queue", path: "/crafting" }]}
      />
      {children}
    </>
  );
}
