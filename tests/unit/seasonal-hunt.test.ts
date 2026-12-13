import { describe, expect, it } from "vitest";
import { getActiveSeasonalEvent, YULE_2026_END_MS } from "@/lib/seasonal-theme";
import {
  buildDiscordShareText,
  createEmptyHuntProgress,
  getCohortPostureForPage,
  getCohortSlotForPage,
  getSeasonalHuntStorageKey,
  parseStoredHuntProgress,
  SEASONAL_HUNT_ANCHORS,
  SEASONAL_HUNT_SPOTS,
  YULE_2026_CHRONICLES,
  YULE_2026_PAGES,
} from "@/lib/seasonal-hunt";

describe("Seasonal Hunt & Anti-Spoiler Cohort Contracts", () => {
  it("aligns Yule target pages and chronological archive fragments 1:1 at 7 seals", () => {
    expect(YULE_2026_PAGES).toHaveLength(7);
    expect(YULE_2026_CHRONICLES).toHaveLength(7);
    expect(YULE_2026_CHRONICLES.map((c) => c.chapterIndex)).toEqual([1, 2, 3, 4, 5, 6, 7]);
    expect(YULE_2026_CHRONICLES.map((c) => c.romanNumeral)).toEqual(["I", "II", "III", "IV", "V", "VI", "VII"]);
    expect(new Set(YULE_2026_PAGES.map((p) => p.page)).size).toBe(7);
  });

  it("assigns deterministic per-page cohort slots and spreads visitors across multiple curated spots", () => {
    const slotA = getCohortSlotForPage("visitor_alpha", "/map");
    const slotB = getCohortSlotForPage("visitor_alpha", "/map");
    expect(slotA).toBe(slotB);
    expect(SEASONAL_HUNT_SPOTS).toContain(slotA);

    const observedSlots = new Set<string>();
    const observedAnchors = new Set<string>();
    for (let i = 0; i < 40; i++) {
      const posture = getCohortPostureForPage(`visitor_${i}`, "/map");
      observedSlots.add(posture.slot);
      observedAnchors.add(posture.anchor);
      expect(SEASONAL_HUNT_ANCHORS).toContain(posture.anchor);
      expect([0, 1, 2]).toContain(posture.wrapVariant);
    }
    expect(observedSlots.size).toBe(SEASONAL_HUNT_SPOTS.length);
    expect(observedAnchors.size).toBe(SEASONAL_HUNT_ANCHORS.length);
  });

  it("sanitizes corrupt or partial localStorage progress cleanly without crashing", () => {
    expect(parseStoredHuntProgress(null, "yule")).toEqual(createEmptyHuntProgress("yule"));
    expect(parseStoredHuntProgress("{bad-json", "yule")).toEqual(createEmptyHuntProgress("yule"));

    const parsed = parseStoredHuntProgress(
      JSON.stringify({
        eventId: "yule",
        discoveredPages: ["/map", "/map", "/invalid-route", "/museum"],
        collectorNumber: 42,
        claimedAt: "2026-12-19T10:00:00.000Z",
      }),
      "yule",
    );

    expect(parsed).toEqual({
      eventId: "yule",
      discoveredPages: ["/map", "/museum"],
      collectorNumber: 42,
      claimedAt: "2026-12-19T10:00:00.000Z",
    });
    expect(getSeasonalHuntStorageKey("yule")).toBe("zenith_seasonal_hunt_yule_2026_v1");
  });

  it("formats Discord completion certificate shares cleanly with or without collector number", () => {
    const numbered = buildDiscordShareText(
      {
        eventId: "yule",
        discoveredPages: YULE_2026_PAGES.map((p) => p.page),
        collectorNumber: 7,
        claimedAt: "2026-12-20T00:00:00.000Z",
      },
      "TestValkyrie",
    );
    expect(numbered).toBe("TestValkyrie (Solstice Seeker #7) unsealed all 7 Yulewood Glades Relics on Zenith Companion.");

    const offline = buildDiscordShareText({
      eventId: "yule",
      discoveredPages: YULE_2026_PAGES.map((p) => p.page),
      collectorNumber: null,
      claimedAt: null,
    });
    expect(offline).toBe("Solstice Seeker unsealed all 7 Yulewood Glades Relics on Zenith Companion.");
  });

  it("enables Yule through 2027-01-04 UTC and automatically reverts at 2027-01-05T00:00:00Z", () => {
    expect(getActiveSeasonalEvent(Date.UTC(2026, 11, 14, 0, 0, 0), "")).toBe("yule");
    expect(getActiveSeasonalEvent(YULE_2026_END_MS - 1, "")).toBe("yule");
    expect(getActiveSeasonalEvent(YULE_2026_END_MS, "")).toBeNull();
    expect(getActiveSeasonalEvent(Date.UTC(2027, 0, 10, 0, 0, 0), "")).toBeNull();

    // Query overrides allow verifying both modes at any date
    expect(getActiveSeasonalEvent(Date.UTC(2026, 11, 14, 0, 0, 0), "?season=off")).toBeNull();
    expect(getActiveSeasonalEvent(YULE_2026_END_MS + 60_000, "?season=yule")).toBe("yule");
  });
});
