"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import {
  PROFILE_STORAGE_BACKUP_V1_KEY,
  PROFILE_STORAGE_KEY,
  currentUtcResetDate,
  daysBetweenUtcDates,
  findProfileSkillEntry,
  getProfileSkillInputLevel,
  getProfileSkillLevel,
  getProfileStorageKey,
  isStarterProfile,
  readProfileScopedStorage,
  sanitizeAltMuseumSnapshot,
  shouldUseLegacyProfileStorageFallback,
  type StarterProfileCandidate,
} from "@/lib/profile-starter";
import {
  DEFAULT_PROFILE_BACKGROUND_IMAGE_URL,
  DEFAULT_PROFILE_SKIN_IMAGE_URL,
  MAX_PROFILES,
  UNTRACKED_FIELD_ROOTS,
  cleanUrlString,
  collectProfileFieldPaths,
  createDefaultImportSource,
  createDefaultProfile,
  isPlainObject,
  makeProfileId,
  markProfileFieldSources,
  sanitizeProfile,
  sanitizeProfileFieldSources,
  sanitizeProfileGuild,
  sanitizeProfileImportSource,
  sanitizeProfileLocation,
  sanitizeProfileMetrics,
  sanitizeProfileOwnedPets,
  sanitizeProfileSkills,
  sanitizeProfilesState,
} from "@/lib/profile-sanitize";
import {
  PROFILE_SCHEMA_VERSION,
  canonicalOverrideKey,
  getProfilePathValue,
  migrateProfileToV2,
  resetAllProfileOverridesToSynced,
  resetProfileFieldValueToSynced,
} from "@/lib/profile-sync-model";
import type {
  CharacterProfile,
  CombatStyle,
  MuseumIsolationSubject,
  ProfileFieldSource,
  ProfileFieldSourceKind,
  ProfileGuildSummary,
  ProfileImportSource,
  ProfileImportSourceMode,
  ProfileKind,
  ProfileLocationSnapshot,
  ProfileMetricsSnapshot,
  ProfileOverrideEntry,
  ProfileOwnedPet,
  ProfilePetStats,
  ProfileSkillSnapshot,
  ProfileSyncedSnapshot,
  ProfileUpdateOptions,
  ProfilesState,
} from "@/lib/profile-types";

export {
  DEFAULT_PROFILE_BACKGROUND_IMAGE_URL,
  DEFAULT_PROFILE_SKIN_IMAGE_URL,
  MAX_PROFILES,
  PROFILE_STORAGE_BACKUP_V1_KEY,
  PROFILE_STORAGE_KEY,
  cleanUrlString,
  collectProfileFieldPaths,
  createDefaultImportSource,
  createDefaultProfile,
  currentUtcResetDate,
  daysBetweenUtcDates,
  findProfileSkillEntry,
  getProfileSkillInputLevel,
  getProfileSkillLevel,
  getProfileStorageKey,
  isStarterProfile,
  markProfileFieldSources,
  readProfileScopedStorage,
  sanitizeAltMuseumSnapshot,
  sanitizeProfile,
  sanitizeProfileFieldSources,
  sanitizeProfileGuild,
  sanitizeProfileImportSource,
  sanitizeProfileLocation,
  sanitizeProfileMetrics,
  sanitizeProfileOwnedPets,
  sanitizeProfileSkills,
  sanitizeProfilesState,
  shouldUseLegacyProfileStorageFallback,
  type StarterProfileCandidate,
};
export type {
  CharacterProfile,
  CombatStyle,
  MuseumIsolationSubject,
  ProfileFieldSource,
  ProfileFieldSourceKind,
  ProfileGuildSummary,
  ProfileImportSource,
  ProfileImportSourceMode,
  ProfileKind,
  ProfileLocationSnapshot,
  ProfileMetricsSnapshot,
  ProfileOverrideEntry,
  ProfileOwnedPet,
  ProfilePetStats,
  ProfileSkillSnapshot,
  ProfileSyncedSnapshot,
  ProfileUpdateOptions,
  ProfilesState,
};

