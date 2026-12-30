"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import rawMaterials from "@/data/normalized-forge-materials.json";
import {
  getProfileStorageKey,
  readProfileScopedStorage,
  shouldUseLegacyProfileStorageFallback,
  useProfiles,
  type CharacterProfile,
} from "@/lib/profiles";
import { resolveEffectiveLoadout } from "@/lib/loadout";
import { usePreferences } from "@/lib/preferences";
import { useCatalogData } from "@/context/DataContext";
import { getSafeMarketPrice } from "@/lib/market-pricing";
import { ASCENSION_BUFFS, getAssaultBuff, type AssaultRank } from "@/lib/skill-profit";
import {
  FORGE_OWNED_STORAGE_KEY,
  FORGE_OWNED_SYNC_EVENT,
  type CalculatedLessonMaterial,
  type ForgeLessonCategory,
  type ForgeLessonMaterial,
  type ForgeLessonSort,
  type GoalEstimateResult,
  type LessonSessionSummary,
  type QueuedLessonItem,
} from "../types";

import {
  MAX_OFFLINE_SECONDS,
  calculateGoalEstimate,
  calculateLessonMaterialEfficiency,
  calculateProjectedLevel,
  calculateSessionBatchCapacity,
  calculateSessionSummary,
  clearGoalEstimateCache,
  detectProfileForgeAscension,
  detectProfileForgeLevel,
  detectProfileForgeXp,
  getDefaultForgeSessionDuration,
  xpTable,
} from "@/lib/forge-lesson-math";

export {
  FORGE_OWNED_STORAGE_KEY,
  MAX_OFFLINE_SECONDS,
  calculateGoalEstimate,
  calculateLessonMaterialEfficiency,
  calculateProjectedLevel,
  calculateSessionBatchCapacity,
  calculateSessionSummary,
  clearGoalEstimateCache,
  detectProfileForgeAscension,
  detectProfileForgeLevel,
  detectProfileForgeXp,
  getDefaultForgeSessionDuration,
};
export const FORGE_LESSON_QUEUE_STORAGE_KEY = "zenith_forge_lesson_queue_v1";
export const FORGE_LESSON_DURATION_STORAGE_KEY = "zenith_forge_lesson_duration_v1";
export const FORGE_LESSON_BUFFS_STORAGE_KEY = "zenith_forge_lesson_buffs_v1";
export const FORGE_LESSON_GOAL_STORAGE_KEY = "zenith_forge_lesson_goal_v1";

function useSafeProfiles() {
  try {
    return useProfiles();
  } catch {
    return { activeProfile: null, updateProfile: () => {} } as any;
  }
}

function useSafePreferences() {
  try {
    return usePreferences();
  } catch {
    return { preferences: { membership: false } } as any;
  }
}

function useSafeData() {
  try {
    return useCatalogData();
  } catch {
    return { marketData: null } as any;
  }
}

function readScopedStorage<T>(baseKey: string, profile: CharacterProfile | null | undefined, fallback: T): T {
  try {
    const raw = readProfileScopedStorage(baseKey, profile);
    if (raw) {
      return JSON.parse(raw);
    }
  } catch {}
  return fallback;
}

function readScopedLevel(profile: CharacterProfile | null | undefined): number {
  const fromProfile = detectProfileForgeLevel(profile);
  if (fromProfile > 1) return fromProfile;
  try {
    const stored = readProfileScopedStorage("zenith_forge_lesson_level", profile);
    if (stored) {
      const parsed = parseInt(stored, 10);
      if (!Number.isNaN(parsed) && parsed >= 1 && parsed <= 100) return parsed;
    }
  } catch {}
  return fromProfile || 1;
}

function readScopedGoal(profile: CharacterProfile | null | undefined, currentLevel: number): number {
  try {
    const stored = readProfileScopedStorage(FORGE_LESSON_GOAL_STORAGE_KEY, profile);
    if (stored) {
      const parsed = parseInt(stored, 10);
      if (!Number.isNaN(parsed) && parsed >= 1 && parsed <= 100) {
        return Math.max(parsed, Math.min(100, currentLevel + 1));
      }
    }
  } catch {}
  return Math.min(100, currentLevel + 1);
}

