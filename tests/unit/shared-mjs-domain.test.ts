import { existsSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { parseChangelog as parseChangelogCore } from "@/lib/changelog-core.mjs";
import { parseChangelog } from "@/lib/changelog-parser";
import { QUALITY_ORDER, normalizeQuality, slugify } from "@/lib/logic-core.mjs";
import {
  asNonNegativeNumber,
  asPositiveNumber,
  isMarketSpike,
  medianIncludingZero,
  medianPositive,
  medianRounded,
  spikeThreshold,
} from "@/lib/market-core.mjs";
import { normalizeQuality as normalizeTsQuality, QUALITY_ORDER as TS_QUALITY_ORDER } from "@/lib/quality";
import { HOUSING_COMPONENTS } from "@/lib/housing";

describe("Candidate 7 shared .mjs domain rules", () => {
  it("deletes shallow game-logic.ts wrapper", () => {
    expect(existsSync(path.join(process.cwd(), "src", "lib", "game-logic.ts"))).toBe(false);
  });

  it("shares QUALITY_ORDER, normalizeQuality, and slugify across scripts and src/lib", () => {
    expect(TS_QUALITY_ORDER).toEqual(QUALITY_ORDER);
    expect(normalizeTsQuality(" mythic ")).toBe("MYTHIC");
    expect(normalizeTsQuality("event_tier")).toBe("UNKNOWN");
    expect(normalizeQuality("event_tier", true)).toBe("EVENT_TIER");

    expect(slugify("Magic & Storm's Peak", { stripQuotes: true, ampersandAsAnd: true })).toBe(
      "magic-and-storms-peak",
    );
    expect(slugify("King's Keep", { stripQuotes: true })).toBe("kings-keep");
    expect(HOUSING_COMPONENTS[0]?.id).toBe("foundation");
  });

  it("shares exact median and spike suppression thresholds across scraper and frontend", () => {
    expect(asPositiveNumber(-5)).toBe(0);
    expect(asNonNegativeNumber("42")).toBe(42);
    expect(medianPositive([10, 0, 20, 40])).toBe(20);
    expect(medianIncludingZero([0, 10, 20, 40])).toBe(15);
    expect(medianRounded([10, 15])).toBe(13);
    expect(medianRounded([])).toBeNull();
    expect(spikeThreshold(100)).toBe(300);
    expect(spikeThreshold(10)).toBe(35);
    expect(isMarketSpike(300, 100)).toBe(true);
    expect(isMarketSpike(299, 100)).toBe(false);
  });

  it("shares identical changelog parsing between CLI builder core and Next.js parser", () => {
    const md = `# Changelog\nMain desc\n## [2026-12-08]\n### Changed\n- **[2026-12-08 10:20] Feature Title**: Body copy.\n`;
    const coreParsed = parseChangelogCore(md);
    const tsParsed = parseChangelog(md);
    expect(tsParsed).toEqual(coreParsed);

    const cliParsed = parseChangelogCore(md, { includeGeneratedAt: true });
    expect(cliParsed.releases).toEqual(tsParsed.releases);
    expect(typeof (cliParsed.meta as { generatedAt?: string }).generatedAt).toBe("string");
  });
});
