import { describe, expect, it } from "vitest";
import {
  mergeImportedProfileDraft,
  normalizeIdleMmoProfileImport,
} from "@/lib/profile-import";
import { createDefaultProfile, getProfileSkillLevel } from "@/lib/profiles";

describe("Profile Bartering & Skill Import Contracts", () => {
  it("extracts boosts.barteringLevel from character.skills.bartering during normalization", () => {
    const draft = normalizeIdleMmoProfileImport({
      hash: "VM29l7kQZZ0JbQ80q6WD",
      information: {
        character: {
          name: "BarterTester",
          class: "MIGHTY",
          total_level: 2650,
          skills: {
            bartering: { experience: 11037392, level: 95 },
            "village-mastery": { experience: 500000, level: 62 },
            slayer: { experience: 900000, level: 74 },
          },
          stats: {
            combat: { experience: 0, level: 100 },
          },
        },
      },
    });

    expect(draft.boosts?.barteringLevel).toBe(95);
    expect(draft.skills?.bartering?.level).toBe(95);
    expect(draft.skills?.["village-mastery"]?.level).toBe(62);
    expect(draft.skills?.slayer?.level).toBe(74);
  });

  it("clamps barteringLevel at 100 when API skill level includes ascension", () => {
    const draft = normalizeIdleMmoProfileImport({
      information: {
        character: {
          name: "AscendedBarter",
          skills: {
            bartering: { experience: 50000000, level: 112 },
          },
        },
      },
    });

    expect(draft.boosts?.barteringLevel).toBe(100);
  });

  it("populates boosts.barteringLevel when merging both fresh and cached drafts missing boosts.barteringLevel", () => {
    const base = createDefaultProfile("New Character");
    const freshDraft = normalizeIdleMmoProfileImport({
      information: {
        character: {
          name: "FreshChar",
          skills: {
            bartering: { level: 95, experience: 11037392 },
          },
        },
      },
    });

    const freshMerge = mergeImportedProfileDraft(base, freshDraft, "2026-12-06T12:00:00.000Z");
    expect(freshMerge.profile.boosts.barteringLevel).toBe(95);
    expect(freshMerge.profile.fieldSources["boosts.barteringLevel"]?.source).toBe("imported");

    // Simulate older cached Worker draft that has skills.bartering but omitted boosts.barteringLevel
    const legacyCachedDraft = {
      name: "CachedChar",
      skills: {
        bartering: { level: 84, experience: 3000000 },
        "village-mastery": { level: 55, experience: 200000 },
        slayer: { level: 70, experience: 700000 },
      },
    };

    const cachedMerge = mergeImportedProfileDraft(base, legacyCachedDraft, "2026-12-06T12:05:00.000Z");
    expect(cachedMerge.profile.boosts.barteringLevel).toBe(84);
    expect(cachedMerge.profile.fieldSources["boosts.barteringLevel"]?.source).toBe("imported");
    expect(getProfileSkillLevel(cachedMerge.profile, "village-mastery")).toBe(55);
    expect(getProfileSkillLevel(cachedMerge.profile, "slayer")).toBe(70);
  });

  it("preserves manual boosts.barteringLevel edits on re-import", () => {
    const base = createDefaultProfile("ManualBarter");
    const edited = {
      ...base,
      boosts: { ...base.boosts, barteringLevel: 42 },
      fieldSources: {
        ...base.fieldSources,
        "boosts.barteringLevel": {
          source: "manual" as const,
          updatedAt: "2026-12-06T10:00:00.000Z",
        },
      },
    };

    const reimported = mergeImportedProfileDraft(
      edited,
      {
        name: "ManualBarter",
        skills: { bartering: { level: 95, experience: "" } },
      },
      "2026-12-06T12:10:00.000Z",
    );

    expect(reimported.profile.boosts.barteringLevel).toBe(42);
    expect(reimported.skippedManualPaths).toContain("boosts.barteringLevel");
  });
});
