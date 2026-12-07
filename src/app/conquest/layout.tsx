import type { ReactNode } from "react";
import { createRouteMetadata } from "@/lib/route-metadata";
import { RouteJsonLd } from "@/components/RouteJsonLd";

const DESCRIPTION = "Track live IdleMMO Conquest seasonal rankings, active assault buffs, zone control shares, guild territory pressure, and buff thresholds.";

export const metadata = createRouteMetadata({
  title: "IdleMMO Guild Conquest",
  description: DESCRIPTION,
  path: "/conquest",
  keywords: ["IdleMMO conquest", "IdleMMO guild conquest", "Zenith Companion conquest"],
});

export default function ConquestLayout({ children }: { children: ReactNode }) {
  return (
    <>
      <RouteJsonLd
        name="IdleMMO Guild Conquest"
        schemaType="Dataset"
        description={DESCRIPTION}
        path="/conquest"
        breadcrumbs={[{ name: "Guild Conquest", path: "/conquest" }]}
      />
      {children}
    </>
  );
}
