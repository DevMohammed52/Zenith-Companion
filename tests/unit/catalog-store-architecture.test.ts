import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { buildCatalogIndexes, EMPTY_CATALOG_INDEXES } from "@/lib/catalog-indexes";
import { getEssenceOptionsForSkill } from "@/lib/essences";

const ROOT = process.cwd();

function readSrc(relPath: string): string {
  return readFileSync(path.join(ROOT, relPath), "utf8");
}

describe("CatalogStore architecture (slice isolation, deduped fetches & pre-indexes)", () => {
  it("partitions DataContext into independent slice contexts so 5m scraperStatus polls do not re-render catalog/world routes", () => {
    const dataCtx = readSrc("src/context/DataContext.tsx");
    expect(dataCtx).toContain("ScraperStatusContext");
    expect(dataCtx).toContain("CatalogDataContext");
    expect(dataCtx).toContain("WorldDataContext");
    expect(dataCtx).toContain("DataActionsContext");
    expect(dataCtx).toContain("export function useScraperStatus()");
    expect(dataCtx).toContain("export function useCatalogData(");
    expect(dataCtx).toContain("export function useWorldData(");
    expect(dataCtx).toContain("export function useMarketData(");
  });

  it("removes duplicate static JSON fetches across DataFreshnessIndicator, Housing, Conquest, and Dashboard", () => {
    const indicatorSrc = readSrc("src/components/DataFreshnessIndicator.tsx");
    expect(indicatorSrc).toContain("useScraperStatus()");
    expect(indicatorSrc).not.toContain("/scraper-status.json");

    const housingSrc = readSrc("src/app/housing/hooks/useHousingState.ts");
    expect(housingSrc).toContain("useCatalogData()");
    expect(housingSrc).not.toContain('fetch("/all-items-db.json")');

    const conquestSrc = readSrc("src/app/conquest/hooks/useConquestState.ts");
    expect(conquestSrc).toContain("useWorldData(");
    expect(conquestSrc).not.toContain('fetch("/world-locations.json"');

    const dashboardSrc = readSrc("src/app/hooks/useDashboardState.ts");
    expect(dashboardSrc).not.toContain('fetch("/static-data.json"');
    expect(dashboardSrc).not.toContain('fetch("/world-locations.json"');
  });

  it("consolidates duplicate weather timeline and enemy crosscheck helpers into world-intelligence.ts", () => {
    const mapTypesSrc = readSrc("src/app/map/types.tsx");
    expect(mapTypesSrc).toContain('from "@/lib/world-intelligence"');
    expect(mapTypesSrc).not.toContain("export function getWeatherTimeline(");
    expect(mapTypesSrc).not.toContain("export function getCurrentWeather(");
    expect(mapTypesSrc).not.toContain("export function getForecastEnemyCrosscheck(");
  });

  it("builds O(1) CatalogIndexes matching full-catalog getEssenceOptionsForSkill results identically", () => {
    expect(buildCatalogIndexes(null)).toBe(EMPTY_CATALOG_INDEXES);

    const mockCatalog = {
      "Coal Ore": { name: "Coal Ore", type: "ORE", quality: "STANDARD" },
      "Aqua Reaper": { name: "Aqua Reaper", type: "SWORD", quality: "MYTHIC" },
      "Aqua Reaper Recipe": {
        name: "Aqua Reaper Recipe",
        type: "RECIPE",
        quality: "MYTHIC",
        recipe: { skill: "FORGE", result: { item_name: "Aqua Reaper" } },
      },
      "Lumberjack Essence Crystal": {
        name: "Lumberjack Essence Crystal",
        type: "ESSENCE_CRYSTAL",
        quality: "REFINED",
        is_tradeable: true,
        effects: [
          { target: "woodcutting", attribute: "wait_length", value: 10, value_type: "efficiency" },
          { target: "woodcutting", attribute: "experience", value: 15, value_type: "percent" },
        ],
      },
      "Lumberjack Essence Crystal (Untradable)": {
        name: "Lumberjack Essence Crystal (Untradable)",
        type: "ESSENCE_CRYSTAL",
        quality: "REFINED",
        is_tradeable: false,
        effects: [{ target: "woodcutting", attribute: "experience", value: 15 }],
      },
    };

    const indexes = buildCatalogIndexes(mockCatalog);
    expect(indexes.itemsByLowerName["coal ore"]?.name).toBe("Coal Ore");
    expect(indexes.itemsByType.ORE).toHaveLength(1);
    expect(indexes.recipeByOutputName["Aqua Reaper"]?.name).toBe("Aqua Reaper Recipe");
    expect(indexes.essenceItemsBySkill.Woodcutting.map((i) => i.name)).toEqual(["Lumberjack Essence Crystal"]);
    expect(indexes.essenceItemsBySkill.Mining).toEqual([]);

    const unindexed = getEssenceOptionsForSkill("Woodcutting", mockCatalog, {
      "Lumberjack Essence Crystal": { avg_3: 500, is_tradeable: true },
    }, {});
    const indexed = getEssenceOptionsForSkill(
      "Woodcutting",
      mockCatalog,
      { "Lumberjack Essence Crystal": { avg_3: 500, is_tradeable: true } },
      {},
      indexes.essenceItemsBySkill.Woodcutting,
    );
    expect(indexed).toEqual(unindexed);
  });
});
