import { describe, expect, it } from "vitest";
import { sortImportedCharacters, type LiveProfileImportCharacter } from "@/lib/live-import-storage";
import { normalizeIdleMmoProfileImport } from "@/lib/profile-import";
import {
  classifyMetricGroup,
  formatCompactMetric,
  formatMetricDuration,
  getMetricUnit,
  summarizeActivityMetrics,
} from "@/lib/profile-metrics";
import { applyBulkProfileImportPlan, planBulkProfileImport } from "@/lib/profile-roster-sync";
import { computeMetricsDeltas } from "@/lib/profile-sync-model";
import { createDefaultProfile, type CharacterProfile } from "@/lib/profiles";

function makeChar(
  role: "root" | "visible_alt",
  id: number,
  name: string,
  createdAt: string,
  tail: string,
  totalLevel: number,
  className = "Warrior",
): LiveProfileImportCharacter {
  return {
    role,
    draft: {
      name,
      className,
      levels: {
        totalLevel,
        combat: 100,
        strength: 80,
        defence: 80,
        speed: 80,
        dexterity: 80,
        huntingMastery: 50,
        dungeoneering: 40,
        petMastery: 20,
      },
      skills: {
        woodcutting: { level: 90, experience: 6_000_000 },
      },
      importSource: {
        mode: "imported",
        characterId: id,
        characterCreatedAt: createdAt,
        characterHashTail: tail,
        characterHashDigest: `digest-${tail}`,
        importedSections: ["information", "metrics"],
        missingOrPrivate: [],
      },
    },
  };
}