export function useForgeLessons() {
  const { activeProfile, updateProfile } = useSafeProfiles();
  const { preferences } = useSafePreferences();
  const { marketData } = useSafeData();
  const baseLoadout = useMemo(
    () => resolveEffectiveLoadout({ activeProfile, preferences }),
    [activeProfile, preferences],
  );
  const configuredProfile = baseLoadout.configuredProfile;
  const activeProfileId = activeProfile?.id;
  const activeProfileRef = useRef(activeProfile);
  activeProfileRef.current = activeProfile;
  const buffsStorageKey = useMemo(
    () => getProfileStorageKey(FORGE_LESSON_BUFFS_STORAGE_KEY, activeProfileId),
    [activeProfileId],
  );

  // 1. Level detection with profile sync and local storage persistence
  const [forgeLevel, setForgeLevelState] = useState<number>(() => {
    return readScopedLevel(activeProfile);
  });
  const [targetGoalLevel, setTargetGoalLevelState] = useState<number>(() => {
    return readScopedGoal(activeProfile, forgeLevel);
  });

  const profileSyncTimerRef = useRef<NodeJS.Timeout | null>(null);

  const setForgeLevel = useCallback((lvl: number) => {
    const clamped = Math.max(1, Math.min(100, Math.floor(lvl)));
    setForgeLevelState(clamped);
    setTargetGoalLevelState((prev) => (prev <= clamped ? Math.min(100, clamped + 1) : prev));
    if (typeof window !== "undefined") {
      try {
        const key = getProfileStorageKey("zenith_forge_lesson_level", activeProfile?.id);
        localStorage.setItem(key, String(clamped));
      } catch {}
    }

    // Debounce writing to global profile context to eliminate render stutter on stepping
    if (profileSyncTimerRef.current) {
      clearTimeout(profileSyncTimerRef.current);
    }

    if (configuredProfile && typeof updateProfile === "function") {
      const targetProfileId = configuredProfile.id;
      const targetSkills = configuredProfile.skills;
      profileSyncTimerRef.current = setTimeout(() => {
        try {
          updateProfile(
            targetProfileId,
            {
              skills: {
                ...targetSkills,
                forge: {
                  ...(targetSkills?.forge || { experience: 0 }),
                  level: clamped,
                },
              },
            },
            { fieldPaths: ["skills.forge.level"] },
          );
        } catch {}
      }, 400);
    }
  }, [activeProfile?.id, configuredProfile, updateProfile]);

  const setTargetGoalLevel = useCallback((lvl: number) => {
    const clamped = Math.max(1, Math.min(100, Math.floor(lvl)));
    setTargetGoalLevelState(clamped);
    if (typeof window !== "undefined") {
      try {
        const key = getProfileStorageKey(FORGE_LESSON_GOAL_STORAGE_KEY, activeProfile?.id);
        localStorage.setItem(key, String(clamped));
      } catch {}
    }
  }, [activeProfile?.id]);

  useEffect(() => {
    return () => {
      if (profileSyncTimerRef.current) {
        clearTimeout(profileSyncTimerRef.current);
      }
    };
  }, []);

  const detectedXp = useMemo(() => {
    return detectProfileForgeXp(activeProfile);
  }, [activeProfile]);

  const profileForgeLevel = useMemo(() => {
    return detectProfileForgeLevel(activeProfile);
  }, [activeProfile]);

  const isProfileLevelSynced = useMemo(() => {
    return !configuredProfile || forgeLevel === profileForgeLevel;
  }, [configuredProfile, forgeLevel, profileForgeLevel]);

  const resetToProfileLevel = useCallback(() => {
    if (profileForgeLevel > 0) {
      setForgeLevel(profileForgeLevel);
    }
  }, [profileForgeLevel, setForgeLevel]);

  // Extract progress into current level from cumulative lifetime XP
  const currentLevelXp = useMemo(() => {
    if (!activeProfile || forgeLevel !== profileForgeLevel) return 0;
    const rawXp = detectProfileForgeXp(activeProfile);
    if (!rawXp || rawXp <= 0) return 0;

    const currentLvlEntry = xpTable[String(forgeLevel)];
    if (!currentLvlEntry) return 0;

    if (rawXp >= currentLvlEntry.totalExpToReach) {
      const intoLevel = rawXp - currentLvlEntry.totalExpToReach;
      return Math.min(Math.max(0, currentLvlEntry.expForNextLevel - 1), intoLevel);
    }
    return Math.min(Math.max(0, currentLvlEntry.expForNextLevel - 1), rawXp);
  }, [activeProfile, forgeLevel, profileForgeLevel]);

  const forgeAscensionLevel = useMemo(() => {
    return detectProfileForgeAscension(activeProfile);
  }, [activeProfile]);

  // 2. Buff toggles & Skill-Profit-aligned Loadout inputs (SSR-safe hydration, load persisted overrides in useEffect)
  const [buffsLoadedKey, setBuffsLoadedKey] = useState<string | null>(null);

  const membershipFromPrefs = Boolean(preferences?.membership);
  const [hasMembershipBuff, setHasMembershipBuff] = useState<boolean>(membershipFromPrefs);

  useEffect(() => {
    if (preferences?.membership !== undefined) {
      setHasMembershipBuff(Boolean(preferences.membership));
    }
  }, [preferences?.membership]);

  const [conquestRank, setConquestRank] = useState<AssaultRank>("none");
  const [energizingPoolExp, setEnergizingPoolExp] = useState<number>(0);
  const [ascensionBuffIds, setAscensionBuffIds] = useState<string[]>([]);
  const [manualClassBonus, setManualClassBonus] = useState<boolean>(false);
  const [hasCampaignBuff, setHasCampaignBuff] = useState<boolean>(false);
  const [shrineBuffPercent, setShrineBuffPercent] = useState<number>(0);
  const [hasDailyBlessing, setHasDailyBlessing] = useState<boolean>(false);
  const [customBuffPercent, setCustomBuffPercent] = useState<number>(0);
  const [extraExpBuffPercent, setExtraExpBuffPercent] = useState<number>(0);
  const [extraEffBuffPercent, setExtraEffBuffPercent] = useState<number>(0);

  // Load saved buffs + profile Conquest defaults strictly on client effect (avoids hydration mismatch)
  useEffect(() => {
    const nextSaved = readScopedStorage<{
      conquestRank?: AssaultRank;
      energizingPoolExp?: number;
      ascensionBuffIds?: string[];
      manualClassBonus?: boolean;
      hasCampaignBuff?: boolean;
      hasDailyBlessing?: boolean;
      extraExpBuffPercent?: number;
      extraEffBuffPercent?: number;
    }>(FORGE_LESSON_BUFFS_STORAGE_KEY, activeProfileRef.current, {});
    setConquestRank(nextSaved.conquestRank ?? baseLoadout.profileConquestRank);
    setEnergizingPoolExp(Number(nextSaved.energizingPoolExp) || 0);
    setAscensionBuffIds(Array.isArray(nextSaved.ascensionBuffIds) ? nextSaved.ascensionBuffIds.slice(0, 5) : []);
    setManualClassBonus(Boolean(nextSaved.manualClassBonus));
    setHasCampaignBuff(Boolean(nextSaved.hasCampaignBuff));
    setHasDailyBlessing(Boolean(nextSaved.hasDailyBlessing));
    setExtraExpBuffPercent(Number(nextSaved.extraExpBuffPercent) || 0);
    setExtraEffBuffPercent(Number(nextSaved.extraEffBuffPercent) || 0);
    setBuffsLoadedKey(buffsStorageKey);
  }, [activeProfileId, buffsStorageKey, baseLoadout.profileConquestRank]);

  // Persist Forge buff loadout per active profile after hydration load completes
  useEffect(() => {
    if (buffsLoadedKey !== buffsStorageKey || typeof window === "undefined") return;
    try {
      localStorage.setItem(
        buffsStorageKey,
        JSON.stringify({
          conquestRank,
          energizingPoolExp,
          ascensionBuffIds,
          manualClassBonus,
          hasCampaignBuff,
          hasDailyBlessing,
          extraExpBuffPercent,
          extraEffBuffPercent,
        })
      );
    } catch {}
  }, [
    buffsLoadedKey,
    buffsStorageKey,
    conquestRank,
    energizingPoolExp,
    ascensionBuffIds,
    manualClassBonus,
    hasCampaignBuff,
    hasDailyBlessing,
    extraExpBuffPercent,
    extraEffBuffPercent,
  ]);

  const hasWhatIfOverrides =
    hasMembershipBuff !== baseLoadout.profileMembership ||
    conquestRank !== baseLoadout.profileConquestRank ||
    energizingPoolExp > 0 ||
    ascensionBuffIds.length > 0 ||
    manualClassBonus ||
    hasCampaignBuff ||
    hasDailyBlessing ||
    extraExpBuffPercent > 0 ||
    extraEffBuffPercent > 0;

  const resetLoadoutToProfile = useCallback(() => {
    setHasMembershipBuff(baseLoadout.profileMembership);
    setConquestRank(baseLoadout.profileConquestRank);
    setEnergizingPoolExp(0);
    setAscensionBuffIds([]);
    setManualClassBonus(false);
    setHasCampaignBuff(false);
    setHasDailyBlessing(false);
    setExtraExpBuffPercent(0);
    setExtraEffBuffPercent(0);
  }, [baseLoadout.profileConquestRank, baseLoadout.profileMembership]);

  const toggleAscensionBuff = useCallback((id: string) => {
    setAscensionBuffIds((current) => {
      if (current.includes(id)) return current.filter((item) => item !== id);
      if (current.length >= 5) return current;
      return [...current, id];
    });
  }, []);

  const clearAscensionBuffs = useCallback(() => {
    setAscensionBuffIds([]);
  }, []);

  // Detect Cursed/Forsaken penalty or Blacksmith (+10% EXP, +10% Eff) bonuses
  const profileClassName = String(activeProfile?.className || (activeProfile as any)?.class || "").trim();
  const normalizedClass = profileClassName.toLowerCase();
  const isCursedOrForsaken = normalizedClass.includes("cursed") || normalizedClass.includes("forsaken");
  const isBlacksmith = profileClassName ? normalizedClass.includes("blacksmith") : manualClassBonus;

  const selectedAscensionBuffs = useMemo(
    () =>
      ascensionBuffIds
        .map((id) => ASCENSION_BUFFS.find((b) => b.id === id))
        .filter((b): b is (typeof ASCENSION_BUFFS)[number] => Boolean(b)),
    [ascensionBuffIds]
  );

  const ascensionExpPercent = useMemo(
    () => selectedAscensionBuffs.filter((b) => b.type === "Exp").reduce((sum, b) => sum + b.value, 0),
    [selectedAscensionBuffs]
  );

  const ascensionEffPercent = useMemo(
    () => selectedAscensionBuffs.filter((b) => b.type === "Eff").reduce((sum, b) => sum + b.value, 0),
    [selectedAscensionBuffs]
  );

  const assaultBuff = useMemo(() => getAssaultBuff(conquestRank), [conquestRank]);

  const totalBuffMultiplier = useMemo(() => {
    // Base EXP multiplier: Cursed & Forsaken have a default -50% primary EXP penalty (0.50x)
    let mult = isCursedOrForsaken ? 0.50 : 1.0;
    if (isBlacksmith) mult += 0.10;
    if (hasMembershipBuff) mult += 0.15;
    if (hasCampaignBuff) mult += 0.15;
    if (hasDailyBlessing) mult += 0.05;
    if (assaultBuff.exp > 0) mult += assaultBuff.exp / 100;
    if (energizingPoolExp > 0) mult += Math.min(15, Math.max(0, energizingPoolExp)) / 100;
    if (ascensionExpPercent > 0) mult += ascensionExpPercent / 100;
    if (shrineBuffPercent > 0) mult += shrineBuffPercent / 100;
    if (customBuffPercent > 0) mult += customBuffPercent / 100;
    if (extraExpBuffPercent > 0) mult += extraExpBuffPercent / 100;
    return Number(mult.toFixed(4));
  }, [
    isCursedOrForsaken,
    isBlacksmith,
    hasMembershipBuff,
    hasCampaignBuff,
    hasDailyBlessing,
    assaultBuff.exp,
    energizingPoolExp,
    ascensionExpPercent,
    shrineBuffPercent,
    customBuffPercent,
    extraExpBuffPercent,
  ]);

  const totalEffMultiplier = useMemo(() => {
    let mult = 1.0;
    if (isBlacksmith) mult += 0.10;
    if (hasMembershipBuff) mult += 0.10;
    if (assaultBuff.efficiency > 0) mult += assaultBuff.efficiency / 100;
    if (ascensionEffPercent > 0) mult += ascensionEffPercent / 100;
    if (extraEffBuffPercent > 0) mult += extraEffBuffPercent / 100;
    return Number(mult.toFixed(4));
  }, [isBlacksmith, hasMembershipBuff, assaultBuff.efficiency, ascensionEffPercent, extraEffBuffPercent]);

  // 3. Duration planner (Hours & Minutes, NO sliders) with smart defaults and localStorage persistence
  const getInitialDuration = useCallback(() => {
    if (typeof window !== "undefined") {
      try {
        const profileKey = activeProfile?.id || "default";
        const stored = localStorage.getItem(`zenith_forge_duration_override_v2_${profileKey}`);
        if (stored) {
          const parsed = JSON.parse(stored);
          if (typeof parsed?.hours === "number" && typeof parsed?.minutes === "number") {
            return parsed;
          }
        }
      } catch {}
    }
    return getDefaultForgeSessionDuration(activeProfile, hasMembershipBuff);
  }, [activeProfile, hasMembershipBuff]);

  const [targetHours, setTargetHoursState] = useState<number>(() => getInitialDuration().hours);
  const [targetMinutes, setTargetMinutesState] = useState<number>(() => getInitialDuration().minutes);

  const setTargetHours = useCallback((h: number) => {
    const clampedH = Math.max(0, Math.min(12, Math.floor(h)));
    setTargetHoursState(clampedH);
    if (typeof window !== "undefined") {
      try {
        const profileKey = activeProfile?.id || "default";
        localStorage.setItem(
          `zenith_forge_duration_override_v2_${profileKey}`,
          JSON.stringify({ hours: clampedH, minutes: targetMinutes })
        );
      } catch {}
    }
  }, [activeProfile?.id, targetMinutes]);

  const setTargetMinutes = useCallback((m: number) => {
    const clampedM = Math.max(0, Math.min(59, Math.floor(m)));
    setTargetMinutesState(clampedM);
    if (typeof window !== "undefined") {
      try {
        const profileKey = activeProfile?.id || "default";
        localStorage.setItem(
          `zenith_forge_duration_override_v2_${profileKey}`,
          JSON.stringify({ hours: targetHours, minutes: clampedM })
        );
      } catch {}
    }
  }, [activeProfile?.id, targetHours]);

  // Sync default when activeProfile or membership changes, IF user has not manually set an override
  useEffect(() => {
    if (typeof window !== "undefined") {
      try {
        const profileKey = activeProfile?.id || "default";
        const stored = localStorage.getItem(`zenith_forge_duration_override_v2_${profileKey}`);
        if (stored) return; // Respect saved manual choice
      } catch {}
    }
    const def = getDefaultForgeSessionDuration(activeProfile, hasMembershipBuff);
    setTargetHoursState(def.hours);
    setTargetMinutesState(def.minutes);
  }, [activeProfile, hasMembershipBuff]);

  const totalTargetDurationSeconds = useMemo(() => {
    return Math.min(MAX_OFFLINE_SECONDS, targetHours * 3600 + targetMinutes * 60);
  }, [targetHours, targetMinutes]);

  // 4. Search, Filter, Sort
  const [searchQuery, setSearchQuery] = useState<string>("");
  const [categoryFilter, setCategoryFilter] = useState<ForgeLessonCategory>("ALL");
  const [qualityFilter, setQualityFilter] = useState<string>("ALL");
  const [sortBy, setSortBy] = useState<ForgeLessonSort>("lowest_gold");
  const [showExpPerItem, setShowExpPerItem] = useState<boolean>(true);

  // 5. Owned inventory state (with profile-scoped localStorage persistence)
  const [ownedMaterials, setOwnedMaterials] = useState<Record<string, number>>(() => {
    return readScopedStorage<Record<string, number>>(FORGE_OWNED_STORAGE_KEY, activeProfile, {});
  });

  const updateOwnedMaterial = useCallback((name: string, quantity: number) => {
    let nextState: Record<string, number> | null = null;
    const profileId = activeProfile?.id;
    setOwnedMaterials((prev) => {
      const next = { ...prev };
      if (quantity <= 0) {
        delete next[name];
      } else {
        next[name] = Math.max(0, Math.floor(quantity));
      }
      nextState = next;
      try {
        const key = getProfileStorageKey(FORGE_OWNED_STORAGE_KEY, profileId);
        localStorage.setItem(key, JSON.stringify(next));
      } catch {
        // quota exceeded guard
      }
      return next;
    });

    if (typeof window !== "undefined" && nextState) {
      const payload = { profileId: profileId || null, materials: nextState };
      queueMicrotask(() => {
        window.dispatchEvent(new CustomEvent(FORGE_OWNED_SYNC_EVENT, { detail: payload }));
      });
    }
  }, [activeProfile?.id]);

  const clearOwnedMaterials = useCallback(() => {
    const profileId = activeProfile?.id;
    setOwnedMaterials({});
    try {
      const key = getProfileStorageKey(FORGE_OWNED_STORAGE_KEY, profileId);
      localStorage.removeItem(key);
    } catch {
      // guard
    }
    if (typeof window !== "undefined") {
      const payload = { profileId: profileId || null, materials: {} };
      queueMicrotask(() => {
        window.dispatchEvent(new CustomEvent(FORGE_OWNED_SYNC_EVENT, { detail: payload }));
      });
    }
  }, [activeProfile?.id]);

  // 6. Active Lesson Queue state (materialName -> quantity) with persistence
  const [lessonQueue, setLessonQueue] = useState<Record<string, number>>(() => {
    return readScopedStorage<Record<string, number>>(FORGE_LESSON_QUEUE_STORAGE_KEY, activeProfile, {});
  });

  const [lastReplacedQueue, setLastReplacedQueue] = useState<Record<string, number> | null>(null);

  const persistQueue = useCallback((next: Record<string, number>) => {
    try {
      const key = getProfileStorageKey(FORGE_LESSON_QUEUE_STORAGE_KEY, activeProfile?.id);
      localStorage.setItem(key, JSON.stringify(next));
    } catch {
      // guard
    }
  }, [activeProfile?.id]);

  const undoFillQueue = useCallback(() => {
    if (!lastReplacedQueue) return;
    setLessonQueue(lastReplacedQueue);
    persistQueue(lastReplacedQueue);
    setLastReplacedQueue(null);
  }, [lastReplacedQueue, persistQueue]);

  const getInitialDurationRef = useRef(getInitialDuration);
  getInitialDurationRef.current = getInitialDuration;

  // Profile switch synchronization: cleanly swap all local states to the active profile
  useEffect(() => {
    if (profileSyncTimerRef.current) {
      clearTimeout(profileSyncTimerRef.current);
      profileSyncTimerRef.current = null;
    }
    const currentProfile = activeProfileRef.current;
    const newLevel = readScopedLevel(currentProfile);
    setForgeLevelState(newLevel);

    const newGoal = readScopedGoal(currentProfile, newLevel);
    setTargetGoalLevelState(newGoal);

    const profileQueue = readScopedStorage<Record<string, number>>(
      FORGE_LESSON_QUEUE_STORAGE_KEY,
      currentProfile,
      {}
    );
    setLessonQueue(profileQueue);
    setLastReplacedQueue(null);

    const profileOwned = readScopedStorage<Record<string, number>>(
      FORGE_OWNED_STORAGE_KEY,
      currentProfile,
      {}
    );
    setOwnedMaterials(profileOwned);

    const dur = getInitialDurationRef.current();
    setTargetHoursState(dur.hours);
    setTargetMinutesState(dur.minutes);
  }, [activeProfileId]);

  // Cross-tab storage and in-memory event synchronization
  useEffect(() => {
    if (typeof window === "undefined") return;
    const profileId = activeProfile?.id;
    const ownedKey = getProfileStorageKey(FORGE_OWNED_STORAGE_KEY, profileId);
    const queueKey = getProfileStorageKey(FORGE_LESSON_QUEUE_STORAGE_KEY, profileId);

    const legacyFallback = shouldUseLegacyProfileStorageFallback(activeProfile);
    const handleStorage = (e: StorageEvent) => {
      if ((e.key === ownedKey || (legacyFallback && e.key === FORGE_OWNED_STORAGE_KEY)) && e.newValue) {
        try {
          setOwnedMaterials(JSON.parse(e.newValue));
        } catch {
          // ignore
        }
      } else if ((e.key === queueKey || (legacyFallback && e.key === FORGE_LESSON_QUEUE_STORAGE_KEY)) && e.newValue) {
        try {
          setLessonQueue(JSON.parse(e.newValue));
        } catch {
          // ignore
        }
      }
    };

    const handleSync = (e: Event) => {
      const customEvent = e as CustomEvent<
        | { profileId?: string | null; materials: Record<string, number> }
        | Record<string, number>
      >;
      if (!customEvent.detail) return;
      const detail = customEvent.detail;
      const incomingProfileId =
        typeof detail === "object" && detail !== null && "profileId" in detail
          ? (detail as any).profileId
          : undefined;

      let incomingMaterials: Record<string, number> = {};
      if (typeof detail === "object" && detail !== null) {
        if ("materials" in detail && typeof (detail as any).materials === "object" && (detail as any).materials !== null) {
          incomingMaterials = (detail as any).materials;
        } else {
          incomingMaterials = detail as Record<string, number>;
        }
      }

      // Ignore sync events belonging to a different profile
      if (incomingProfileId !== undefined && incomingProfileId !== (profileId || null)) {
        return;
      }

      setOwnedMaterials((prev) => {
        const prevKeys = Object.keys(prev);
        const incomingKeys = Object.keys(incomingMaterials);
        if (
          prevKeys.length === incomingKeys.length &&
          prevKeys.every((k) => prev[k] === incomingMaterials[k])
        ) {
          return prev;
        }
        return incomingMaterials;
      });
    };

    window.addEventListener("storage", handleStorage);
    window.addEventListener(FORGE_OWNED_SYNC_EVENT, handleSync);
    return () => {
      window.removeEventListener("storage", handleStorage);
      window.removeEventListener(FORGE_OWNED_SYNC_EVENT, handleSync);
    };
  }, [activeProfile?.id]);

  const addToQueue = useCallback((name: string, count: number = 1) => {
    setLessonQueue((prev) => {
      const current = prev[name] || 0;
      const nextCount = Math.max(0, current + count);
      let next: Record<string, number>;
      if (nextCount === 0) {
        next = { ...prev };
        delete next[name];
      } else {
        next = { ...prev, [name]: nextCount };
      }
      persistQueue(next);
      return next;
    });
  }, [persistQueue]);

  const addBatchToQueue = useCallback((batch: Record<string, number>) => {
    setLessonQueue((prev) => {
      const next = { ...prev };
      for (const [name, count] of Object.entries(batch)) {
        if (count <= 0) {
          delete next[name];
        } else {
          next[name] = (next[name] || 0) + count;
        }
      }
      persistQueue(next);
      return next;
    });
  }, [persistQueue]);

  const replaceQueue = useCallback((batch: Record<string, number>) => {
    setLessonQueue((prev) => {
      if (Object.keys(prev).length > 0) {
        setLastReplacedQueue(prev);
      }
      const next: Record<string, number> = {};
      for (const [name, count] of Object.entries(batch)) {
        if (count > 0) {
          next[name] = Math.ceil(count);
        }
      }
      persistQueue(next);
      return next;
    });
  }, [persistQueue]);

  const setQueueQuantity = useCallback((name: string, count: number) => {
    setLessonQueue((prev) => {
      let next: Record<string, number>;
      if (count <= 0) {
        next = { ...prev };
        delete next[name];
      } else {
        next = { ...prev, [name]: Math.floor(count) };
      }
      persistQueue(next);
      return next;
    });
  }, [persistQueue]);

  const removeFromQueue = useCallback((name: string) => {
    setLessonQueue((prev) => {
      const next = { ...prev };
      delete next[name];
      persistQueue(next);
      return next;
    });
  }, [persistQueue]);

  const clearQueue = useCallback(() => {
    setLessonQueue({});
    persistQueue({});
  }, [persistQueue]);

  // 8. Calculate materials catalog with live prices and efficiency
  const allCalculatedMaterials = useMemo<CalculatedLessonMaterial[]>(() => {
    return (rawMaterials as ForgeLessonMaterial[]).map((m) => {
      const safePrice = marketData ? getSafeMarketPrice(marketData[m.name]).value : 0;
      const livePrice = safePrice > 0 ? safePrice : m.marketPrice;
      const baseCalc = calculateLessonMaterialEfficiency(m, forgeLevel, totalBuffMultiplier, livePrice);
      const adjustedTimeSeconds = Math.max(0.1, Number((baseCalc.timeSeconds / totalEffMultiplier).toFixed(4)));
      const adjustedExpPerSec = adjustedTimeSeconds > 0 ? Number((baseCalc.effectiveExp / adjustedTimeSeconds).toFixed(3)) : 0;
      return {
        ...baseCalc,
        timeSeconds: adjustedTimeSeconds,
        expPerSecond: adjustedExpPerSec,
      };
    });
  }, [forgeLevel, totalBuffMultiplier, totalEffMultiplier, marketData]);

  const materialsByName = useMemo(() => {
    return new Map<string, CalculatedLessonMaterial>(
      allCalculatedMaterials.map((m) => [m.name, m])
    );
  }, [allCalculatedMaterials]);

  // 9. Filtered and sorted materials list
  const visibleMaterials = useMemo<CalculatedLessonMaterial[]>(() => {
    return allCalculatedMaterials
      .filter((mat) => {
        if (categoryFilter !== "ALL" && mat.category !== categoryFilter) return false;
        if (qualityFilter !== "ALL" && mat.quality !== qualityFilter) return false;
        if (searchQuery.trim()) {
          const q = searchQuery.toLowerCase().trim();
          const matchName = mat.name.toLowerCase().includes(q);
          const matchMob = mat.mob ? mat.mob.toLowerCase().includes(q) : false;
          if (!matchName && !matchMob) return false;
        }
        return true;
      })
      .sort((a, b) => {
        switch (sortBy) {
          case "lowest_gold":
            return a.goldPerExp - b.goldPerExp;
          case "highest_exp":
            return b.effectiveExp - a.effectiveExp;
          case "slowest_burn":
            return b.timeSeconds - a.timeSeconds;
          case "fastest_burn":
            return a.timeSeconds - b.timeSeconds;
          case "market_price":
            return a.liveMarketPrice - b.liveMarketPrice;
          case "level":
            return a.reqLvl - b.reqLvl;
          case "name":
            return a.name.localeCompare(b.name);
          default:
            return a.goldPerExp - b.goldPerExp;
        }
      });
  }, [allCalculatedMaterials, categoryFilter, qualityFilter, searchQuery, sortBy]);

  // 10. Queue summary & calculations
  const queuedItems = useMemo<QueuedLessonItem[]>(() => {
    const list: QueuedLessonItem[] = [];
    for (const [name, qty] of Object.entries(lessonQueue)) {
      if (qty <= 0) continue;
      const mat = materialsByName.get(name);
      if (!mat) continue;
      list.push({
        material: mat,
        quantity: qty,
        totalExp: Number((mat.effectiveExp * qty).toFixed(2)),
        totalDurationSeconds: Math.round(mat.timeSeconds * qty),
        totalCost: mat.liveMarketPrice * qty,
      });
    }
    return list;
  }, [lessonQueue, materialsByName]);

  const sessionSummary = useMemo<LessonSessionSummary>(() => {
    return calculateSessionSummary(queuedItems, forgeLevel, currentLevelXp, totalEffMultiplier);
  }, [queuedItems, forgeLevel, currentLevelXp, totalEffMultiplier]);

  // 11. Quick action: Fill session duration with a single material
  const fillSessionWithMaterial = useCallback((materialName: string) => {
    const mat = materialsByName.get(materialName);
    if (!mat || mat.timeSeconds <= 0) return;
    const count = calculateSessionBatchCapacity(totalTargetDurationSeconds, mat.timeSeconds);
    if (count > 0) {
      setLessonQueue((prevQueue) => {
        if (Object.keys(prevQueue).length > 0) {
          setLastReplacedQueue(prevQueue);
        }
        const next = { [materialName]: count };
        persistQueue(next);
        return next;
      });
    }
  }, [materialsByName, totalTargetDurationSeconds, persistQueue]);

  // 12. Quick action: Queue owned inventory items (priority: highest efficiency, then cheapest gold/EXP)
  const queueAllOwned = useCallback((respectDurationCap: boolean = true) => {
    const newQueue: Record<string, number> = {};
    let accumulatedSeconds = 0;
    const targetCapSeconds = respectDurationCap
      ? Math.min(totalTargetDurationSeconds, MAX_OFFLINE_SECONDS)
      : Infinity;

    // Follow IdleMMO priority: Highest efficiency first, then lowest gold/EXP
    const sortedOwned = Object.entries(ownedMaterials)
      .map(([name, qty]) => ({ name, qty, mat: materialsByName.get(name) }))
      .filter((item): item is { name: string; qty: number; mat: CalculatedLessonMaterial } => {
        if (!item.mat || item.qty <= 0) return false;
        if (item.mat.warningType === "TOO_ADVANCED") return false;
        return true;
      })
      .sort((a, b) => {
        if (b.mat.displayedEff !== a.mat.displayedEff) {
          return b.mat.displayedEff - a.mat.displayedEff;
        }
        return a.mat.goldPerExp - b.mat.goldPerExp;
      });

    for (const item of sortedOwned) {
      if (respectDurationCap) {
        const remainingSeconds = targetCapSeconds - accumulatedSeconds;
        if (remainingSeconds <= 0) break;
        const maxCanFit = Math.floor(remainingSeconds / item.mat.timeSeconds);
        const toAdd = Math.min(item.qty, maxCanFit);
        if (toAdd > 0) {
          newQueue[item.name] = toAdd;
          accumulatedSeconds += toAdd * item.mat.timeSeconds;
        }
      } else {
        newQueue[item.name] = item.qty;
      }
    }

    setLessonQueue(newQueue);
    persistQueue(newQueue);
  }, [ownedMaterials, materialsByName, totalTargetDurationSeconds, persistQueue]);

  // 13. Goal estimate computation
  const goalEstimate = useMemo<GoalEstimateResult>(() => {
    return calculateGoalEstimate(
      forgeLevel,
      targetGoalLevel,
      rawMaterials as ForgeLessonMaterial[],
      totalBuffMultiplier,
      currentLevelXp,
      marketData,
      totalEffMultiplier
    );
  }, [forgeLevel, targetGoalLevel, totalBuffMultiplier, currentLevelXp, marketData, totalEffMultiplier]);

  return {
    forgeLevel,
    forgeAscensionLevel,
    profileForgeLevel,
    isProfileLevelSynced,
    resetToProfileLevel,
    setForgeLevel,
    hasMembershipBuff,
    setHasMembershipBuff,
    conquestRank,
    setConquestRank,
    energizingPoolExp,
    setEnergizingPoolExp,
    ascensionBuffIds,
    selectedAscensionBuffs,
    toggleAscensionBuff,
    clearAscensionBuffs,
    manualClassBonus,
    setManualClassBonus,
    hasCampaignBuff,
    setHasCampaignBuff,
    shrineBuffPercent,
    setShrineBuffPercent,
    hasDailyBlessing,
    setHasDailyBlessing,
    customBuffPercent,
    setCustomBuffPercent,
    extraExpBuffPercent,
    setExtraExpBuffPercent,
    extraEffBuffPercent,
    setExtraEffBuffPercent,
    totalBuffMultiplier,
    totalEffMultiplier,

    targetHours,
    setTargetHours,
    targetMinutes,
    setTargetMinutes,
    totalTargetDurationSeconds,

    targetGoalLevel,
    setTargetGoalLevel,
    goalEstimate,

    searchQuery,
    setSearchQuery,
    categoryFilter,
    setCategoryFilter,
    qualityFilter,
    setQualityFilter,
    sortBy,
    setSortBy,
    showExpPerItem,
    setShowExpPerItem,

    ownedMaterials,
    updateOwnedMaterial,
    clearOwnedMaterials,

    lessonQueue,
    queuedItems,
    lastReplacedQueue,
    undoFillQueue,
    addToQueue,
    addBatchToQueue,
    replaceQueue,
    setQueueQuantity,
    removeFromQueue,
    clearQueue,
    fillSessionWithMaterial,
    queueAllOwned,

    isCursedOrForsaken,
    isBlacksmith,
    profileClassName,
    activeProfile,
    preferencesMembership: baseLoadout.profileMembership,
    hasWhatIfOverrides,
    resetLoadoutToProfile,
    allCalculatedMaterials,
    visibleMaterials,
    sessionSummary,
    currentLevelXp,
  };
}

export type UseForgeLessonsReturn = ReturnType<typeof useForgeLessons>;
