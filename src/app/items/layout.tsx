import type { ReactNode } from "react";
import { createRouteMetadata } from "@/lib/route-metadata";
import { RouteJsonLd } from "@/components/RouteJsonLd";

const DESCRIPTION = "Search 1,350+ IdleMMO items with live market prices, vendor values, drop sources, gathering nodes, recipe uses, and equipment stats.";

export const metadata = createRouteMetadata({
  title: "IdleMMO Item Database & Prices",
  description: DESCRIPTION,
  path: "/items",
  keywords: ["IdleMMO items", "IdleMMO item database", "Zenith Companion items", "IdleMMO market prices"],
});

export default function ItemsLayout({ children }: { children: ReactNode }) {
  return (
    <>
      <RouteJsonLd
        name="IdleMMO Item Database & Prices"
        schemaType="Dataset"
        description={DESCRIPTION}
        path="/items"
        breadcrumbs={[{ name: "Item Directory", path: "/items" }]}
      />
      {children}
    </>
  );
}
