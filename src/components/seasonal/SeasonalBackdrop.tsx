import { ACTIVE_SEASONAL_EVENT } from "@/lib/seasonal-theme";
import { YulePageBackdrop } from "./yule";

/**
 * Renders the active seasonal ambient backdrop once inside RootLayout.
 * Returns null cleanly when no seasonal event is active.
 */
export function SeasonalGlobalBackdrop() {
  if (ACTIVE_SEASONAL_EVENT === "yule") {
    return <YulePageBackdrop />;
  }
  return null;
}
