import type { ReactNode } from "react";
import { createRouteMetadata } from "@/lib/route-metadata";
import { RouteJsonLd } from "@/components/RouteJsonLd";

const DESCRIPTION =
  "Official release history and changelog for Zenith Companion. Browse new features, calculation engine improvements, UI overhauls, and bug fixes.";

export const metadata = createRouteMetadata({
  title: "What's New in Zenith",
  description: DESCRIPTION,
  path: "/whats-new",
  keywords: [
    "Zenith Companion What's New",
    "Zenith updates",
    "Zenith changelog",
    "IdleMMO tools release notes",
    "Zenith Companion patch notes",
  ],
});

export default function WhatsNewLayout({ children }: { children: ReactNode }) {
  return (
    <>
      <RouteJsonLd
        name="What's New in Zenith"
        schemaType="CollectionPage"
        description={DESCRIPTION}
        path="/whats-new"
        breadcrumbs={[{ name: "What's New", path: "/whats-new" }]}
      />
      {children}
    </>
  );
}
