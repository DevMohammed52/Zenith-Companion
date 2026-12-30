import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  PROFILE_STORAGE_KEY,
  buildPrePaintProfileSetupScript,
  isStarterProfile,
} from "@/lib/profile-starter";
import {
  advanceProfileDailyStreak,
  createDefaultProfile,
  getProfileSkillInputLevel,
  getProfileSkillLevel,
  getProfileStorageKey,
  readProfileScopedStorage,
  readStoredProfilesState,
  reconcileProfilesDailyStreak,
  shouldUseLegacyProfileStorageFallback,
  type CharacterProfile,
} from "@/lib/profiles";
import { normalizeIdleMmoProfileImport } from "@/lib/profile-import";
import { normalizeIdleMmoProfileImport as normalizeWorkerProfileImport } from "../../cloudflare/profile-import-worker/src/normalize.mjs";
import {
  deriveProfileWritePatch,
  type PetDatabaseRecord,
  type ProfileItemRecord,
} from "@/lib/profile-calculations";
import { saveCachedProfileImport, getCachedProfileImport } from "@/lib/profile-import-cache";

describe("ProfileDomain unified contracts", () => {
  let store: Map<string, string>;

  beforeEach(() => {
    store = new Map<string, string>();
    const fakeStorage = {
      getItem: vi.fn((key: string) => (store.has(key) ? store.get(key)! : null)),
      setItem: vi.fn((key: string, value: string) => {
        store.set(key, String(value));
      }),
      removeItem: vi.fn((key: string) => {
        store.delete(key);
      }),
      clear: vi.fn(() => store.clear()),
      key: vi.fn(() => null),
      length: 0,
    } as unknown as Storage;

    Object.defineProperty(globalThis, "localStorage", {
      configurable: true,
      writable: true,
      value: fakeStorage,
    });
    Object.defineProperty(globalThis, "window", {
      configurable: true,
      writable: true,
      value: {
        dispatchEvent: vi.fn(),
      },
    });
  });

  describe("pre-paint script & isStarterProfile parity", () => {
    function runPrePaintProfileScript(storedValue: string | null) {
      if (storedValue !== null) {
        store.set(PROFILE_STORAGE_KEY, storedValue);
      } else {
        store.delete(PROFILE_STORAGE_KEY);
      }
      const d = { dataset: { profileSetup: "unset" } };
      const runner = new Function("d", "localStorage", buildPrePaintProfileSetupScript());
      runner(d, globalThis.localStorage);
      return d.dataset.profileSetup;
    }

    it("evaluates starter and configured profiles identically between SSR pre-paint script and runtime predicate", () => {
      expect(runPrePaintProfileScript(null)).toBe("needed");

      const starter = createDefaultProfile("Main Character");
      expect(isStarterProfile(starter)).toBe(true);
      expect(
        runPrePaintProfileScript(JSON.stringify({ activeProfileId: starter.id, profiles: [starter] })),
      ).toBe("needed");

      const cases: Array<{ label: string; mutate: (base: CharacterProfile) => CharacterProfile }> = [
        { label: "renamed", mutate: (p) => ({ ...p, name: "D3vxGh0st" }) },
        { label: "class changed", mutate: (p) => ({ ...p, className: "Smelter" }) },
        { label: "combat leveled", mutate: (p) => ({ ...p, levels: { ...p.levels, combat: 50 } }) },
        { label: "bartering raised", mutate: (p) => ({ ...p, boosts: { ...p.boosts, barteringLevel: 25 } }) },
        {
          label: "imported section",
          mutate: (p) => ({
            ...p,
            importSource: { ...p.importSource, mode: "imported", importedSections: ["information"] },
          }),
        },
        {
          label: "manual fieldSource",
          mutate: (p) => ({
            ...p,
            fieldSources: { notes: { source: "manual", updatedAt: "2026-12-07T00:00:00.000Z" } },
          }),
        },
      ];

      for (const testCase of cases) {
        const modified = testCase.mutate(createDefaultProfile("Main Character"));
        expect(isStarterProfile(modified), testCase.label).toBe(false);
        expect(
          runPrePaintProfileScript(JSON.stringify({ activeProfileId: modified.id, profiles: [modified] })),
          testCase.label,
        ).toBe("ready");
      }
    });
  });

  describe("profile-scoped storage & main-only legacy fallback", () => {
    it("falls back to legacy unscoped key for null or main profile, never for alt profiles", () => {
      const legacyKey = "zenith_forge_planner_v1";
      store.set(legacyKey, JSON.stringify({ lines: ["legacy_main_line"] }));

      const main = createDefaultProfile("Main Hero");
      main.kind = "main";
      const alt = createDefaultProfile("Alt Crafter");
      alt.kind = "alt";

      expect(shouldUseLegacyProfileStorageFallback(null)).toBe(true);
      expect(shouldUseLegacyProfileStorageFallback(main)).toBe(true);
      expect(shouldUseLegacyProfileStorageFallback(alt)).toBe(false);

      expect(readProfileScopedStorage(legacyKey, null)).toContain("legacy_main_line");
      expect(readProfileScopedStorage(legacyKey, main)).toContain("legacy_main_line");
      expect(readProfileScopedStorage(legacyKey, alt)).toBeNull();

      // Explicit scoped data takes precedence over legacy data
      store.set(getProfileStorageKey(legacyKey, main.id), JSON.stringify({ lines: ["scoped_main"] }));
      store.set(getProfileStorageKey(legacyKey, alt.id), JSON.stringify({ lines: ["scoped_alt"] }));
      expect(readProfileScopedStorage(legacyKey, main)).toContain("scoped_main");
      expect(readProfileScopedStorage(legacyKey, alt)).toContain("scoped_alt");
    });
  });

  describe("shared .mjs Worker normalizer contract", () => {
    it("shares core normalization cleanly with cloudflare/profile-import-worker/src/normalize.mjs", () => {
      const rawInput = {
        hash: "TestCharacterHash_12345",
        importedAt: "2026-12-07T12:00:00.000Z",
        information: {
          character: {
            name: "SmeltKing",
            class: "BLACK_SMITH",
            total_level: 1200,
            skills: {
              smelting: { level: 100, ascension_level: 46, experience: 161484162 },
              bartering: { level: 82, experience: 2800000 },
              "guild-mastery": { level: 40, experience: 500000 },
            },
            stats: {
              combat: { level: 100, experience: 17878925 },
              strength: { level: 90, experience: 5000000 },
            },
          },
        },
        museum: {
          status: "imported",
          sourceHashTail: "rHash_12345",
          importedAt: "2026-12-07T12:00:00.000Z",
          items: [
            { category: "COLLECTIBLES", id: 1, name: "Relic", quantity: 2 },
          ],
        },
      };

      const workerDraft = normalizeWorkerProfileImport(rawInput);
      const appDraft = normalizeIdleMmoProfileImport(rawInput);

      expect(appDraft.className).toBe("Blacksmith");
      expect(appDraft.className).toBe(workerDraft.className);
      expect(appDraft.levels?.combat).toBe(102);
      expect(appDraft.levels?.combat).toBe(workerDraft.levels.combat);
      expect(appDraft.boosts?.barteringLevel).toBe(82);
      expect(appDraft.skills?.smelting?.level).toBe(146);
      expect(appDraft.importSource?.characterHashDigest).toBe(workerDraft.importSource.characterHashDigest);
      expect(appDraft.museum?.items).toHaveLength(1);
    });

    it("unifies museum alt isolation across cache and profiles sanitization", () => {
      saveCachedProfileImport("RootHash123456", {
        rootHashTail: "RootHash1234",
        characters: [
          {
            role: "root",
            name: "MainChar",
            draft: {
              name: "MainChar",
              importSource: { mode: "imported", characterHashTail: "RootHash1234", importedSections: ["information", "museum"], missingOrPrivate: [], notes: "" },
              museum: {
                status: "imported",
                sourceHashTail: "RootHash1234",
                importedAt: "2026-12-07T00:00:00.000Z",
                pageCount: 1,
                itemCount: 1,
                pagination: { currentPage: 1, lastPage: 1, fetchedPages: [1], failedPages: [] },
                missingOrPrivate: [],
                items: [{ category: "PETS", id: 1, name: "Pet", quantity: 1, imageUrl: "" }],
              },
            },
          },
          {
            role: "visible_alt",
            name: "AltChar",
            draft: {
              name: "AltChar",
              importSource: { mode: "imported", characterHashTail: "AltHash99999", importedSections: ["information", "museum"], missingOrPrivate: [], notes: "" },
              museum: {
                status: "imported",
                sourceHashTail: "RootHash1234",
                importedAt: "2026-12-07T00:00:00.000Z",
                pageCount: 1,
                itemCount: 1,
                pagination: { currentPage: 1, lastPage: 1, fetchedPages: [1], failedPages: [] },
                missingOrPrivate: [],
                items: [{ category: "PETS", id: 1, name: "Pet", quantity: 1, imageUrl: "" }],
              },
            },
          },
        ],
      });

      const cached = getCachedProfileImport("RootHash123456");
      expect(cached?.result.characters?.[0].draft?.museum).toBeDefined();
      expect(cached?.result.characters?.[1].draft?.museum).toBeUndefined();
      expect(cached?.result.characters?.[1].draft?.importSource?.importedSections).toEqual(["information"]);
    });
  });

  describe("skill lookup consolidation & hydration dailyStreak advancement", () => {
    it("resolves hyphen/underscore skill keys consistently between input lookup and calculator lookup", () => {
      const profile = createDefaultProfile("Tester");
      profile.skills = {
        "guild-mastery": { level: 34, experience: 1000 },
        woodcutting: { level: 92, experience: 8000000 },
      };

      expect(getProfileSkillInputLevel(profile.skills, "guild_mastery")).toBe(34);
      expect(getProfileSkillLevel(profile, "guild_mastery")).toBe(34);
      expect(getProfileSkillInputLevel(profile.skills, "woodcutting")).toBe(92);
      expect(getProfileSkillLevel(profile, "woodcutting")).toBe(92);
      expect(getProfileSkillInputLevel(profile.skills, "mining")).toBe("");
      expect(getProfileSkillLevel(profile, "mining")).toBeNull();
    });

    it("does not mutate starter profiles during hydration while auto-advancing configured stale streaks", () => {
      const starter = createDefaultProfile("Main Character");
      expect(advanceProfileDailyStreak(starter, "2026-12-07").changed).toBe(false);
      expect(isStarterProfile(starter)).toBe(true);

      const configured = createDefaultProfile("Grinder");
      configured.magicFind = {
        combat: 0,
        dungeon: 5,
        worldBoss: 1,
        dailyStreak: 19,
        dailyStreakLastAutoDate: "2026-12-05",
      };
      configured.fieldSources = { name: { source: "manual", updatedAt: "2026-12-05T00:00:00.000Z" } };

      const reconciled = reconcileProfilesDailyStreak(
        { schemaVersion: 1, activeProfileId: configured.id, profiles: [configured] },
        "2026-12-07",
      );
      expect(reconciled.changed).toBe(true);
      expect(reconciled.state.profiles[0].magicFind.dailyStreak).toBe(21);
      expect(reconciled.state.profiles[0].magicFind.combat).toBe(2);
      expect(reconciled.state.profiles[0].magicFind.dungeon).toBe(5);
      expect(reconciled.state.profiles[0].magicFind.worldBoss).toBe(2);
      expect(reconciled.state.profiles[0].magicFind.dailyStreakLastAutoDate).toBe("2026-12-07");

      // readStoredProfilesState integrates hydration rollover automatically
      store.set(
        PROFILE_STORAGE_KEY,
        JSON.stringify({ schemaVersion: 1, activeProfileId: configured.id, profiles: [configured] }),
      );
      const loaded = readStoredProfilesState();
      expect(loaded.needsWrite).toBe(true);
      expect(loaded.state.profiles[0].magicFind.dailyStreak).toBeGreaterThanOrEqual(21);
    });
  });

  describe("write-time derivation without mount overwrites", () => {
    const sampleItems: Record<string, ProfileItemRecord> = {
      "Iron Sword": {
        name: "Iron Sword",
        type: "SWORD",
        stats: { attack_power: 12 },
      },
    };
    const samplePet: PetDatabaseRecord = {
      name: "Ember Cub",
      quality: "EPIC",
      stats: {
        attack_power: { base: 10, per_level: 1 },
      },
    };

    it("derives non-manual secondary stats and preserves manual overrides across input edits", () => {
      const profile = createDefaultProfile("Knight");
      profile.fieldSources["secondaryStats.damage"] = {
        source: "manual",
        updatedAt: "2026-12-07T00:00:00.000Z",
      };
      profile.overrides = {
        ...(profile.overrides || {}),
        "secondaryStats.damage": { value: 777, updatedAt: "2026-12-07T00:00:00.000Z" },
      };
      profile.secondaryStats.damage = 777;

      const derived = deriveProfileWritePatch(
        profile,
        { levels: { ...profile.levels, strength: 10 }, gear: { ...profile.gear, weapon: "Iron Sword" } },
        { itemByName: sampleItems, selectedPet: samplePet, petDbMasteryLevels: [] },
      );

      expect(derived.patch.secondaryStats?.attackPower).toBe(36); // round(10 * 2.4) + 12
      expect(derived.patch.secondaryStats?.damage).toBe(777); // manual override preserved
      expect(derived.calculatedFieldPaths).toContain("secondaryStats.attackPower");
      expect(derived.calculatedFieldPaths).not.toContain("secondaryStats.damage");
    });

    it("derives non-manual pet stats on pet formula/mastery edits and preserves manual pet stats", () => {
      const profile = createDefaultProfile("Tamer");
      profile.pet = {
        species: "Ember Cub",
        quality: "EPIC",
        level: 1,
        evolution: 0,
        stats: {
          agility: 44,
          accuracy: "",
          protection: "",
          attackPower: 10,
          movementSpeed: "",
          maxHealth: "",
          maxStamina: "",
          criticalDamage: "",
          criticalChance: "",
        },
        notes: "",
      };
      profile.fieldSources["pet.stats.agility"] = {
        source: "manual",
        updatedAt: "2026-12-07T00:00:00.000Z",
      };
      profile.overrides = {
        ...(profile.overrides || {}),
        "pet.stats.agility": { value: 44, updatedAt: "2026-12-07T00:00:00.000Z" },
      };

      const derived = deriveProfileWritePatch(
        profile,
        { pet: { ...profile.pet, level: 11 } },
        { itemByName: sampleItems, selectedPet: samplePet, petDbMasteryLevels: [], explicitFieldPaths: ["pet.level"] },
      );

      expect(derived.patch.pet?.stats.attackPower).toBe(20);
      expect(derived.patch.pet?.stats.agility).toBe(44); // manual pet stat preserved
      expect(derived.calculatedFieldPaths).toContain("pet.stats.attackPower");
      expect(derived.calculatedFieldPaths).not.toContain("pet.stats.agility");
      expect(derived.patch.secondaryStats?.agility).toBe(46); // round(1 * 2.4) + 44
      expect(derived.patch.secondaryStats?.attackPower).toBe(22); // round(1 * 2.4) + 20
    });

    it("skips overwriting secondaryStats when gear is equipped but item catalog has not loaded yet", () => {
      const profile = createDefaultProfile("Geared");
      profile.gear.weapon = "Iron Sword";
      profile.secondaryStats.attackPower = 500;

      const derived = deriveProfileWritePatch(
        profile,
        { levels: { ...profile.levels, strength: 15 } },
        { itemByName: {}, selectedPet: undefined, petDbMasteryLevels: [] },
      );

      expect(derived.patch.secondaryStats).toBeUndefined();
    });
  });
});
