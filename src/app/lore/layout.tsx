import type { ReactNode } from "react";
import { createRouteMetadata } from "@/lib/route-metadata";
import { RouteJsonLd } from "@/components/RouteJsonLd";

const DESCRIPTION = "Explore the illuminated Chronicles of Valaron IdleMMO lore archive featuring realms, celestial deities, relics, character links, and mysteries.";

export const metadata = createRouteMetadata({
  title: "IdleMMO Lore Archive",
  description: DESCRIPTION,
  path: "/lore",
  keywords: ["IdleMMO lore", "IdleMMO item descriptions", "Zenith Companion lore"],
});

export default function LoreLayout({ children }: { children: ReactNode }) {
  return (
    <>
      <RouteJsonLd
        name="IdleMMO Lore Archive"
        schemaType="CollectionPage"
        description={DESCRIPTION}
        path="/lore"
        breadcrumbs={[{ name: "Lore Archive", path: "/lore" }]}
      />
      {children}
    </>
  );
}
