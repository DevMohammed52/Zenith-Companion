export const PROFILE_STORAGE_KEY = "zenith_character_profiles_v1";
export const PROFILE_STORAGE_BACKUP_V1_KEY = "zenith_character_profiles_v1_backup";
export const NO_PROFILE_STORAGE_SCOPE = "no-profile";

import type { CharacterProfile, MuseumIsolationSubject, ProfileSkillSnapshot } from "@/lib/profile-types";
import { YULE_2026_END_MS } from "@/lib/seasonal-theme";

export const STARTER_PROFILE_DEFAULTS = {
  name: "Main Character",
  className: "Warrior",
  totalLevel: 20,
  combatLevel: 1,
  barteringLevel: 0,
} as const;

export interface StarterProfileCandidate {
  name?: string | null;
  className?: string | null;
  levels?: {
    totalLevel?: number | string | null;
    combat?: number | string | null;
  } | null;
  boosts?: {
    barteringLevel?: number | string | null;
  } | null;
  importSource?: {
    mode?: string | null;
    importedSections?: unknown[] | null;
  } | null;
  fieldSources?: Record<string, unknown> | null;
  overrides?: Record<string, unknown> | null;
  synced?: { syncedAt?: string | null; values?: Record<string, unknown> | null } | null;
}

/** Single canonical predicate determining whether a profile still represents an unconfigured starter shell. */
export function isStarterProfile(profile: StarterProfileCandidate | null | undefined): boolean {
  if (!profile) return false;
  const totalLevel = Number(profile.levels?.totalLevel || 0);
  const combatLevel = Number(profile.levels?.combat || 0);
  const barteringLevel = Number(profile.boosts?.barteringLevel || 0);
  const importMode = profile.importSource?.mode || "manual";
  const importedSections = Array.isArray(profile.importSource?.importedSections)
    ? profile.importSource.importedSections
    : [];
  const fieldSources = profile.fieldSources && typeof profile.fieldSources === "object"
    ? profile.fieldSources
    : {};
  const overrides = profile.overrides && typeof profile.overrides === "object"
    ? profile.overrides
    : {};
  const hasSynced = Boolean(
    profile.synced &&
    (profile.synced.syncedAt ||
      (profile.synced.values && Object.keys(profile.synced.values).length > 0)),
  );

  return (
    String(profile.name || "").trim() === STARTER_PROFILE_DEFAULTS.name &&
    (profile.className || "") === STARTER_PROFILE_DEFAULTS.className &&
    totalLevel === STARTER_PROFILE_DEFAULTS.totalLevel &&
    combatLevel === STARTER_PROFILE_DEFAULTS.combatLevel &&
    barteringLevel === STARTER_PROFILE_DEFAULTS.barteringLevel &&
    importMode === "manual" &&
    importedSections.length === 0 &&
    Object.keys(fieldSources).length === 0 &&
    Object.keys(overrides).length === 0 &&
    !hasSynced
  );
}

/** Builds the pre-paint inline snippet evaluating starter setup state from the canonical constants. */
export function buildPrePaintProfileSetupScript(): string {
  const storageKey = JSON.stringify(PROFILE_STORAGE_KEY);
  const name = JSON.stringify(STARTER_PROFILE_DEFAULTS.name);
  const className = JSON.stringify(STARTER_PROFILE_DEFAULTS.className);
  const totalLevel = STARTER_PROFILE_DEFAULTS.totalLevel;
  const combatLevel = STARTER_PROFILE_DEFAULTS.combatLevel;
  const barteringLevel = STARTER_PROFILE_DEFAULTS.barteringLevel;

  return (
    `try{` +
    `var rawProf=localStorage.getItem(${storageKey});` +
    `var profState=rawProf?JSON.parse(rawProf):null;` +
    `var list=profState&&Array.isArray(profState.profiles)?profState.profiles:[];` +
    `var active=list.find(function(p){return p&&p.id===profState.activeProfileId;})||list[0]||null;` +
    `var totalLvl=active&&active.levels&&active.levels.totalLevel!==undefined?Number(active.levels.totalLevel||0):${totalLevel};` +
    `var combatLvl=active&&active.levels&&active.levels.combat!==undefined?Number(active.levels.combat||0):${combatLevel};` +
    `var barterLvl=active&&active.boosts&&active.boosts.barteringLevel!==undefined?Number(active.boosts.barteringLevel||0):${barteringLevel};` +
    `var cls=active&&active.className!==undefined&&active.className!==null?String(active.className):${className};` +
    `var nm=active?String(active.name||"").trim():"";` +
    `var isStarter=!active||(nm===${name}&&cls===${className}&&totalLvl===${totalLevel}&&combatLvl===${combatLevel}&&barterLvl===${barteringLevel}&&(!active.importSource||active.importSource.mode==="manual")&&(!active.importSource||!Array.isArray(active.importSource.importedSections)||active.importSource.importedSections.length===0)&&(!active.fieldSources||Object.keys(active.fieldSources).length===0)&&(!active.overrides||Object.keys(active.overrides).length===0)&&(!active.synced||(!active.synced.syncedAt&&(!active.synced.values||Object.keys(active.synced.values).length===0))));` +
    `d.dataset.profileSetup=isStarter?"needed":"ready";` +
    `}catch(e){}`
  );
}