export const PROFILE_UPDATED_EVENT = "zenith-profiles-updated";

type ProfilesContextValue = {
  state: ProfilesState;
  activeProfile: CharacterProfile | null;
  loaded: boolean;
  addProfile: (name?: string) => CharacterProfile | null;
  duplicateProfile: (profileId: string) => CharacterProfile | null;
  deleteProfile: (profileId: string) => void;
  setActiveProfile: (profileId: string) => void;
  updateProfile: (profileId: string, patch: Partial<CharacterProfile>, options?: ProfileUpdateOptions) => void;
  resetProfileField: (profileId: string, fieldPath: string) => void;
  resetProfileOverrides: (profileId: string) => void;
  replaceState: (state: ProfilesState) => void;
  exportProfiles: () => string;
  importProfiles: (payload: string) => { ok: boolean; error?: string };
};

const ProfilesContext = createContext<ProfilesContextValue | null>(null);

export function getActiveProfile(state: ProfilesState): CharacterProfile | null {
  return state.profiles.find((profile) => profile.id === state.activeProfileId) || state.profiles[0] || null;
}

function streakMagicFindBonus(streak: number | ""): number {
  if (streak === "" || streak === null || streak === undefined) return 0;
  const num = Number(streak);
  if (!Number.isFinite(num) || num <= 0) return 0;
  return Math.min(10, Math.floor(num / 10));
}

export function updateMagicFindFromStreak(
  magicFind: CharacterProfile["magicFind"],
  nextDailyStreak: number | "",
  today = currentUtcResetDate(),
): CharacterProfile["magicFind"] {
  const previousBonus = streakMagicFindBonus(magicFind.dailyStreak);
  const nextBonus = streakMagicFindBonus(nextDailyStreak);
  const syncValue = (current: number | "") => {
    const numeric = Number(current || 0);
    if (numeric === previousBonus || numeric < nextBonus) return nextBonus;
    return current;
  };

  return {
    ...magicFind,
    dailyStreak: nextDailyStreak,
    dailyStreakLastAutoDate: today,
    combat: syncValue(magicFind.combat),
    dungeon: syncValue(magicFind.dungeon),
    worldBoss: syncValue(magicFind.worldBoss),
  };
}

export function advanceProfileDailyStreak(
  profile: CharacterProfile,
  today = currentUtcResetDate(),
): { profile: CharacterProfile; changed: boolean } {
  if (isStarterProfile(profile)) {
    return { profile, changed: false };
  }
  const nowIso = new Date().toISOString();
  const lastAutoDate = profile.magicFind.dailyStreakLastAutoDate;
  if (!lastAutoDate) {
    return {
      profile: {
        ...profile,
        magicFind: {
          ...profile.magicFind,
          dailyStreakLastAutoDate: today,
        },
        fieldSources: markProfileFieldSources(
          profile.fieldSources,
          ["magicFind.dailyStreakLastAutoDate"],
          "calculated",
          nowIso,
        ),
        updatedAt: nowIso,
      },
      changed: true,
    };
  }
  const elapsedDays = daysBetweenUtcDates(lastAutoDate, today);
  if (elapsedDays <= 0 || profile.magicFind.dailyStreak === "") {
    return { profile, changed: false };
  }
  const nextDailyStreak = Math.max(0, Number(profile.magicFind.dailyStreak || 0) + elapsedDays);
  return {
    profile: {
      ...profile,
      magicFind: updateMagicFindFromStreak(profile.magicFind, nextDailyStreak, today),
      fieldSources: markProfileFieldSources(
        profile.fieldSources,
        ["magicFind.dailyStreak", "magicFind.dailyStreakLastAutoDate"],
        "calculated",
        nowIso,
      ),
      updatedAt: nowIso,
    },
    changed: true,
  };
}

