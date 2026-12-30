import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  PROFILE_STORAGE_BACKUP_V1_KEY,
  PROFILE_STORAGE_KEY,
  createDefaultProfile,
  isStarterProfile,
  readStoredProfilesState,
  type CharacterProfile,
} from "@/lib/profiles";
import {
  SYNC_HASH_COOLDOWN_MS,
  SYNC_STALE_AFTER_MS,
  computeMetricsDeltas,
  getSkillXpProgress,
  getSyncCooldownRemainingMs,
  isProfileSyncStale,
  migrateProfileToV2,
  resetAllProfileOverridesToSynced,
  resetProfileFieldValueToSynced,
} from "@/lib/profile-sync-model";
import { mergeImportedProfileDraft, normalizeIdleMmoProfileImport } from "@/lib/profile-import";

describe("profile sync v2 model and bug regressions", () => {
  let store: Map<string, string>;

  beforeEach(() => {
    store = new Map<string, string>();
    Object.defineProperty(globalThis, "localStorage", {
      configurable: true,
      writable: true,
      value: {
        getItem: vi.fn((key: string) => (store.has(key) ? store.get(key)! : null)),
        setItem: vi.fn((key: string, value: string) => store.set(key, String(value))),
        removeItem: vi.fn((key: string) => store.delete(key)),
        clear: vi.fn(() => store.clear()),
        key: vi.fn(() => null),
        length: 0,
      } as unknown as Storage,
    });
  });

  it("preserves individual manual skill edits on re-import while updating skill XP and other skills", () => {
    const base = createDefaultProfile("Skiller");
    const first = mergeImportedProfileDraft(
      base,
      normalizeIdleMmoProfileImport({
        hash: "HashSkillTest1234",
        importedAt: "2026-12-20T00:00:00.000Z",
        information: {
          character: {
            name: "Skiller",
            skills: {
              woodcutting: { level: 80, experience: 2_000_000 },
              mining: { level: 70, experience: 1_000_000 },
            },
          },
        },
      }),
      "2026-12-20T00:00:00.000Z",
    ).profile;

    const manuallyEdited: CharacterProfile = {
      ...first,
      skills: {
        ...first.skills,
        woodcutting: { ...first.skills.woodcutting!, level: 95 },
      },
      overrides: {
        ...(first.overrides || {}),
        "skills.woodcutting.level": { value: 95, updatedAt: "2026-12-21T00:00:00.000Z" },
      },
    };

    const reimported = mergeImportedProfileDraft(
      manuallyEdited,
      normalizeIdleMmoProfileImport({
        hash: "HashSkillTest1234",
        importedAt: "2026-12-22T00:00:00.000Z",
        information: {
          character: {
            name: "Skiller",
            skills: {
              woodcutting: { level: 84, experience: 3_100_000 },
              mining: { level: 75, experience: 1_500_000 },
            },
          },
        },
      }),
      "2026-12-22T00:00:00.000Z",
    );

    expect(reimported.profile.skills.woodcutting?.level).toBe(95);
    expect(reimported.profile.skills.woodcutting?.experience).toBe(3_100_000);
    expect(reimported.profile.skills.mining?.level).toBe(75);
    expect(reimported.profile.synced?.values["skills.woodcutting.level"]).toBe(84);
    expect(reimported.skippedManualPaths).toContain("skills.woodcutting.level");

    const reset = resetProfileFieldValueToSynced(reimported.profile, "skills.woodcutting.level");
    expect(reset.skills.woodcutting?.level).toBe(84);
    expect(reset.overrides?.["skills.woodcutting.level"]).toBeUndefined();
  });

  it("preserves explicit manual 0, empty string, and 'Standard' values across re-import", () => {
    const base = createDefaultProfile("ZeroHero");
    const edited: CharacterProfile = {
      ...base,
      magicFind: { ...base.magicFind, combat: 0 },
      notes: "",
      pet: { ...base.pet, quality: "Standard" },
      overrides: {
        "magicFind.combat": { value: 0, updatedAt: "2026-12-20T00:00:00.000Z" },
        notes: { value: "", updatedAt: "2026-12-20T00:00:00.000Z" },
        "pet.quality": { value: "Standard", updatedAt: "2026-12-20T00:00:00.000Z" },
      },
    };

    const merged = mergeImportedProfileDraft(
      edited,
      {
        name: "ZeroHero",
        magicFind: { ...base.magicFind, combat: 15 },
        notes: "Incoming note",
        pet: { ...base.pet, quality: "EPIC" },
        importSource: { importedSections: ["information"], missingOrPrivate: [] },
      },
      "2026-12-21T00:00:00.000Z",
    );

    expect(merged.profile.magicFind.combat).toBe(0);
    expect(merged.profile.notes).toBe("");
    expect(merged.profile.pet.quality).toBe("Standard");
    expect(merged.skippedManualPaths).toEqual(
      expect.arrayContaining(["magicFind.combat", "notes", "pet.quality"]),
    );
  });

  it("clears resolved missingOrPrivate warnings on a subsequent full sync", () => {
    const base = createDefaultProfile("WarnClear");
    const withWarning: CharacterProfile = {
      ...base,
      importSource: {
        ...base.importSource,
        mode: "imported",
        importedSections: ["information"],
        missingOrPrivate: ["metrics", "museum"],
      },
    };

    const refreshed = mergeImportedProfileDraft(
      withWarning,
      {
        name: "WarnClear",
        importSource: {
          importedSections: ["information", "metrics", "museum"],
          missingOrPrivate: [],
        },
      },
      "2026-12-22T00:00:00.000Z",
    );

    expect(refreshed.profile.importSource.missingOrPrivate).toEqual([]);
    expect(refreshed.profile.importSource.importedSections).toEqual(["information", "metrics", "museum"]);
  });

  it("persists public characterHash and resets paired bartering overrides cleanly", () => {
    const base = createDefaultProfile("BarterSync");
    const first = mergeImportedProfileDraft(
      base,
      normalizeIdleMmoProfileImport({
        hash: "PublicCharHash_987654",
        importedAt: "2026-12-20T00:00:00.000Z",
        information: {
          character: {
            name: "BarterSync",
            skills: { bartering: { level: 80, experience: 2_000_000 } },
          },
        },
      }),
      "2026-12-20T00:00:00.000Z",
    ).profile;

    expect(first.importSource.characterHash).toBe("PublicCharHash_987654");
    expect(first.synced?.characterHash).toBe("PublicCharHash_987654");

    const overridden: CharacterProfile = {
      ...first,
      boosts: { ...first.boosts, barteringLevel: 50 },
      skills: { ...first.skills, bartering: { level: 50, experience: 2_000_000 } },
      overrides: {
        "boosts.barteringLevel": { value: 50, updatedAt: "2026-12-21T00:00:00.000Z" },
        "skills.bartering.level": { value: 50, updatedAt: "2026-12-21T00:00:00.000Z" },
      },
    };

    const resetAll = resetAllProfileOverridesToSynced(overridden);
    expect(resetAll.boosts.barteringLevel).toBe(80);
    expect(resetAll.skills.bartering?.level).toBe(80);
    expect(resetAll.overrides).toEqual({});
    expect(resetAll.importSource.mode).toBe("imported");
  });

  it("migrates legacy v1 profiles safely, creates backup key, and backfills hash from cache", () => {
    const legacy = {
      schemaVersion: 1,
      activeProfileId: "p1",
      profiles: [
        {
          ...createDefaultProfile("LegacyMain"),
          schemaVersion: 1,
          id: "p1",
          name: "LegacyMain",
          levels: { ...createDefaultProfile().levels, combat: 65, totalLevel: 900 },
          importSource: {
            mode: "mixed",
            characterHashTail: "shTail123456",
            importedAt: "2026-12-10T00:00:00.000Z",
            importedSections: ["information"],
            missingOrPrivate: [],
            notes: "",
          },
          fieldSources: {
            "levels.combat": { source: "manual", updatedAt: "2026-12-11T00:00:00.000Z" },
            "levels.totalLevel": { source: "imported", updatedAt: "2026-12-10T00:00:00.000Z" },
          },
        },
      ],
    };
    const rawV1 = JSON.stringify(legacy);
    store.set(PROFILE_STORAGE_KEY, rawV1);
    store.set(
      "zenith.profileImport.cache.v1",
      JSON.stringify([
        {
          characterHash: "FullHashWith_shTail123456",
          characterHashTail: "shTail123456",
          timestamp: Date.now(),
        },
      ]),
    );

    const loaded = readStoredProfilesState();
    expect(store.get(PROFILE_STORAGE_BACKUP_V1_KEY)).toBe(rawV1);
    expect(loaded.needsWrite).toBe(true);
    expect(loaded.state.schemaVersion).toBe(2);
    const p = loaded.state.profiles[0]!;
    expect(p.overrides?.["levels.combat"]?.value).toBe(65);
    expect(p.synced?.values["levels.totalLevel"]).toBe(900);
    expect(p.importSource.characterHash).toBe("FullHashWith_shTail123456");
    expect(isStarterProfile(migrateProfileToV2(createDefaultProfile("Main Character")))).toBe(true);
  });

  it("tracks metrics deltas only when metrics actually change", () => {
    const base = createDefaultProfile("MetricsHero");
    const first = mergeImportedProfileDraft(
      base,
      {
        name: "MetricsHero",
        metricsSnapshot: {
          endpointUpdatedAt: "2026-12-20T00:00:00.000Z",
          categories: { combat: { kills: 100, deaths: 2 } },
        },
        importSource: { importedSections: ["information", "metrics"], missingOrPrivate: [] },
      },
      "2026-12-20T00:00:00.000Z",
    ).profile;

    const unchanged = mergeImportedProfileDraft(
      first,
      {
        name: "MetricsHero",
        metricsSnapshot: {
          endpointUpdatedAt: "2026-12-20T00:00:00.000Z",
          categories: { combat: { kills: 100, deaths: 2 } },
        },
        importSource: { importedSections: ["information", "metrics"], missingOrPrivate: [] },
      },
      "2026-12-20T01:00:00.000Z",
    ).profile;
    expect(unchanged.synced?.previousMetricsSnapshot).toBeUndefined();

    const updated = mergeImportedProfileDraft(
      unchanged,
      {
        name: "MetricsHero",
        metricsSnapshot: {
          endpointUpdatedAt: "2026-12-21T00:00:00.000Z",
          categories: { combat: { kills: 145, deaths: 2 } },
        },
        importSource: { importedSections: ["information", "metrics"], missingOrPrivate: [] },
      },
      "2026-12-21T00:00:00.000Z",
    ).profile;

    const deltas = computeMetricsDeltas(updated.metricsSnapshot, updated.synced?.previousMetricsSnapshot);
    expect(deltas.combat?.kills?.delta).toBe(45);
    expect(deltas.combat?.deaths?.delta).toBe(0);
  });

  it("computes skill XP progress, sync staleness, and cooldown cleanly", () => {
    const lv95 = getSkillXpProgress(95, 11_037_392);
    expect(lv95).not.toBeNull();
    expect(lv95?.isAscendedOrMax).toBe(false);
    expect(lv95?.percent).toBeGreaterThan(90);
    expect(lv95?.xpRemaining).toBe(11_111_639 - 11_037_392);

    const lv120 = getSkillXpProgress(120, 35_000_000);
    expect(lv120?.isAscendedOrMax).toBe(true);
    expect(lv120?.percent).toBe(100);

    const nowMs = Date.parse("2026-12-30T12:00:00.000Z");
    const syncedProfile = {
      ...createDefaultProfile("Timed"),
      importSource: {
        ...createDefaultProfile("Timed").importSource,
        characterHash: "HashTimed_123456",
        refreshedAt: new Date(nowMs - 3 * 60 * 1000).toISOString(),
      },
    };
    expect(getSyncCooldownRemainingMs(syncedProfile, nowMs, SYNC_HASH_COOLDOWN_MS)).toBe(7 * 60 * 1000);
    expect(isProfileSyncStale(syncedProfile, nowMs, SYNC_STALE_AFTER_MS)).toBe(false);

    const staleProfile = {
      ...syncedProfile,
      importSource: {
        ...syncedProfile.importSource,
        refreshedAt: new Date(nowMs - 25 * 60 * 60 * 1000).toISOString(),
      },
    };
    expect(isProfileSyncStale(staleProfile, nowMs, SYNC_STALE_AFTER_MS)).toBe(true);
    expect(getSyncCooldownRemainingMs(staleProfile, nowMs, SYNC_HASH_COOLDOWN_MS)).toBe(0);
  });
});
