export type SeasonalEventId = "yule" | "springtide" | "lunar" | "shadow";

/**
 * Master seasonal theme switch. Set to `null` after the event window ends to revert all routes
 * to the default Astral Slate appearance in a single line while preserving every seasonal module.
 */
export const ACTIVE_SEASONAL_EVENT: SeasonalEventId | null = "yule";

export function isSeasonalEventActive(eventId: SeasonalEventId): boolean {
  return ACTIVE_SEASONAL_EVENT === eventId;
}

export const SEASONAL_EVENT_LABELS: Record<SeasonalEventId, string> = {
  yule: "Yule Fest",
  springtide: "Springtide",
  lunar: "Lunar Festival",
  shadow: "Shadow Event",
};