/** Builds the complete root layout pre-paint script (preferences + starter setup). */
export function buildPrePaintInitScript(): string {
  return (
    `(function(){var d=document.documentElement;` +
    `d.dataset.theme="ember";d.dataset.desktopNavigation="sidebar";d.dataset.mobileNavigation="standard";d.dataset.profileSetup="needed";` +
    `try{var sp=new URLSearchParams(window.location.search).get("season");var so=sp?sp.trim().toLowerCase():"";` +
    `var sn=so==="off"||so==="none"?"":(so==="yule"||Date.now()<${YULE_2026_END_MS}?"yule":"");` +
    `if(sn)d.dataset.season=sn;else delete d.dataset.season;` +
    `var rawPref=localStorage.getItem("zenith_preferences");var pref=rawPref?JSON.parse(rawPref):null;` +
    `if(pref&&typeof pref.theme==="string")d.dataset.theme=pref.theme;` +
    `if(pref&&pref.desktopNavigationStyle==="dock")d.dataset.desktopNavigation="dock";` +
    `if(pref&&pref.mobileNavigationStyle==="command")d.dataset.mobileNavigation="command";` +
    `}catch(e){}${buildPrePaintProfileSetupScript()}})();`
  );
}

export function getProfileStorageScope(profileId?: string | null) {
  return profileId || NO_PROFILE_STORAGE_SCOPE;
}

export function getProfileStorageKey(baseKey: string, profileId?: string | null) {
  return `${baseKey}__profile__${getProfileStorageScope(profileId)}`;
}

export function shouldUseLegacyProfileStorageFallback(
  profile?: Pick<CharacterProfile, "id" | "kind"> | null,
): boolean {
  return !profile || profile.kind === "main";
}

export function readProfileScopedStorage(
  baseKey: string,
  profile?: Pick<CharacterProfile, "id" | "kind"> | null,
): string | null {
  if (typeof window === "undefined" && typeof localStorage === "undefined") return null;
  try {
    const scopedKey = getProfileStorageKey(baseKey, profile?.id);
    const scoped = localStorage.getItem(scopedKey);
    if (scoped !== null) return scoped;
    if (!shouldUseLegacyProfileStorageFallback(profile)) return null;
    return localStorage.getItem(baseKey);
  } catch {
    return null;
  }
}

export function currentUtcResetDate(now = new Date()): string {
  return now.toISOString().slice(0, 10);
}

export function daysBetweenUtcDates(fromDate: string, toDate: string): number {
  const from = Date.parse(`${fromDate}T00:00:00.000Z`);
  const to = Date.parse(`${toDate}T00:00:00.000Z`);
  if (!Number.isFinite(from) || !Number.isFinite(to) || to <= from) return 0;
  return Math.floor((to - from) / 86_400_000);
}

export function findProfileSkillEntry(
  skills: CharacterProfile["skills"] | undefined,
  skillName: string,
): ProfileSkillSnapshot | undefined {
  if (!skills) return undefined;
  const raw = skillName.trim().toLowerCase();
  if (!raw) return undefined;

  const asUnderscores = raw.replace(/[- ]+/g, "_").replace(/[^a-z0-9_]/g, "");
  const asHyphens = raw.replace(/[_ ]+/g, "-").replace(/[^a-z0-9-]/g, "");

  return (
    skills[skillName] ??
    skills[raw] ??
    skills[asUnderscores] ??
    skills[asHyphens]
  );
}

export function getProfileSkillInputLevel(
  skills: CharacterProfile["skills"] | undefined,
  skillName: string,
): number | "" {
  const entry = findProfileSkillEntry(skills, skillName);
  return typeof entry?.level === "number" || entry?.level === "" ? entry.level : "";
}

export function getProfileSkillLevel(
  profile: CharacterProfile | null | undefined,
  skillName: string,
): number | null {
  const entry = findProfileSkillEntry(profile?.skills, skillName);
  if (!entry) return null;
  const level = Number(entry.level);
  return Number.isFinite(level) && level > 0 ? level : null;
}

/** Strips leaked root/mismatched museum snapshots from alt characters in one shared rule. */
export function sanitizeAltMuseumSnapshot<T extends MuseumIsolationSubject>(
  target: T,
  options?: { rootHashTail?: string; rootMuseumTail?: string; hasRootMuseum?: boolean },
): T {
  if (!target.museum) return target;
  const altHashTail = target.importSource?.characterHashTail;
  const altMuseumTail = target.museum.sourceHashTail;
  const copiedFromRoot = Boolean(
    options?.hasRootMuseum &&
    (altMuseumTail === options.rootMuseumTail || (options.rootHashTail && altMuseumTail === options.rootHashTail)) &&
    (!altHashTail || altHashTail !== altMuseumTail),
  );
  const matchedRootHashDirectly = Boolean(
    options?.rootHashTail && !options?.hasRootMuseum && altMuseumTail === options.rootHashTail && altHashTail !== altMuseumTail,
  );
  const mismatchedAltHash = Boolean(altHashTail && altMuseumTail && altHashTail !== altMuseumTail);

  if (!copiedFromRoot && !matchedRootHashDirectly && !mismatchedAltHash) {
    return target;
  }

  return {
    ...target,
    museum: undefined,
    ...(target.importSource
      ? {
          importSource: {
            ...target.importSource,
            importedSections: (target.importSource.importedSections || []).filter(
              (section) => section !== "museum",
            ),
          },
        }
      : {}),
  };
}
