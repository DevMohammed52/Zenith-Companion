import type { ReactNode } from "react";
import { createRouteMetadata } from "@/lib/route-metadata";
import { RouteJsonLd } from "@/components/RouteJsonLd";

const DESCRIPTION = "Track your IdleMMO Museum collection gaps across equipment, consumables, materials, pets, and relics with live completion progress and costs.";

export const metadata = createRouteMetadata({
  title: "IdleMMO Museum Collection",
  description: DESCRIPTION,
  path: "/museum",
  keywords: ["IdleMMO museum", "IdleMMO collections", "Zenith Companion museum"],
});

export default function MuseumLayout({ children }: { children: ReactNode }) {
  return (
    <>
      <RouteJsonLd
        name="IdleMMO Museum Collection"
        schemaType="CollectionPage"
        description={DESCRIPTION}
        path="/museum"
        breadcrumbs={[{ name: "Museum", path: "/museum" }]}
      />
      {children}
    </>
  );
}
