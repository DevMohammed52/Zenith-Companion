"use client";

import { useActiveSeasonalEvent } from "./SeasonalHuntContext";
import { YulePageBackdrop } from "./yule";

/**
 * Renders the active seasonal ambient backdrop once inside RootLayout.
 * Returns null cleanly when no seasonal event is active.
 */
export function SeasonalGlobalBackdrop() {
  if (useActiveSeasonalEvent() === "yule") {
    return <YulePageBackdrop />;
  }
  return null;
}