export function reconcileProfilesDailyStreak(
  state: ProfilesState,
  today = currentUtcResetDate(),
): { state: ProfilesState; changed: boolean } {
  let changed = false;
  const profiles = state.profiles.map((profile) => {
    const result = advanceProfileDailyStreak(profile, today);
    if (result.changed) changed = true;
    return result.profile;
  });
  return changed ? { state: { ...state, profiles }, changed: true } : { state, changed: false };
}

export function getProfileDungeonStatTotal(profile: CharacterProfile | null | undefined) {
  if (!profile) return 0;
  return (
    Number(profile.secondaryStats.attackPower || 0) +
    Number(profile.secondaryStats.protection || 0) +
    Number(profile.secondaryStats.agility || 0) +
    Number(profile.secondaryStats.accuracy || 0)
  );
}

export function getProfileCombatPrimary(profile: CharacterProfile | null | undefined) {
  return {
    combatLevel: Number(profile?.levels.combat || 0),
    strength: Number(profile?.levels.strength || 0),
    dexterity: Number(profile?.levels.dexterity || 0),
    defence: Number(profile?.levels.defence || 0),
  };
}

function readCachedHashesByTail(): Map<string, string> {
  const map = new Map<string, string>();
  try {
    const raw = localStorage.getItem("zenith.profileImport.cache.v1");
    if (!raw) return map;
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return map;
    const now = Date.now();
    for (const entry of parsed) {
      if (!isPlainObject(entry)) continue;
      const hash = typeof entry.characterHash === "string" ? entry.characterHash.trim() : "";
      const tail = typeof entry.characterHashTail === "string" ? entry.characterHashTail.trim() : hash.slice(-12);
      const ts = typeof entry.timestamp === "number" ? entry.timestamp : 0;
      if (hash && tail && /^[A-Za-z0-9_-]{8,100}$/.test(hash) && now - ts <= 24 * 60 * 60 * 1000) {
        map.set(tail.toLowerCase(), hash);
      }
    }
  } catch {}
  return map;
}

let fallbackProfilesState: ProfilesState | null = null;

export function readStoredProfilesState(): { state: ProfilesState; hasStoredProfiles: boolean; needsWrite?: boolean } {
  try {
    const stored = localStorage.getItem(PROFILE_STORAGE_KEY);
    if (stored) {
      const rawJson = JSON.parse(stored) as Partial<ProfilesState> | null;
      const needsV2Migration =
        !rawJson ||
        rawJson.schemaVersion !== PROFILE_SCHEMA_VERSION ||
        (Array.isArray(rawJson.profiles) && rawJson.profiles.some((p) => p?.schemaVersion !== PROFILE_SCHEMA_VERSION));

      if (needsV2Migration) {
        try {
          if (!localStorage.getItem(PROFILE_STORAGE_BACKUP_V1_KEY)) {
            localStorage.setItem(PROFILE_STORAGE_BACKUP_V1_KEY, stored);
          }
        } catch {}
      }

      const cachedHashes = readCachedHashesByTail();
      const parsed = sanitizeProfilesState(rawJson);
      if (parsed.profiles.length > 0 && parsed.activeProfileId) {
        const migratedProfiles = parsed.profiles.map((profile) => {
          const migrated = migrateProfileToV2(profile, cachedHashes);
          return migrated === profile ? profile : sanitizeProfile(migrated);
        });
        const migratedChanged = migratedProfiles.some((p, i) => p !== parsed.profiles[i]);
        const migratedState: ProfilesState = migratedChanged
          ? { ...parsed, schemaVersion: PROFILE_SCHEMA_VERSION, profiles: migratedProfiles }
          : parsed;
        const reconciled = reconcileProfilesDailyStreak(migratedState);
        fallbackProfilesState = reconciled.state;
        return {
          state: reconciled.state,
          hasStoredProfiles: true,
          needsWrite: needsV2Migration || migratedChanged || reconciled.changed,
        };
      }
    }
    const initial = sanitizeProfilesState({ profiles: [createDefaultProfile("Main Character")] });
    fallbackProfilesState = initial;
    return { state: initial, hasStoredProfiles: false, needsWrite: true };
  } catch {
    if (fallbackProfilesState && fallbackProfilesState.profiles.length > 0) {
      return { state: fallbackProfilesState, hasStoredProfiles: false, needsWrite: false };
    }
    const initial = sanitizeProfilesState({ profiles: [createDefaultProfile("Main Character")] });
    fallbackProfilesState = initial;
    return { state: initial, hasStoredProfiles: false, needsWrite: false };
  }
}

