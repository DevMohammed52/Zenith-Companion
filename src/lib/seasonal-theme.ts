export type SeasonalEventId = "yule" | "springtide" | "lunar" | "shadow";

/** Exclusive UTC end timestamp after which Yule Fest 2026 automatically reverts to Astral Slate. */
export const YULE_2026_END_MS = Date.UTC(2027, 0, 5, 0, 0, 0);

/**
 * Resolves the active seasonal event at runtime so static CDN builds automatically
 * revert once the event window ends without needing a redeploy.
 */
export function getActiveSeasonalEvent(
  nowMs = Date.now(),
  search = typeof window !== "undefined" ? window.location.search : "",
): SeasonalEventId | null {
  if (search) {
    try {
      const override = new URLSearchParams(search).get("season")?.trim().toLowerCase();
      if (override === "off" || override === "none") return null;
      if (override === "yule") return "yule";
    } catch {}
  }
  return nowMs < YULE_2026_END_MS ? "yule" : null;
}

/**
 * Build/module-level fallback flag; client views read `useActiveSeasonalEvent()` so
 * cached pages automatically turn off on 2027-01-05 UTC.
 */
export const ACTIVE_SEASONAL_EVENT: SeasonalEventId | null = getActiveSeasonalEvent();

export function isSeasonalEventActive(
  eventId: SeasonalEventId,
  nowMs = Date.now(),
  search = typeof window !== "undefined" ? window.location.search : "",
): boolean {
  return getActiveSeasonalEvent(nowMs, search) === eventId;
}

export const SEASONAL_EVENT_LABELS: Record<SeasonalEventId, string> = {
  yule: "Yule Fest",
  springtide: "Springtide",
  lunar: "Lunar Festival",
  shadow: "Shadow Event",
};
