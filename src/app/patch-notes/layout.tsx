import type { ReactNode } from "react";
import { createRouteMetadata } from "@/lib/route-metadata";
import { RouteJsonLd } from "@/components/RouteJsonLd";

const DESCRIPTION = "Search the complete official IdleMMO game patch notes archive filtered by version number, game mechanic, release year, and keyword.";

export const metadata = createRouteMetadata({
  title: "IdleMMO Patch Notes",
  description: DESCRIPTION,
  path: "/patch-notes",
  keywords: ["IdleMMO patch notes", "IdleMMO updates", "Zenith Companion patch notes"],
});

export default function PatchNotesLayout({ children }: { children: ReactNode }) {
  return (
    <>
      <RouteJsonLd
        name="IdleMMO Patch Notes"
        schemaType="CollectionPage"
        description={DESCRIPTION}
        path="/patch-notes"
        breadcrumbs={[{ name: "IdleMMO Patch Notes", path: "/patch-notes" }]}
      />
      {children}
    </>
  );
}
