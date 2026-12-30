import { describe, expect, it } from "vitest";
import {
  buildMergedLiveImportSnapshot,
  deriveSavedDraftIndexes,
  getImportedCharacterIdentityKey,
  type LiveProfileImportCharacter,
  type LiveProfileImportSnapshot,
} from "@/lib/live-import-storage";
import {
  buildKnownMuseumsPayload,
  hydrateCharactersWithKnownMuseums,
  resolveUnchangedMuseum,
  type ProfileMuseumSnapshot,
} from "@/lib/museum";
import { mergeImportedProfileDraft } from "@/lib/profile-import";
import {
  classifyMetricGroup,
  formatMetricValue,
  getMetricUnit,
  humanizeMetricCategory,
  humanizeMetricName,
  summarizeActivityMetrics,
} from "@/lib/profile-metrics";
import { planBulkProfileImport } from "@/lib/profile-roster-sync";
import { createDefaultProfile, sanitizeProfile } from "@/lib/profile-sanitize";
import { buildPrePaintProfileSetupScript, isStarterProfile } from "@/lib/profile-starter";
import {
  computeMetricsDeltas,
  flattenSyncLeafPaths,
  hasMetricsChanged,
  resetProfileFieldValueToSynced,
} from "@/lib/profile-sync-model";
import { deriveProfileWritePatch } from "@/lib/profile-calculations";