describe("profile roster ordering, bulk sync, and activity metrics", () => {
  it("sorts real-world alphabetical IdleMMO alt payloads oldest-to-newest by created_at and id", () => {
    const raw: LiveProfileImportCharacter[] = [
      makeChar("root", 242774, "D3vxGh0st", "2024-08-23T09:45:03+00:00", "dPJNKWO08G", 1285, "Smelter"),
      makeChar("visible_alt", 491938, "AlwaysBr0ke", "2025-03-02T05:54:36+00:00", "xP5NKRDEWm", 1122, "Banished"),
      makeChar("visible_alt", 491936, "LoveisC0des", "2025-03-02T05:46:52+00:00", "egyLWG8xJe", 987, "Cursed"),
      makeChar("visible_alt", 285599, "MinorGh0st", "2024-09-04T10:16:05+00:00", "qlnQ9P1nyr", 984, "Miner"),
      makeChar("visible_alt", 246869, "Saqr", "2024-08-24T14:16:49+00:00", "0JbQ80q6WD", 2100, "Angler"),
    ];

    const sorted = sortImportedCharacters(raw);
    expect(sorted.map((c) => c.draft?.name)).toEqual([
      "D3vxGh0st",
      "Saqr",
      "MinorGh0st",
      "LoveisC0des",
      "AlwaysBr0ke",
    ]);
  });

  it("preserves characterId and characterCreatedAt when normalizing IdleMMO character payloads", () => {
    const draft = normalizeIdleMmoProfileImport({
      hash: "jVDJez3LDzdPJNKWO08G",
      information: {
        character: {
          id: 242774,
          name: "D3vxGh0st",
          class: "SMELTER",
          total_level: 1285,
          created_at: "2024-08-23T09:45:03+00:00",
        },
      },
      importedAt: "2026-12-30T07:00:00.000Z",
    });

    expect(draft.importSource?.characterId).toBe(242774);
    expect(draft.importSource?.characterCreatedAt).toBe("2024-08-23T09:45:03+00:00");
  });

  it("replaces an untouched starter profile and creates remaining alts in exact order", () => {
    const starter = createDefaultProfile("Main Character");
    const rootTail = "jVDJez3LDzdPJNKWO08G".slice(-12);
    const chars = [
      makeChar("root", 242774, "D3vxGh0st", "2024-08-23T09:45:03+00:00", rootTail, 1285, "Smelter"),
      makeChar("visible_alt", 246869, "Saqr", "2024-08-24T14:16:49+00:00", "ZZ0JbQ80q6WD", 2100, "Angler"),
      makeChar("visible_alt", 285599, "MinorGh0st", "2024-09-04T10:16:05+00:00", "5xqlnQ9P1nyr", 984, "Miner"),
      makeChar("visible_alt", 491936, "LoveisC0des", "2025-03-02T05:46:52+00:00", "dJegyLWG8xJe", 987, "Cursed"),
      makeChar("visible_alt", 491938, "AlwaysBr0ke", "2025-03-02T05:54:36+00:00", "vxP5NKRDEWm", 1122, "Banished"),
    ];

    const plan = planBulkProfileImport([starter], chars, {
      fallbackHash: "jVDJez3LDzdPJNKWO08G",
      rootHashTail: rootTail,
    });
    expect(plan.replaceStarterCount).toBe(1);
    expect(plan.createCount).toBe(4);
    expect(plan.skipCapCount).toBe(0);

    const applied = applyBulkProfileImportPlan(
      { schemaVersion: 2, activeProfileId: starter.id, profiles: [starter] },
      plan,
      { fallbackHash: "jVDJez3LDzdPJNKWO08G", rootHashTail: rootTail, nowIso: "2026-12-30T07:00:00.000Z" },
    );

    expect(applied.replacedStarterCount).toBe(1);
    expect(applied.createdCount).toBe(4);
    expect(applied.nextState.profiles.map((p) => p.name)).toEqual([
      "D3vxGh0st",
      "Saqr",
      "MinorGh0st",
      "LoveisC0des",
      "AlwaysBr0ke",
    ]);
    expect(applied.nextState.profiles[0].kind).toBe("main");
    expect(applied.nextState.profiles.slice(1).every((p) => p.kind === "alt")).toBe(true);
    expect(applied.nextState.profiles[0].importSource.characterHash).toBe("jVDJez3LDzdPJNKWO08G");
  });

  it("updates matched profiles while preserving manual overrides and skipping cap overflows safely", () => {
    const manualUnrelated: CharacterProfile = {
      ...createDefaultProfile("Friend Sim"),
      id: "friend-1",
      kind: "main",
      levels: { ...createDefaultProfile("").levels, totalLevel: 500, combat: 50 },
    };
    const existingSaqr: CharacterProfile = {
      ...createDefaultProfile("Saqr"),
      id: "saqr-1",
      kind: "alt",
      skills: { woodcutting: { level: 99, experience: 15_000_000 } },
      overrides: { "skills.woodcutting.level": { value: 99, updatedAt: "2026-12-20T00:00:00.000Z" } },
      importSource: {
        mode: "mixed",
        characterHashTail: "0JbQ80q6WD",
        importedSections: ["information"],
        missingOrPrivate: [],
        notes: "",
      },
    };
    const existingOther1: CharacterProfile = {
      ...createDefaultProfile("Other 1"),
      id: "other-1",
      kind: "alt",
      levels: { ...createDefaultProfile("").levels, totalLevel: 400, combat: 40 },
    };
    const existingOther2: CharacterProfile = {
      ...createDefaultProfile("Other 2"),
      id: "other-2",
      kind: "alt",
      levels: { ...createDefaultProfile("").levels, totalLevel: 410, combat: 41 },
    };
    const chars = [
      makeChar("root", 242774, "D3vxGh0st", "2024-08-23T09:45:03+00:00", "dPJNKWO08G", 1285, "Smelter"),
      makeChar("visible_alt", 246869, "Saqr", "2024-08-24T14:16:49+00:00", "0JbQ80q6WD", 2100, "Angler"),
      makeChar("visible_alt", 285599, "MinorGh0st", "2024-09-04T10:16:05+00:00", "qlnQ9P1nyr", 984, "Miner"),
    ];

    const state = {
      schemaVersion: 2 as const,
      activeProfileId: "saqr-1",
      profiles: [manualUnrelated, existingSaqr, existingOther1, existingOther2],
    };
    const plan = planBulkProfileImport(state.profiles, chars);
    expect(plan.updateCount).toBe(1);
    expect(plan.createCount).toBe(1);
    expect(plan.skipCapCount).toBe(1);

    const applied = applyBulkProfileImportPlan(state, plan, { nowIso: "2026-12-30T07:00:00.000Z" });
    expect(applied.updatedCount).toBe(1);
    expect(applied.createdCount).toBe(1);
    expect(applied.skippedCount).toBe(1);

    const updatedSaqr = applied.nextState.profiles.find((p) => p.id === "saqr-1")!;
    expect(updatedSaqr.levels.totalLevel).toBe(2100);
    expect(updatedSaqr.skills.woodcutting?.level).toBe(99);
    expect(applied.nextState.profiles.some((p) => p.id === "friend-1")).toBe(true);
  });

  it("skips ambiguous duplicate local names without overwriting either slot", () => {
    const dupA: CharacterProfile = {
      ...createDefaultProfile("Saqr"),
      id: "saqr-a",
      levels: { ...createDefaultProfile("").levels, totalLevel: 900, combat: 60 },
    };
    const dupB: CharacterProfile = {
      ...createDefaultProfile("Saqr"),
      id: "saqr-b",
      levels: { ...createDefaultProfile("").levels, totalLevel: 1200, combat: 80 },
    };
    const chars = [
      makeChar("visible_alt", 246869, "Saqr", "2024-08-24T14:16:49+00:00", "0JbQ80q6WD", 2100, "Angler"),
    ];
    const plan = planBulkProfileImport([dupA, dupB], chars);
    expect(plan.skipAmbiguousCount).toBe(1);
    expect(plan.updateCount).toBe(0);
  });

  it("formats live D3vxGh0st metrics durations, units, categories, and KPI summaries accurately", () => {
    expect(formatMetricDuration(56_717_889_338)).toBe("656d 10h");
    expect(formatMetricDuration(7_550_914)).toBe("2h 5m");
    expect(formatMetricDuration(3_267_262)).toBe("54m 27s");
    expect(formatCompactMetric(167_192_924)).toBe("167.2M");
    expect(formatCompactMetric(1_384_067)).toBe("1.38M");
    expect(classifyMetricGroup("smelting")).toBe("skilling");
    expect(classifyMetricGroup("yule-mastery")).toBe("skilling");
    expect(classifyMetricGroup("dungeon")).toBe("combat");
    expect(classifyMetricGroup("market")).toBe("economy");
    expect(classifyMetricGroup("guild_stockpile")).toBe("guild");
    expect(classifyMetricGroup("future_event")).toBe("other");
    expect(getMetricUnit("dungeon", "gold_spent")).toBe("gold");
    expect(getMetricUnit("league", "total_shards_won")).toBe("shards");

    const deltas = computeMetricsDeltas(
      {
        categories: {
          smelting: { items_gathered: 1384067, total_experience: 167192924, total_time: 56717889338 },
          mining: { items_gathered: 22432, total_experience: 432437, total_time: 540027194 },
          battle: { enemies_killed: 14519 },
          dungeon: { times_completed: 216, gold_spent: 6195600 },
          league: { total_shards_won: 81700 },
        },
      },
      {
        categories: {
          smelting: { items_gathered: 1384000, total_experience: 167190000, total_time: 56717000000 },
          battle: { enemies_killed: 14500 },
        },
      },
    );

    const summary = summarizeActivityMetrics(deltas);
    expect(summary.skillingRows.map((r) => r.category)).toEqual(["smelting", "mining"]);
    expect(summary.enemiesKilled).toBe(14519);
    expect(summary.enemiesKilledDelta).toBe(19);
    expect(summary.goldSpent).toBe(6195600);
    expect(summary.shardsEarned).toBe(81700);
    expect(summary.changedMetricCount).toBe(4);
    expect(summary.skillingRows[0].timeSharePct).toBeGreaterThan(95);
  });
});
