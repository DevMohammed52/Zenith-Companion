import type { ReactNode } from "react";
import { createRouteMetadata } from "@/lib/route-metadata";
import { RouteJsonLd } from "@/components/RouteJsonLd";

const DESCRIPTION = "Sync your IdleMMO character skills, bartering, gear, pets, and housing locally to drive exact market tax and profit calculations site-wide.";

export const metadata = createRouteMetadata({
  title: "IdleMMO Profiles & Sync",
  description: DESCRIPTION,
  path: "/profiles",
  keywords: ["IdleMMO profile import", "IdleMMO profiles", "Zenith Companion profiles"],
});

export default function ProfilesLayout({ children }: { children: ReactNode }) {
  return (
    <>
      <RouteJsonLd
        name="IdleMMO Profiles & Sync"
        description={DESCRIPTION}
        path="/profiles"
        breadcrumbs={[{ name: "Profiles", path: "/profiles" }]}
      />
      {children}
    </>
  );
}
