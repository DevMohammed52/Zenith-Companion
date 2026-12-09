import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import {
  buildWeatherPreferenceIndex,
  findUpcomingWeatherMatches,
  formatForecastTime,
  formatPercent,
  formatRelativeCountdown,
  modifierTone,
  preferenceIncludes,
  weatherMatches,
} from "@/app/weather/types";
import { WEATHER_DATA } from "@/constants/weatherData";

describe("weather architecture and modularization contracts", () => {
  const weatherDir = path.join(process.cwd(), "src", "app", "weather");
  const pagePath = path.join(weatherDir, "page.tsx");
  const hookPath = path.join(weatherDir, "hooks", "useWeatherState.ts");
  const componentsDir = path.join(weatherDir, "components");

  it("orchestrator page.tsx is under 150 lines", () => {
    expect(existsSync(pagePath)).toBe(true);
    const content = readFileSync(pagePath, "utf-8");
    const lines = content.split(/\r?\n/).length;
    expect(lines).toBeLessThan(150);
  });

  it("exports dedicated custom hook useWeatherState", () => {
    expect(existsSync(hookPath)).toBe(true);
    const content = readFileSync(hookPath, "utf-8");
    expect(content).toContain("export function useWeatherState()");
    expect(content).toContain("buildEnrichedEnemies");
    expect(content).toContain("buildEnrichedLocations");
  });

  it("contains all extracted feature components and styles", () => {
    const requiredFiles = [
      "WeatherCanvas.tsx",
      "WeatherHeader.tsx",
      "WeatherHero.tsx",
      "ForecastTimelineStrip.tsx",
      "ForecastContext.tsx",
      "CurrentEnemyContext.tsx",
      "EnemyPreferences.tsx",
      "WeatherMechanicsAside.tsx",
    ];
    for (const file of requiredFiles) {
      expect(existsSync(path.join(componentsDir, file))).toBe(true);
    }
    expect(existsSync(path.join(weatherDir, "Weather.module.css"))).toBe(true);
    expect(existsSync(path.join(componentsDir, "WeatherStyles.tsx"))).toBe(false);
  });

  it("preserves strict percentage and modifier tone calculations", () => {
    expect(formatPercent(null)).toBe("0%");
    expect(formatPercent(0)).toBe("0%");
    expect(formatPercent(15)).toBe("+15%");
    expect(formatPercent(-10)).toBe("-10%");

    expect(modifierTone(null)).toBe("neutral");
    expect(modifierTone(0)).toBe("neutral");
    expect(modifierTone(20)).toBe("pos");
    expect(modifierTone(-5)).toBe("neg");
  });

  it("preserves weather matching logic and normalization", () => {
    const rainWeather = WEATHER_DATA.find((w) => w.id === "rain")!;
    expect(rainWeather).toBeDefined();

    expect(weatherMatches({ name: "Rain" }, rainWeather)).toBe(true);
    expect(weatherMatches({ key: "rain" }, rainWeather)).toBe(true);
    expect(weatherMatches({ icon: "rain" }, rainWeather)).toBe(true);
    expect(weatherMatches({ name: "Clear" }, rainWeather)).toBe(false);
    expect(weatherMatches(null, rainWeather)).toBe(false);
  });

  it("preserves enemy preference index building", () => {
    const enemies = [
      {
        id: "1",
        name: "Fire Imp",
        level: 10,
        weatherPreference: {
          loves: ["Heatwave"],
          likes: ["Clear"],
          neutral: [],
          dislikes: ["Rain"],
          hates: ["Snow"],
        },
      },
    ] as any;

    const index = buildWeatherPreferenceIndex(enemies);
    const heatwave = index.get("heatwave");
    expect(heatwave).toBeDefined();
    expect(heatwave?.loves[0].name).toBe("Fire Imp");

    const snow = index.get("snow");
    expect(snow).toBeDefined();
    expect(snow?.hates[0].name).toBe("Fire Imp");

    expect(preferenceIncludes(enemies[0], "loves", "Heatwave")).toBe(true);
    expect(preferenceIncludes(enemies[0], "loves", "Rain")).toBe(false);
  });

  it("formats forecast time strings safely", () => {
    expect(formatForecastTime(null)).toBe("No window");
    expect(formatForecastTime({} as any)).toBe("Window pending");
    expect(formatForecastTime({ window: "8:00 AM - 12:00 PM" } as any)).toBe("8:00 AM - 12:00 PM");
  });

  it("finds upcoming matching weather across full location timelines even when delayed past the immediate next window", () => {
    const magicStormWeather = WEATHER_DATA.find((w) => w.id === "magic-storm")!;
    const now = Date.parse("2026-12-09T06:00:00Z");

    const isleOfWhispers = {
      key: "isle-of-whispers",
      name: "Isle of Whispers",
      currentWeather: { name: "Fog", starts_at: "2026-12-09T03:00:00Z", ends_at: "2026-12-09T09:00:00Z" },
      nextWeather: { name: "Rain", starts_at: "2026-12-09T09:00:00Z", ends_at: "2026-12-09T15:00:00Z" },
      weatherTimeline: [
        { name: "Fog", starts_at: "2026-12-09T03:00:00Z", ends_at: "2026-12-09T09:00:00Z" },
        { name: "Rain", starts_at: "2026-12-09T09:00:00Z", ends_at: "2026-12-09T15:00:00Z" },
        { key: "MAGIC_STORM", icon: "magic_storm", name: "Magic Storm", starts_at: "2026-12-10T18:43:28Z", ends_at: "2026-12-11T06:43:28Z" },
      ],
    } as any;

    const whisperingWoods = {
      key: "whispering-woods",
      name: "Whispering Woods",
      currentWeather: { name: "Clear", starts_at: "2026-12-09T03:00:00Z", ends_at: "2026-12-09T09:00:00Z" },
      nextWeather: { name: "Overcast", starts_at: "2026-12-09T09:00:00Z", ends_at: "2026-12-09T15:00:00Z" },
      weatherTimeline: [
        // Past Magic Storm should be ignored, future one later than Isle of Whispers sorts second
        { key: "MAGIC_STORM", name: "Magic Storm", starts_at: "2026-12-08T12:00:00Z", ends_at: "2026-12-08T18:00:00Z" },
        { key: "MAGIC_STORM", name: "Magic Storm", starts_at: "2026-12-11T08:00:00Z", ends_at: "2026-12-11T14:00:00Z" },
      ],
    } as any;

    const matches = findUpcomingWeatherMatches([whisperingWoods, isleOfWhispers], magicStormWeather, now);
    expect(matches).toHaveLength(2);
    expect(matches[0].location.key).toBe("isle-of-whispers");
    expect(matches[0].weather.starts_at).toBe("2026-12-10T18:43:28Z");
    expect(matches[1].location.key).toBe("whispering-woods");

    const multiDayCountdown = formatRelativeCountdown(matches[0].weather, now);
    expect(multiDayCountdown.mode).toBe("upcoming");
    expect(multiDayCountdown.label).toBe("Starts in 1d 12h");
  });
});
