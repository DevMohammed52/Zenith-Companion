import type { ReactNode } from "react";
import { createRouteMetadata } from "@/lib/route-metadata";
import { RouteJsonLd } from "@/components/RouteJsonLd";

const DESCRIPTION = "Manage your imported and owned IdleMMO pets, track rarity tiers, compare evolution stat gaps, and inspect active companion loadouts.";

export const metadata = createRouteMetadata({
  title: "IdleMMO Owned Pets Tracker",
  description: DESCRIPTION,
  path: "/pets/owned",
  keywords: ["IdleMMO owned pets", "IdleMMO pet collection", "Zenith Companion pets"],
});

export default function OwnedPetsLayout({ children }: { children: ReactNode }) {
  return (
    <>
      <RouteJsonLd
        name="IdleMMO Owned Pets Tracker"
        description={DESCRIPTION}
        path="/pets/owned"
        breadcrumbs={[
          { name: "Pet Database", path: "/pets" },
          { name: "Owned Pets", path: "/pets/owned" },
        ]}
      />
      {children}
    </>
  );
}
