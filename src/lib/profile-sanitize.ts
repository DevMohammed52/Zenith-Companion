import { createDefaultHousing, sanitizeHousing } from "@/lib/housing";
import { sanitizeMuseumSnapshot } from "@/lib/museum";
import { sanitizeAltMuseumSnapshot } from "@/lib/profile-starter";
import {
  PROFILE_SCHEMA_VERSION,
  sanitizeProfileOverrides,
  sanitizeProfileSyncedSnapshot,
} from "@/lib/profile-sync-model";
import type {
  CharacterProfile,
  ProfileFieldSource,
  ProfileFieldSourceKind,
  ProfileGuildSummary,
  ProfileImportSource,
  ProfileLocationSnapshot,
  ProfileMetricsSnapshot,
  ProfileOwnedPet,
  ProfilePetStats,
  ProfileSkillSnapshot,
  ProfilesState,
} from "@/lib/profile-types";

export const MAX_PROFILES = 5;
export const DEFAULT_PROFILE_SKIN_IMAGE_URL =
  "https://cdn.idle-mmo.com/uploaded/skins/2h65o3Ag4fa8xWGt1n4ik3xbe0nET7-metaRWltaXIgKHJlcGxhY2UgdGhlIG9sZCBvbmUpLnBuZw==-.png";
export const DEFAULT_PROFILE_BACKGROUND_IMAGE_URL = "https://cdn.idle-mmo.com/skins/backgrounds/default.jpg";

export const DEFAULT_GEAR = {
  helmet: "",
  chestplate: "",
  greaves: "",
  boots: "",
  gauntlets: "",
  special: "",
  weapon: "",
  offhandWeapon: "",
  shield: "",
  bow: "",
};

export const DEFAULT_GEAR_TIERS: Record<string, number | ""> = {
  helmet: 1,
  chestplate: 1,
  greaves: 1,
  boots: 1,
  gauntlets: 1,
  special: 1,
  weapon: 1,
  offhandWeapon: 1,
  shield: 1,
  bow: 1,
};

export const DEFAULT_TOOLS = {
  woodcutting: "",
  mining: "",
  fishing: "",
};

export const makeProfileId = () =>
  typeof crypto !== "undefined" && "randomUUID" in crypto
    ? crypto.randomUUID()
    : `profile_${Date.now()}_${Math.random().toString(16).slice(2)}`;

export const cleanNumber = (value: unknown): number | "" => {
  if (value === "") return "";
  const next = Number(value);
  return Number.isFinite(next) ? next : "";
};

const cleanStringList = (value: unknown, limit = 24) =>
  Array.isArray(value)
    ? value
        .map((entry) => (typeof entry === "string" ? entry.trim() : ""))
        .filter(Boolean)
        .slice(0, limit)
        .map((entry) => entry.slice(0, 120))
    : [];

const cleanDateString = (value: unknown) => {
  if (typeof value !== "string") return undefined;
  const date = new Date(value);
  return Number.isFinite(date.getTime()) ? value : undefined;
};