describe("profile audit regressions", () => {
  it("strips mismatched metricsSnapshot when owner markers disagree with profile.importSource", () => {
    const poisonedAlt = sanitizeProfile({
      ...createDefaultProfile("Saqr"),
      kind: "alt",
      importSource: {
        mode: "imported",
        characterId: 246869,
        characterHashTail: "Z0JbQ80q6WD",
        characterHashDigest: "digest-saqr",
        importedSections: ["information", "metrics"],
        missingOrPrivate: [],
        notes: "",
      },
      metricsSnapshot: {
        importedAt: "2026-12-30T10:00:00.000Z",
        sourceCharacterId: 242774,
        sourceHashTail: "dPJNKWO08G",
        sourceHashDigest: "digest-main",
        categories: {
          smelting: { items_gathered: 1_384_067 },
        },
      },
      synced: {
        syncedAt: "2026-12-30T10:00:00.000Z",
        characterHashTail: "Z0JbQ80q6WD",
        characterHashDigest: "digest-saqr",
        values: {},
        metricsSnapshot: {
          importedAt: "2026-12-30T10:00:00.000Z",
          sourceCharacterId: 242774,
          sourceHashTail: "dPJNKWO08G",
          sourceHashDigest: "digest-main",
          categories: {
            smelting: { items_gathered: 1_384_067 },
          },
        },
      },
    });

    expect(poisonedAlt.metricsSnapshot).toBeUndefined();
    expect(poisonedAlt.synced?.metricsSnapshot).toBeUndefined();
  });

  it("tags incoming metricsSnapshot with owner markers and refuses to keep mismatched previous metrics on merge", () => {
    const altBase = sanitizeProfile({
      ...createDefaultProfile("Saqr"),
      kind: "alt",
      importSource: {
        mode: "imported",
        characterId: 246869,
        characterHashTail: "Z0JbQ80q6WD",
        characterHashDigest: "digest-saqr",
        importedSections: ["information"],
        missingOrPrivate: [],
        notes: "",
      },
      metricsSnapshot: {
        importedAt: "2026-12-29T10:00:00.000Z",
        sourceCharacterId: 242774,
        categories: { smelting: { items_gathered: 1_384_067 } },
      },
    });

    const merged = mergeImportedProfileDraft(
      altBase,
      {
        name: "Saqr",
        className: "Angler",
        levels: {
          totalLevel: 2100,
          combat: 120,
          strength: 100,
          defence: 100,
          speed: 100,
          dexterity: 100,
          huntingMastery: 60,
          dungeoneering: 60,
          petMastery: 40,
        },
        metricsSnapshot: {
          importedAt: "2026-12-30T10:00:00.000Z",
          categories: {
            smelting: { items_gathered: 31_755 },
            fishing: { items_gathered: 87_460 },
          },
        },
        importSource: {
          mode: "imported",
          characterId: 246869,
          characterHashTail: "Z0JbQ80q6WD",
          characterHashDigest: "digest-saqr",
          importedSections: ["information", "metrics"],
          missingOrPrivate: [],
        },
      },
      "2026-12-30T10:00:00.000Z",
    );

    expect(merged.profile.metricsSnapshot?.sourceCharacterId).toBe(246869);
    expect(merged.profile.metricsSnapshot?.sourceHashTail).toBe("Z0JbQ80q6WD");
    expect(merged.profile.metricsSnapshot?.sourceHashDigest).toBe("digest-saqr");
    expect(merged.profile.metricsSnapshot?.categories.smelting?.items_gathered).toBe(31_755);
    expect(merged.profile.synced?.previousMetricsSnapshot).toBeUndefined();
  });

  it("never locks ownedPets via fieldSources and keeps paired bartering overrides consistent", () => {
    const base = sanitizeProfile({
      ...createDefaultProfile("D3vxGh0st"),
      kind: "main",
      boosts: { ...createDefaultProfile("").boosts, barteringLevel: 95 },
      skills: { bartering: { level: 95, experience: 10_000_000 } },
      ownedPets: [
        {
          id: "pet_1",
          species: "Old Wolf",
          nickname: "",
          quality: "STANDARD",
          level: 1,
          experience: 0,
          totalExperience: 0,
          evolution: 0,
          evolutionTargets: [],
          active: false,
          equipped: false,
          source: "manual",
          stats: {
            agility: "",
            accuracy: "",
            protection: "",
            attackPower: "",
            movementSpeed: "",
            maxHealth: "",
            maxStamina: "",
            criticalDamage: "",
            criticalChance: "",
          },
          notes: "",
        },
      ],
      fieldSources: {
        ownedPets: { source: "manual", updatedAt: "2026-12-20T00:00:00.000Z" },
      },
      overrides: {
        "boosts.barteringLevel": { value: 95, updatedAt: "2026-12-20T00:00:00.000Z" },
      },
      importSource: {
        mode: "mixed",
        importedSections: ["information", "pets"],
        missingOrPrivate: [],
        notes: "",
      },
    });

    const merged = mergeImportedProfileDraft(
      base,
      {
        boosts: { barteringLevel: 60 },
        skills: { bartering: { level: 60, experience: 2_000_000 } },
        ownedPets: [
          {
            id: "api_pet_2",
            species: "Ice Dragon",
            nickname: "Frost",
            quality: "LEGENDARY",
            level: 50,
            experience: 0,
            totalExperience: 0,
            evolution: 1,
            evolutionTargets: [],
            active: true,
            equipped: true,
            source: "imported",
            stats: {
              agility: 100,
              accuracy: 100,
              protection: 100,
              attackPower: 100,
              movementSpeed: 10,
              maxHealth: 500,
              maxStamina: 100,
              criticalDamage: 20,
              criticalChance: 5,
            },
            notes: "",
          },
        ],
        importSource: {
          mode: "imported",
          importedSections: ["information", "pets"],
          missingOrPrivate: [],
        },
      },
      "2026-12-30T10:00:00.000Z",
    );

    expect(merged.profile.ownedPets.map((p) => p.species)).toEqual(["Ice Dragon"]);
    expect(merged.profile.boosts.barteringLevel).toBe(95);
    expect(merged.profile.skills.bartering?.level).toBe(95);
  });

  it("skips empty objects in flattenSyncLeafPaths and ignores endpointUpdatedAt-only changes in hasMetricsChanged", () => {
    const paths = flattenSyncLeafPaths({
      levels: { combat: 10 },
      skills: {},
      gear: {},
    });
    expect(paths).toEqual([["levels.combat", 10]]);

    expect(
      hasMetricsChanged(
        {
          importedAt: "2026-12-30T08:00:00.000Z",
          endpointUpdatedAt: "2026-12-30T08:00:00.000Z",
          categories: { mining: { items_gathered: 100 } },
        },
        {
          importedAt: "2026-12-30T09:00:00.000Z",
          endpointUpdatedAt: "2026-12-30T09:00:00.000Z",
          categories: { mining: { items_gathered: 100 } },
        },
      ),
    ).toBe(false);

    expect(
      hasMetricsChanged(
        { categories: { mining: { items_gathered: 100 } } },
        { categories: { mining: { items_gathered: 101 } } },
      ),
    ).toBe(true);
  });

  it("reverts importSource.mode from mixed to imported when resetting the last override and falls back for paired bartering", () => {
    const profile = sanitizeProfile({
      ...createDefaultProfile("D3vxGh0st"),
      kind: "main",
      boosts: { ...createDefaultProfile("").boosts, barteringLevel: 99 },
      skills: { bartering: { level: 99, experience: 10_000_000 } },
      overrides: {
        "boosts.barteringLevel": { value: 99, updatedAt: "2026-12-30T00:00:00.000Z" },
      },
      synced: {
        syncedAt: "2026-12-29T00:00:00.000Z",
        values: { "skills.bartering.level": 64 },
      },
      importSource: {
        mode: "mixed",
        importedSections: ["information"],
        missingOrPrivate: [],
        notes: "",
      },
    });

    const reset = resetProfileFieldValueToSynced(profile, "boosts.barteringLevel", "2026-12-30T10:00:00.000Z");
    expect(reset.boosts.barteringLevel).toBe(64);
    expect(reset.skills.bartering?.level).toBe(64);
    expect(Object.keys(reset.overrides || {})).toHaveLength(0);
    expect(reset.importSource.mode).toBe("imported");
  });

  it("supports forge_lessons items_consumed and shrine token_contribution in Activity Metrics", () => {
    expect(classifyMetricGroup("forge_lessons")).toBe("skilling");
    expect(humanizeMetricCategory("forge_lessons")).toBe("Forge Lessons");
    expect(humanizeMetricName("items_consumed")).toBe("Items consumed");
    expect(humanizeMetricName("token_contribution")).toBe("Tokens donated");
    expect(getMetricUnit("shrine", "token_contribution")).toBe("count");
    expect(formatMetricValue(6, "count")).toBe("6");

    const deltas = computeMetricsDeltas(
      {
        categories: {
          forge_lessons: { total_experience: 2575, total_time: 4_888_178, items_consumed: 240 },
          shrine: { gold_contribution: 86_361, token_contribution: 6 },
        },
      },
      undefined,
    );
    const summary = summarizeActivityMetrics(deltas);
    expect(summary.skillingRows).toHaveLength(1);
    expect(summary.skillingRows[0]?.category).toBe("forge_lessons");
    expect(summary.skillingRows[0]?.items).toBe(240);
    expect(summary.goldSpent).toBe(86_361);
  });

  it("guards against digest conflicts and ambiguous tails in findMatchingProfile", () => {
    const existingA = sanitizeProfile({
      ...createDefaultProfile("Alt One"),
      id: "a1",
      kind: "alt",
      importSource: {
        mode: "imported",
        characterHashTail: "sharedtail12",
        characterHashDigest: "digest-real-a",
        importedSections: ["information"],
        missingOrPrivate: [],
        notes: "",
      },
    });
    const incoming: LiveProfileImportCharacter = {
      role: "visible_alt",
      draft: {
        name: "Different",
        importSource: {
          mode: "imported",
          characterHashTail: "sharedtail12",
          characterHashDigest: "digest-different",
          importedSections: ["information"],
          missingOrPrivate: [],
        },
      },
    };
    const plan = planBulkProfileImport([existingA], [incoming]);
    expect(plan.updateCount).toBe(0);
    expect(plan.createCount).toBe(1);
  });

  it("starts a clean snapshot on jobId change and tracks saved characters by identity key", () => {
    const prev: LiveProfileImportSnapshot = {
      version: 1,
      jobId: "imp_old",
      characterHash: "OldHash000000000001",
      characterHashTail: "000000000001",
      status: "done",
      result: { characters: [{ role: "root", draft: { name: "OldChar" } }] },
      savedDraftIndexes: [0],
      savedDraftKeys: ["name:oldchar:0"],
      error: "stale error",
      startedAt: 1000,
      updatedAt: 2000,
    };
    const next = buildMergedLiveImportSnapshot(
      prev,
      { jobId: "imp_new", status: "queued" },
      5000,
    );
    expect(next.result).toBeNull();
    expect(next.characterHash).toBeUndefined();
    expect(next.savedDraftKeys).toEqual([]);
    expect(next.error).toBe("");

    const reordered: LiveProfileImportCharacter[] = [
      { role: "visible_alt", draft: { name: "Saqr", importSource: { mode: "imported", characterId: 246869, importedSections: [], missingOrPrivate: [] } } },
      { role: "root", draft: { name: "D3vxGh0st", importSource: { mode: "imported", characterId: 242774, importedSections: [], missingOrPrivate: [] } } },
    ];
    const saqrKey = getImportedCharacterIdentityKey(reordered[0], 0);
    expect(deriveSavedDraftIndexes(reordered, [saqrKey])).toEqual([0]);
  });

  it("uses overrides instead of legacy fieldSources when deriving pet/secondary writes", () => {
    const profile = sanitizeProfile({
      ...createDefaultProfile("Tester"),
      kind: "main",
      levels: { ...createDefaultProfile("").levels, combat: 50, strength: 50, defence: 50, speed: 50, dexterity: 50 },
      secondaryStats: { ...createDefaultProfile("").secondaryStats, attackPower: 999 },
      fieldSources: {
        "secondaryStats.attackPower": { source: "manual", updatedAt: "2026-12-20T00:00:00.000Z" },
      },
      overrides: {},
    });

    const derived = deriveProfileWritePatch(
      profile,
      { levels: { ...profile.levels, strength: 60 } },
      { itemByName: {}, selectedPet: undefined, petDbMasteryLevels: [] },
    );
    expect(derived.patch.secondaryStats?.attackPower).not.toBe(999);
  });

  it("aligns pre-paint setup script contract with isStarterProfile omitted defaults and empty strings", () => {
    const script = buildPrePaintProfileSetupScript();
    const run = (raw: unknown) => {
      const dataset: Record<string, string> = {};
      const mockDoc = { documentElement: { dataset } };
      const mockStorage = { getItem: () => JSON.stringify(raw) };
      new Function("var d=arguments[0].documentElement;var localStorage=arguments[1];" + script)(mockDoc, mockStorage);
      return dataset.profileSetup;
    };
    expect(run({ activeProfileId: "m", profiles: [{ id: "m", name: "Main Character" }] })).toBe("needed");
    expect(run({ activeProfileId: "m", profiles: [{ id: "m", name: "", className: "" }] })).toBe("ready");
    expect(isStarterProfile({ ...createDefaultProfile(""), name: "", className: "" })).toBe(false);
  });

  it("reuses complete local museum snapshots on unchanged page-1 checks and drops mismatched stubs", () => {
    const fullMuseum: ProfileMuseumSnapshot = {
      status: "imported",
      sourceHashTail: "zdPJNKWO08G",
      importedAt: "2026-12-29T10:00:00.000Z",
      endpointUpdatedAt: "2026-12-29T09:00:00+00:00",
      pageCount: 4,
      itemCount: 1,
      pagination: { currentPage: 4, lastPage: 4, perPage: 25, total: 80, fetchedPages: [1, 2, 3, 4], failedPages: [] },
      missingOrPrivate: [],
      items: [{ category: "COLLECTIBLES", id: 1, name: "Frost Relic", quantity: 1, imageUrl: "" }],
    };
    const known = buildKnownMuseumsPayload([{ museum: fullMuseum }]);
    expect(known).toEqual({
      zdpjnkwo08g: { endpointUpdatedAt: "2026-12-29T09:00:00+00:00", total: 80, lastPage: 4 },
    });

    const unchangedStub: ProfileMuseumSnapshot = {
      status: "unchanged",
      sourceHashTail: "zdPJNKWO08G",
      importedAt: "2026-12-30T10:00:00.000Z",
      endpointUpdatedAt: "2026-12-29T09:00:00+00:00",
      pageCount: 1,
      itemCount: 80,
      pagination: { currentPage: 1, lastPage: 4, perPage: 25, total: 80, fetchedPages: [1], failedPages: [] },
      missingOrPrivate: [],
      items: [],
    };
    const kept = resolveUnchangedMuseum(unchangedStub, fullMuseum, "2026-12-30T10:00:00.000Z");
    expect(kept?.status).toBe("imported");
    expect(kept?.items).toHaveLength(1);
    expect(kept?.importedAt).toBe("2026-12-30T10:00:00.000Z");

    const mismatched = resolveUnchangedMuseum({ ...unchangedStub, pagination: { ...unchangedStub.pagination!, total: 81 } }, fullMuseum);
    expect(mismatched).toBeUndefined();

    const hydrated = hydrateCharactersWithKnownMuseums([{ draft: { museum: unchangedStub } }], [{ museum: fullMuseum }]);
    expect((hydrated[0]?.draft?.museum as ProfileMuseumSnapshot | undefined)?.items).toHaveLength(1);

    const sanitized = sanitizeProfile({ ...createDefaultProfile("Main"), museum: unchangedStub });
    expect(sanitized.museum).toBeUndefined();
  });
});
