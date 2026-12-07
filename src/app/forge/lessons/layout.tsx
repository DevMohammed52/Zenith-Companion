import type { ReactNode } from "react";
import { createRouteMetadata } from "@/lib/route-metadata";
import { RouteJsonLd } from "@/components/RouteJsonLd";

const DESCRIPTION = "Plan IdleMMO Forge lessons and mastery training sessions, compare gold-per-EXP material efficiency, and track inventory stock.";

export const metadata = createRouteMetadata({
  title: "IdleMMO Forge Lessons & Mastery",
  description: DESCRIPTION,
  path: "/forge/lessons",
  keywords: ["IdleMMO forge lessons", "IdleMMO forge training", "Zenith Companion forge"],
});

export default function ForgeLessonsLayout({ children }: { children: ReactNode }) {
  return (
    <>
      <RouteJsonLd
        name="IdleMMO Forge Lessons & Mastery"
        description={DESCRIPTION}
        path="/forge/lessons"
        breadcrumbs={[
          { name: "Forge Planner", path: "/forge" },
          { name: "Forge Lessons", path: "/forge/lessons" },
        ]}
      />
      {children}
    </>
  );
}