export function writeProfilesState(state: ProfilesState) {
  fallbackProfilesState = state;
  try {
    localStorage.setItem(PROFILE_STORAGE_KEY, JSON.stringify(state));
  } catch {}
  if (typeof window !== "undefined") {
    const event =
      typeof CustomEvent === "function"
        ? new CustomEvent(PROFILE_UPDATED_EVENT, { detail: state })
        : new Event(PROFILE_UPDATED_EVENT);
    window.dispatchEvent(event);
  }
}

export function ProfileProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<ProfilesState>(() => sanitizeProfilesState(null));
  const [loaded, setLoaded] = useState(false);
  const stateRef = useRef<ProfilesState>(state);

  useEffect(() => {
    const handleUpdate = (event?: Event) => {
      if (typeof CustomEvent === "function" && event instanceof CustomEvent && event.detail) {
        const detail = event.detail as ProfilesState;
        if (detail === stateRef.current) return;
        stateRef.current = detail;
        setState(detail);
        return;
      }
      const { state: next, hasStoredProfiles, needsWrite } = readStoredProfilesState();
      stateRef.current = next;
      setState(next);
      if (!hasStoredProfiles || needsWrite) {
        try {
          localStorage.setItem(PROFILE_STORAGE_KEY, JSON.stringify(next));
        } catch {}
      }
    };
    const handleStorage = (event: StorageEvent) => {
      if (event.key === PROFILE_STORAGE_KEY || event.key === null) handleUpdate();
    };

    const { state: initial, hasStoredProfiles, needsWrite } = readStoredProfilesState();
    stateRef.current = initial;
    setState(initial);
    if (!hasStoredProfiles) {
      writeProfilesState(initial);
    } else if (needsWrite) {
      writeProfilesState(initial);
    }
    setLoaded(true);
    window.addEventListener(PROFILE_UPDATED_EVENT, handleUpdate);
    window.addEventListener("storage", handleStorage);
    return () => {
      window.removeEventListener(PROFILE_UPDATED_EVENT, handleUpdate);
      window.removeEventListener("storage", handleStorage);
    };
  }, []);

  const commitState = useCallback((updater: (current: ProfilesState) => ProfilesState) => {
    const nextRaw = updater(stateRef.current);
    const sanitized = sanitizeProfilesState(nextRaw);
    const ensured = sanitized.profiles.length
      ? sanitized
      : sanitizeProfilesState({ profiles: [createDefaultProfile("Main Character")] });
    stateRef.current = ensured;
    setState(ensured);
    writeProfilesState(ensured);
    return ensured;
  }, []);

  const replaceState = useCallback((nextState: ProfilesState) => {
    commitState(() => nextState);
  }, [commitState]);

  const addProfile = useCallback((name?: string) => {
    const current = stateRef.current;
    if (current.profiles.length >= MAX_PROFILES) return null;
    const profile = { ...createDefaultProfile(name || `Character ${current.profiles.length + 1}`), kind: "alt" as const };
    commitState((prev) => ({
      ...prev,
      activeProfileId: profile.id,
      profiles: [...prev.profiles, profile],
    }));
    return profile;
  }, [commitState]);

  const duplicateProfile = useCallback((profileId: string) => {
    const current = stateRef.current;
    if (current.profiles.length >= MAX_PROFILES) return null;
    const source = current.profiles.find((profile) => profile.id === profileId);
    if (!source) return null;
    const now = new Date().toISOString();
    // Clean offline sandbox copy: never carry sync hashes, metrics, museum, or imported pets to a duplicate.
    const copy = sanitizeProfile({
      ...source,
      id: makeProfileId(),
      name: `${source.name} Copy`.slice(0, 40),
      kind: "alt",
      importSource: createDefaultImportSource(),
      fieldSources: {},
      synced: undefined,
      overrides: {},
      metricsSnapshot: undefined,
      ownedPets: [],
      museum: undefined,
      createdAt: now,
      updatedAt: now,
    });
    commitState((prev) => ({ ...prev, activeProfileId: copy.id, profiles: [...prev.profiles, copy] }));
    return copy;
  }, [commitState]);

  const deleteProfile = useCallback((profileId: string) => {
    commitState((prev) => {
      const profiles = prev.profiles.filter((profile) => profile.id !== profileId);
      const nextProfiles = profiles.length ? profiles : [createDefaultProfile("Main Character")];
      const keepCurrentActive =
        prev.activeProfileId &&
        prev.activeProfileId !== profileId &&
        nextProfiles.some((profile) => profile.id === prev.activeProfileId);
      return {
        ...prev,
        activeProfileId: keepCurrentActive ? prev.activeProfileId : nextProfiles[0]?.id || null,
        profiles: nextProfiles,
      };
    });
  }, [commitState]);

  const setActiveProfile = useCallback((profileId: string) => {
    commitState((prev) => {
      if (!prev.profiles.some((profile) => profile.id === profileId)) return prev;
      return { ...prev, activeProfileId: profileId };
    });
  }, [commitState]);

  const updateProfile = useCallback((profileId: string, patch: Partial<CharacterProfile>, options: ProfileUpdateOptions = {}) => {
    const now = new Date().toISOString();
    const source = options.source || "manual";
    const shouldMarkFields = options.markFields !== false;
    const patchPaths = shouldMarkFields ? options.fieldPaths || collectProfileFieldPaths(patch) : [];
    commitState((prev) => ({
      ...prev,
      profiles: prev.profiles.map((profile) => {
        if (profile.id === profileId) {
          let nextFieldSources = shouldMarkFields
            ? markProfileFieldSources(profile.fieldSources, patchPaths, source, now)
            : patch.fieldSources || profile.fieldSources;
          if (shouldMarkFields && options.calculatedFieldPaths?.length) {
            nextFieldSources = markProfileFieldSources(
              nextFieldSources,
              options.calculatedFieldPaths,
              "calculated",
              now,
            );
          }

          const nextOverrides: Record<string, ProfileOverrideEntry> = patch.overrides
            ? { ...patch.overrides }
            : { ...(profile.overrides || {}) };
          if (shouldMarkFields && source === "manual") {
            const candidateMerged = { ...profile, ...patch };
            for (const rawPath of patchPaths) {
              const canonical = canonicalOverrideKey(rawPath);
              if (UNTRACKED_FIELD_ROOTS.has(canonical.split(".")[0] || "")) continue;
              if (canonical === "ownedPets") continue;
              const nextValue = getProfilePathValue(candidateMerged, canonical);
              if (nextValue === undefined) continue;
              nextOverrides[canonical] = {
                value: JSON.parse(JSON.stringify(nextValue)),
                updatedAt: now,
              };
            }
          }

          const nextImportSource = patch.importSource
            ? patch.importSource
            : shouldMarkFields && source === "manual" && profile.synced
              ? { ...profile.importSource, mode: "mixed" as const }
              : profile.importSource;

          return sanitizeProfile({
            ...profile,
            ...patch,
            schemaVersion: PROFILE_SCHEMA_VERSION,
            importSource: nextImportSource,
            fieldSources: nextFieldSources,
            overrides: nextOverrides,
            updatedAt: now,
          });
        }
        if (patch.kind === "main") {
          return sanitizeProfile({ ...profile, kind: "alt", updatedAt: now });
        }
        return profile;
      }),
    }));
  }, [commitState]);

  const resetProfileField = useCallback((profileId: string, fieldPath: string) => {
    const now = new Date().toISOString();
    commitState((prev) => ({
      ...prev,
      profiles: prev.profiles.map((profile) => {
        if (profile.id !== profileId) return profile;
        return sanitizeProfile(resetProfileFieldValueToSynced(profile, fieldPath, now));
      }),
    }));
  }, [commitState]);

  const resetProfileOverrides = useCallback((profileId: string) => {
    const now = new Date().toISOString();
    commitState((prev) => ({
      ...prev,
      profiles: prev.profiles.map((profile) => {
        if (profile.id !== profileId) return profile;
        return sanitizeProfile(resetAllProfileOverridesToSynced(profile, now));
      }),
    }));
  }, [commitState]);

  const exportProfiles = useCallback(() => {
    const current = stateRef.current;
    return JSON.stringify(
      {
        version: PROFILE_SCHEMA_VERSION,
        exportedAt: new Date().toISOString(),
        profiles: current.profiles,
        activeProfileId: current.activeProfileId,
      },
      null,
      2,
    );
  }, []);

  const importProfiles = useCallback(
    (payload: string) => {
      try {
        const parsed = JSON.parse(payload);
        const next = sanitizeProfilesState({
          activeProfileId: parsed.activeProfileId,
          profiles: parsed.profiles || [],
        });
        if (!next.profiles.length) return { ok: false, error: "No profiles found in the import payload." };
        replaceState(next);
        return { ok: true };
      } catch (error) {
        return { ok: false, error: error instanceof Error ? error.message : "Invalid JSON." };
      }
    },
    [replaceState],
  );

  const activeProfile = useMemo(() => getActiveProfile(state), [state]);

  useEffect(() => {
    if (!loaded || typeof document === "undefined") return;
    document.documentElement.dataset.profileSetup = isStarterProfile(activeProfile) ? "needed" : "ready";
  }, [activeProfile, loaded]);

  const value = useMemo<ProfilesContextValue>(
    () => ({
      state,
      activeProfile,
      loaded,
      addProfile,
      duplicateProfile,
      deleteProfile,
      setActiveProfile,
      updateProfile,
      resetProfileField,
      resetProfileOverrides,
      replaceState,
      exportProfiles,
      importProfiles,
    }),
    [
      activeProfile,
      addProfile,
      deleteProfile,
      duplicateProfile,
      exportProfiles,
      importProfiles,
      loaded,
      replaceState,
      resetProfileField,
      resetProfileOverrides,
      setActiveProfile,
      state,
      updateProfile,
    ],
  );

  return <ProfilesContext.Provider value={value}>{children}</ProfilesContext.Provider>;
}

export function useSafeProfiles() {
  return useContext(ProfilesContext);
}

export function useProfiles() {
  const context = useContext(ProfilesContext);
  if (!context) throw new Error("useProfiles must be used inside ProfileProvider");
  return context;
}

export function getRootPlayerDigest(profiles: CharacterProfile[] | null | undefined): string | undefined {
  if (!Array.isArray(profiles) || profiles.length === 0) return undefined;

  const mainProfile = profiles.find(
    (profile) =>
      profile?.kind === "main" &&
      typeof profile?.importSource?.characterHashDigest === "string" &&
      profile.importSource.characterHashDigest.trim(),
  );
  if (mainProfile?.importSource?.characterHashDigest) {
    return mainProfile.importSource.characterHashDigest.trim();
  }

  const firstProfileWithDigest = profiles.find(
    (profile) =>
      typeof profile?.importSource?.characterHashDigest === "string" &&
      profile.importSource.characterHashDigest.trim(),
  );
  if (firstProfileWithDigest?.importSource?.characterHashDigest) {
    return firstProfileWithDigest.importSource.characterHashDigest.trim();
  }

  return undefined;
}