export const cleanUrlString = (value: unknown) => {
  if (typeof value !== "string") return "";
  const cleaned = value.trim().replace(/["'()\\\r\n]/g, "").slice(0, 500);
  return /^https?:\/\//i.test(cleaned) ? cleaned : "";
};

const cleanOptionalNumber = (value: unknown): number | undefined => {
  const next = Number(value);
  return Number.isFinite(next) ? next : undefined;
};

const SOURCE_VALUES = new Set<ProfileFieldSourceKind>(["manual", "imported", "calculated"]);
export const UNTRACKED_FIELD_ROOTS = new Set([
  "schemaVersion",
  "id",
  "createdAt",
  "updatedAt",
  "fieldSources",
  "importSource",
  "synced",
  "overrides",
]);

export function isPlainObject(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === "object" && !Array.isArray(value);
}

export function collectProfileFieldPaths(input: unknown, prefix = ""): string[] {
  if (!isPlainObject(input)) return [];
  const paths: string[] = [];
  for (const [key, value] of Object.entries(input)) {
    if (!prefix && UNTRACKED_FIELD_ROOTS.has(key)) continue;
    const path = prefix ? `${prefix}.${key}` : key;
    if (isPlainObject(value)) {
      const nested = collectProfileFieldPaths(value, path);
      if (nested.length) paths.push(...nested);
      else paths.push(path);
    } else {
      paths.push(path);
    }
  }
  return paths;
}

export function markProfileFieldSources(
  current: Record<string, ProfileFieldSource> | undefined,
  paths: string[],
  source: ProfileFieldSourceKind,
  updatedAt: string,
) {
  const next = { ...(current || {}) };
  for (const path of paths) {
    if (!path) continue;
    next[path] = {
      source,
      updatedAt,
      ...(source === "imported" ? { importedAt: updatedAt } : {}),
    };
  }
  return next;
}

export function sanitizeProfileFieldSources(input: unknown): Record<string, ProfileFieldSource> {
  if (!isPlainObject(input)) return {};
  const next: Record<string, ProfileFieldSource> = {};
  for (const [path, value] of Object.entries(input)) {
    if (!path || path.length > 120 || !isPlainObject(value)) continue;
    const source = SOURCE_VALUES.has(value.source as ProfileFieldSourceKind)
      ? (value.source as ProfileFieldSourceKind)
      : "manual";
    const updatedAt = cleanDateString(value.updatedAt) || cleanDateString(value.importedAt);
    if (!updatedAt) continue;
    next[path] = {
      source,
      updatedAt,
      importedAt: cleanDateString(value.importedAt),
    };
  }
  return next;
}

export function createDefaultImportSource(): ProfileImportSource {
  return {
    mode: "manual",
    importedSections: [],
    missingOrPrivate: [],
    notes: "",
  };
}

export function sanitizeProfileImportSource(input: Partial<ProfileImportSource> | null | undefined): ProfileImportSource {
  const mode = input?.mode === "imported" || input?.mode === "mixed" ? input.mode : "manual";
  const characterId = cleanOptionalNumber(input?.characterId);
  const characterCreatedAt = cleanDateString(input?.characterCreatedAt);
  const characterHash =
    typeof input?.characterHash === "string" && /^[A-Za-z0-9_-]{8,100}$/.test(input.characterHash.trim())
      ? input.characterHash.trim()
      : undefined;
  return {
    mode,
    ...(typeof characterId === "number" && characterId > 0 ? { characterId } : {}),
    ...(characterCreatedAt ? { characterCreatedAt } : {}),
    ...(characterHash ? { characterHash } : {}),
    characterHashTail:
      typeof input?.characterHashTail === "string" && input.characterHashTail.trim()
        ? input.characterHashTail.trim().slice(-12)
        : characterHash
          ? characterHash.slice(-12)
          : undefined,
    characterHashDigest:
      typeof input?.characterHashDigest === "string" && input.characterHashDigest.trim()
        ? input.characterHashDigest.trim().slice(0, 128)
        : undefined,
    importedAt: cleanDateString(input?.importedAt),
    refreshedAt: cleanDateString(input?.refreshedAt),
    importedSections: cleanStringList(input?.importedSections),
    missingOrPrivate: cleanStringList(input?.missingOrPrivate),
    notes: typeof input?.notes === "string" ? input.notes.slice(0, 300) : "",
  };
}

export function sanitizeProfileLocation(input: unknown): ProfileLocationSnapshot | undefined {
  if (!isPlainObject(input)) return undefined;
  const name = typeof input.name === "string" ? input.name.trim().slice(0, 120) : "";
  const id = cleanOptionalNumber(input.id);
  if (!name && typeof id === "undefined") return undefined;
  return {
    ...(typeof id === "undefined" ? {} : { id }),
    name,
    ...(typeof input.locked === "boolean" ? { locked: input.locked } : {}),
  };
}

export function sanitizeProfileGuild(input: unknown): ProfileGuildSummary | undefined {
  if (!isPlainObject(input)) return undefined;
  const tag = typeof input.tag === "string" ? input.tag.trim().slice(0, 24) : "";
  const id = cleanOptionalNumber(input.id);
  if (!tag && typeof id === "undefined") return undefined;
  return {
    ...(typeof id === "undefined" ? {} : { id }),
    tag,
    level: cleanNumber(input.level),
    position: typeof input.position === "string" ? input.position.trim().slice(0, 80) : undefined,
  };
}

export function sanitizeProfileSkills(input: unknown): Record<string, ProfileSkillSnapshot> {
  if (!isPlainObject(input)) return {};
  const next: Record<string, ProfileSkillSnapshot> = {};
  for (const [key, value] of Object.entries(input)) {
    if (!isPlainObject(value)) continue;
    const cleanKey = key.trim().toLowerCase().replace(/[^a-z0-9_-]/g, "_").slice(0, 60);
    if (!cleanKey) continue;
    next[cleanKey] = {
      level: cleanNumber(value.level),
      experience: cleanNumber(value.experience),
    };
  }
  return next;
}

export function sanitizeProfileMetrics(input: unknown): ProfileMetricsSnapshot | undefined {
  if (!isPlainObject(input)) return undefined;
  const rawCategories = isPlainObject(input.categories)
    ? input.categories
    : isPlainObject(input.metrics)
      ? input.metrics
      : input;
  const categories: Record<string, Record<string, number>> = {};
  for (const [category, metrics] of Object.entries(rawCategories)) {
    if (!isPlainObject(metrics)) continue;
    const cleanCategory = category.trim().toLowerCase().replace(/[^a-z0-9_-]/g, "_").slice(0, 60);
    if (!cleanCategory) continue;
    const cleanMetrics: Record<string, number> = {};
    for (const [metric, value] of Object.entries(metrics)) {
      const cleanMetric = metric.trim().toLowerCase().replace(/[^a-z0-9_-]/g, "_").slice(0, 80);
      const numberValue = Number(value);
      if (cleanMetric && Number.isFinite(numberValue)) cleanMetrics[cleanMetric] = numberValue;
    }
    if (Object.keys(cleanMetrics).length) categories[cleanCategory] = cleanMetrics;
  }
  if (!Object.keys(categories).length) return undefined;
  const sourceCharacterId = cleanOptionalNumber(input.sourceCharacterId);
  const sourceHashTail =
    typeof input.sourceHashTail === "string" && input.sourceHashTail.trim()
      ? input.sourceHashTail.trim().slice(-12)
      : undefined;
  const sourceHashDigest =
    typeof input.sourceHashDigest === "string" && input.sourceHashDigest.trim()
      ? input.sourceHashDigest.trim().slice(0, 128)
      : undefined;
  return {
    importedAt: cleanDateString(input.importedAt),
    endpointUpdatedAt: cleanDateString(input.endpointUpdatedAt),
    ...(typeof sourceCharacterId === "number" && sourceCharacterId > 0 ? { sourceCharacterId } : {}),
    ...(sourceHashTail ? { sourceHashTail } : {}),
    ...(sourceHashDigest ? { sourceHashDigest } : {}),
    categories,
  };
}

function isMetricsSnapshotMismatched(
  metrics: ProfileMetricsSnapshot | undefined,
  owner: { characterId?: number; characterHashTail?: string; characterHashDigest?: string },
): boolean {
  if (!metrics) return false;
  if (
    typeof metrics.sourceCharacterId === "number" &&
    typeof owner.characterId === "number" &&
    metrics.sourceCharacterId > 0 &&
    owner.characterId > 0 &&
    metrics.sourceCharacterId !== owner.characterId
  ) {
    return true;
  }
  if (
    metrics.sourceHashDigest &&
    owner.characterHashDigest &&
    metrics.sourceHashDigest.toLowerCase() !== owner.characterHashDigest.toLowerCase()
  ) {
    return true;
  }
  if (
    metrics.sourceHashTail &&
    owner.characterHashTail &&
    metrics.sourceHashTail.toLowerCase() !== owner.characterHashTail.toLowerCase()
  ) {
    return true;
  }
  return false;
}

function stripMismatchedMetrics(profile: CharacterProfile): CharacterProfile {
  const owner = {
    characterId: profile.importSource?.characterId,
    characterHashTail: profile.importSource?.characterHashTail,
    characterHashDigest: profile.importSource?.characterHashDigest,
  };
  const dropCurrent = isMetricsSnapshotMismatched(profile.metricsSnapshot, owner);
  const dropSyncedCurrent = isMetricsSnapshotMismatched(profile.synced?.metricsSnapshot, owner);
  const dropSyncedPrev = isMetricsSnapshotMismatched(profile.synced?.previousMetricsSnapshot, owner);
  if (!dropCurrent && !dropSyncedCurrent && !dropSyncedPrev) return profile;

  const nextSynced = profile.synced ? { ...profile.synced } : undefined;
  if (nextSynced) {
    if (dropSyncedCurrent) delete nextSynced.metricsSnapshot;
    if (dropSyncedPrev) delete nextSynced.previousMetricsSnapshot;
    if (dropCurrent && nextSynced.values && "metricsSnapshot" in nextSynced.values) {
      nextSynced.values = { ...nextSynced.values };
      delete nextSynced.values.metricsSnapshot;
    }
  }
  return {
    ...profile,
    metricsSnapshot: dropCurrent ? undefined : profile.metricsSnapshot,
    synced: nextSynced,
  };
}

const createEmptyPetStats = (): ProfilePetStats => ({
  agility: "",
  accuracy: "",
  protection: "",
  attackPower: "",
  movementSpeed: "",
  maxHealth: "",
  maxStamina: "",
  criticalDamage: "",
  criticalChance: "",
});

export function sanitizeProfileOwnedPets(input: unknown): ProfileOwnedPet[] {
  if (!Array.isArray(input)) return [];
  return input
    .filter(isPlainObject)
    .map((pet) => {
      const stats = { ...createEmptyPetStats(), ...(isPlainObject(pet.stats) ? pet.stats : {}) } as ProfilePetStats;
      for (const key of Object.keys(stats) as Array<keyof ProfilePetStats>) {
        stats[key] = cleanNumber(stats[key]);
      }
      const health = isPlainObject(pet.health)
        ? {
            current: cleanNumber(pet.health.current),
            maximum: cleanNumber(pet.health.maximum),
            percentage: cleanNumber(pet.health.percentage),
          }
        : undefined;
      const battle = isPlainObject(pet.battle)
        ? {
            startedAt: cleanDateString(pet.battle.startedAt) || cleanDateString(pet.battle.started_at),
            endsAt: cleanDateString(pet.battle.endsAt) || cleanDateString(pet.battle.ends_at),
          }
        : undefined;
      const rawEvolutionTargets = Array.isArray(pet.evolutionTargets)
        ? pet.evolutionTargets
        : isPlainObject(pet.evolution) && Array.isArray(pet.evolution.targets)
          ? pet.evolution.targets
          : [];
      return {
        id: typeof pet.id === "string" && pet.id.trim() ? pet.id.trim().slice(0, 80) : makeProfileId(),
        apiId: cleanOptionalNumber(pet.apiId ?? pet.api_id),
        petId: cleanOptionalNumber(pet.petId ?? pet.pet_id),
        species: typeof pet.species === "string" ? pet.species.trim().slice(0, 80) : "",
        nickname: typeof pet.nickname === "string" ? pet.nickname.trim().slice(0, 80) : "",
        imageUrl: cleanUrlString(pet.imageUrl ?? pet.image_url) || undefined,
        quality: typeof pet.quality === "string" ? pet.quality.trim().slice(0, 40) : "",
        level: cleanNumber(pet.level),
        experience: cleanNumber(pet.experience),
        totalExperience: cleanNumber(pet.totalExperience ?? pet.total_experience),
        evolution: cleanNumber(pet.evolution),
        evolutionMax: cleanNumber(pet.evolutionMax ?? (isPlainObject(pet.evolution) ? pet.evolution.max : undefined)),
        evolutionBonusPerStage: cleanNumber(
          pet.evolutionBonusPerStage ?? (isPlainObject(pet.evolution) ? pet.evolution.bonus_per_stage : undefined),
        ),
        evolutionCurrentBonus: cleanNumber(
          pet.evolutionCurrentBonus ?? (isPlainObject(pet.evolution) ? pet.evolution.current_bonus : undefined),
        ),
        evolutionNextBonus: cleanNumber(
          pet.evolutionNextBonus ?? (isPlainObject(pet.evolution) ? pet.evolution.next_bonus : undefined),
        ),
        evolutionCanEvolve: Boolean(
          pet.evolutionCanEvolve ?? (isPlainObject(pet.evolution) ? pet.evolution.can_evolve : false),
        ),
        evolutionTargets: rawEvolutionTargets
          .filter(isPlainObject)
          .map((target) => ({
            key: typeof target.key === "string" ? target.key.trim().slice(0, 60) : "",
            label: typeof target.label === "string" ? target.label.trim().slice(0, 80) : "",
          }))
          .filter((target) => target.key || target.label)
          .slice(0, 10),
        active: Boolean(pet.active),
        equipped: Boolean(pet.equipped),
        source: SOURCE_VALUES.has(pet.source as ProfileFieldSourceKind)
          ? (pet.source as ProfileFieldSourceKind)
          : "manual",
        importedAt: cleanDateString(pet.importedAt),
        hashTail: typeof pet.hashTail === "string" && pet.hashTail.trim() ? pet.hashTail.trim().slice(-12) : undefined,
        stats,
        health,
        battle: battle && (battle.startedAt || battle.endsAt) ? battle : undefined,
        location: sanitizeProfileLocation(pet.location),
        createdAt: cleanDateString(pet.createdAt ?? pet.created_at),
        notes: typeof pet.notes === "string" ? pet.notes.slice(0, 300) : "",
      };
    })
    .filter((pet) => pet.species || pet.nickname)
    .slice(0, 200);
}

export function createDefaultProfile(name = "New Character"): CharacterProfile {
  const now = new Date().toISOString();
  return {
    schemaVersion: PROFILE_SCHEMA_VERSION,
    id: makeProfileId(),
    name,
    kind: "main",
    className: "Warrior",
    imageUrl: DEFAULT_PROFILE_SKIN_IMAGE_URL,
    backgroundUrl: DEFAULT_PROFILE_BACKGROUND_IMAGE_URL,
    currentStatus: "",
    location: undefined,
    guild: undefined,
    combatStyle: "swordShield",
    notes: "",
    levels: {
      totalLevel: 20,
      combat: 1,
      strength: 1,
      defence: 1,
      speed: 1,
      dexterity: 1,
      huntingMastery: 1,
      dungeoneering: 1,
      petMastery: 1,
    },
    secondaryStats: {
      attackPower: 2,
      protection: 2,
      agility: 2,
      accuracy: 2,
      criticalChance: 0,
      criticalDamage: 0,
      movementSpeed: 3,
      damage: 0,
    },
    magicFind: {
      combat: 0,
      dungeon: 0,
      worldBoss: 0,
      dailyStreak: 0,
      dailyStreakLastAutoDate: "",
    },
    efficiency: {
      hunting: 0,
      dungeon: 0,
    },
    boosts: {
      conquestRank: "none",
      barteringLevel: 0,
    },
    timers: {
      activeHours: 0,
      idleTimerHours: 0,
    },
    pet: {
      species: "",
      quality: "",
      level: 1,
      evolution: 0,
      stats: createEmptyPetStats(),
      notes: "",
    },
    ownedPets: [],
    skills: {},
    metricsSnapshot: undefined,
    gear: { ...DEFAULT_GEAR },
    gearTiers: { ...DEFAULT_GEAR_TIERS },
    tools: { ...DEFAULT_TOOLS },
    housing: createDefaultHousing(),
    importSource: createDefaultImportSource(),
    fieldSources: {},
    synced: undefined,
    overrides: {},
    museum: undefined,
    createdAt: now,
    updatedAt: now,
  };
}

function stripSyncedMuseumIfNeeded(altProfile: CharacterProfile): CharacterProfile {
  if (!altProfile.museum && altProfile.synced?.values?.museum) {
    const nextValues = { ...altProfile.synced.values };
    delete nextValues.museum;
    return { ...altProfile, synced: { ...altProfile.synced, values: nextValues } };
  }
  return altProfile;
}

export function sanitizeProfile(input: Partial<CharacterProfile> | null | undefined): CharacterProfile {
  const base = createDefaultProfile(
    typeof input?.name === "string" && input.name.trim() ? input.name.trim() : "New Character",
  );
  const next: CharacterProfile = {
    ...base,
    ...input,
    schemaVersion: input?.schemaVersion === 2 ? 2 : 1,
    id: typeof input?.id === "string" && input.id ? input.id : base.id,
    name: typeof input?.name === "string" ? input.name.slice(0, 40) : base.name,
    kind: input?.kind === "alt" ? "alt" : "main",
    className:
      typeof input?.className === "string" && input.className.trim()
        ? input.className.trim().slice(0, 40)
        : base.className,
    imageUrl: cleanUrlString(input?.imageUrl) || base.imageUrl,
    backgroundUrl: cleanUrlString(input?.backgroundUrl) || base.backgroundUrl,
    currentStatus: typeof input?.currentStatus === "string" ? input.currentStatus.trim().slice(0, 40) : "",
    location: sanitizeProfileLocation(input?.location),
    guild: sanitizeProfileGuild(input?.guild),
    combatStyle:
      input?.combatStyle === "dualDaggers" || input?.combatStyle === "bow" ? input.combatStyle : "swordShield",
    notes: typeof input?.notes === "string" ? input.notes.slice(0, 500) : "",
    levels: { ...base.levels, ...(input?.levels || {}) },
    secondaryStats: { ...base.secondaryStats, ...(input?.secondaryStats || {}) },
    magicFind: { ...base.magicFind, ...(input?.magicFind || {}) },
    efficiency: { ...base.efficiency, ...(input?.efficiency || {}) },
    boosts: { ...base.boosts, ...(input?.boosts || {}) },
    timers: { ...base.timers, ...(input?.timers || {}) },
    pet: {
      ...base.pet,
      ...(input?.pet || {}),
      stats: { ...base.pet.stats, ...(input?.pet?.stats || {}) },
    },
    ownedPets: sanitizeProfileOwnedPets(input?.ownedPets),
    skills: sanitizeProfileSkills(input?.skills),
    metricsSnapshot: sanitizeProfileMetrics(input?.metricsSnapshot),
    gear: { ...DEFAULT_GEAR, ...(input?.gear || {}) },
    gearTiers: { ...DEFAULT_GEAR_TIERS, ...(input?.gearTiers || {}) },
    tools: { ...DEFAULT_TOOLS, ...(input?.tools || {}) },
    housing: sanitizeHousing({ ...base.housing, ...(input?.housing || {}) }),
    importSource: sanitizeProfileImportSource(input?.importSource),
    fieldSources: sanitizeProfileFieldSources(input?.fieldSources),
    synced: sanitizeProfileSyncedSnapshot(input?.synced, sanitizeProfileMetrics),
    overrides: sanitizeProfileOverrides(input?.overrides),
    museum: (() => {
      const sanitized = sanitizeMuseumSnapshot(input?.museum);
      return sanitized?.status === "unchanged" ? undefined : sanitized;
    })(),
    createdAt: typeof input?.createdAt === "string" ? input.createdAt : base.createdAt,
    updatedAt: typeof input?.updatedAt === "string" ? input.updatedAt : base.updatedAt,
  };

  for (const key of Object.keys(next.levels) as Array<keyof CharacterProfile["levels"]>) {
    next.levels[key] = cleanNumber(next.levels[key]);
  }
  for (const key of Object.keys(next.secondaryStats) as Array<keyof CharacterProfile["secondaryStats"]>) {
    next.secondaryStats[key] = cleanNumber(next.secondaryStats[key]);
  }
  for (const key of ["combat", "dungeon", "worldBoss", "dailyStreak"] as const) {
    next.magicFind[key] = cleanNumber(next.magicFind[key]);
  }
  next.magicFind.dailyStreakLastAutoDate =
    typeof next.magicFind.dailyStreakLastAutoDate === "string" ? next.magicFind.dailyStreakLastAutoDate : "";
  for (const key of Object.keys(next.efficiency) as Array<keyof CharacterProfile["efficiency"]>) {
    next.efficiency[key] = cleanNumber(next.efficiency[key]);
  }
  next.boosts.barteringLevel = cleanNumber(next.boosts.barteringLevel);
  if (next.boosts.barteringLevel !== "") {
    next.boosts.barteringLevel = Math.min(100, Math.max(0, Number(next.boosts.barteringLevel)));
  }
  if (
    !["none", "first", "second", "third", "fourth", "fifthSeventh", "fourthSeventh", "eighthTenth"].includes(
      next.boosts.conquestRank,
    )
  ) {
    next.boosts.conquestRank = "none";
  }
  for (const key of Object.keys(next.timers) as Array<keyof CharacterProfile["timers"]>) {
    next.timers[key] = cleanNumber(next.timers[key]);
  }
  next.pet.level = cleanNumber(next.pet.level);
  next.pet.evolution = cleanNumber(next.pet.evolution);
  for (const key of Object.keys(next.pet.stats) as Array<keyof CharacterProfile["pet"]["stats"]>) {
    next.pet.stats[key] = cleanNumber(next.pet.stats[key]);
  }
  for (const key of Object.keys(next.gearTiers)) {
    next.gearTiers[key] = cleanNumber(next.gearTiers[key]);
    if (next.gearTiers[key] !== "") next.gearTiers[key] = Math.max(1, Number(next.gearTiers[key]));
  }
  next.housing = sanitizeHousing(next.housing);

  const metricsCleaned = stripMismatchedMetrics(next);
  if (metricsCleaned.kind === "alt") {
    return stripSyncedMuseumIfNeeded(sanitizeAltMuseumSnapshot(metricsCleaned) as CharacterProfile);
  }
  return metricsCleaned;
}

export function sanitizeProfilesState(input: Partial<ProfilesState> | null | undefined): ProfilesState {
  const profiles = Array.isArray(input?.profiles)
    ? input.profiles.slice(0, MAX_PROFILES).map((profile) => sanitizeProfile(profile))
    : [];
  const explicitMainIndex = profiles.findIndex((profile) => profile.kind === "main");
  const mainIndex = explicitMainIndex >= 0 ? explicitMainIndex : 0;
  const mainProfile = profiles[mainIndex];
  const normalizedProfiles = profiles.map((profile, index) => {
    const kind = index === mainIndex ? ("main" as const) : ("alt" as const);
    const nextProfile: CharacterProfile = { ...profile, kind };
    if (kind !== "alt") return nextProfile;
    return stripSyncedMuseumIfNeeded(
      sanitizeAltMuseumSnapshot(nextProfile, {
        hasRootMuseum: Boolean(mainProfile?.museum),
        rootHashTail: mainProfile?.importSource?.characterHashTail,
        rootMuseumTail: mainProfile?.museum?.sourceHashTail,
      }),
    );
  });
  return {
    schemaVersion: PROFILE_SCHEMA_VERSION,
    activeProfileId: normalizedProfiles.some((profile) => profile.id === input?.activeProfileId)
      ? String(input?.activeProfileId)
      : normalizedProfiles[0]?.id || null,
    profiles: normalizedProfiles,
  };
}
