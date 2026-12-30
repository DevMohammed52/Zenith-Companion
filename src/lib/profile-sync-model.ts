import skillXpLevels from "@/data/skill-xp-levels.json";
import type {
  CharacterProfile,
  ProfileFieldSource,
  ProfileMetricsSnapshot,
  ProfileOverrideEntry,
  ProfileSyncedSnapshot,
} from "@/lib/profile-types";

export const PROFILE_SCHEMA_VERSION = 2 as const;
export const SYNC_HASH_COOLDOWN_MS = 10 * 60 * 1000;
export const SYNC_STALE_AFTER_MS = 24 * 60 * 60 * 1000;

const METADATA_ROOTS = new Set([
  "schemaVersion",
  "id",
  "kind",
  "createdAt",
  "updatedAt",
  "fieldSources",
  "importSource",
  "synced",
  "overrides",
]);

const SYNC_WHOLE_ROOTS = new Set([
  "metricsSnapshot",
  "museum",
  "ownedPets",
]);

const SKILL_LEVEL_SYNC_PAIRS: Record<string, string> = {
  "boosts.barteringLevel": "skills.bartering.level",
  "skills.bartering.level": "boosts.barteringLevel",
};

const SKILL_XP_TABLE = skillXpLevels as Record<
  string,
  { level: number; expForNextLevel: number; totalExpToReach: number }
>;

export type MetricDeltaEntry = {
  category: string;
  metric: string;
  value: number;
  previous?: number;
  delta: number;
};

export type SkillXpProgress = {
  level: number;
  experience: number;
  percent: number;
  xpIntoLevel: number;
  xpForNextLevel: number;
  xpRemaining: number;
  isAscendedOrMax: boolean;
};

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === "object" && !Array.isArray(value);
}

function cloneJson<T>(value: T): T {
  if (value === undefined) return value;
  return JSON.parse(JSON.stringify(value)) as T;
}

export function getProfilePathValue(source: unknown, path: string): unknown {
  if (!path) return undefined;
  return path.split(".").reduce<unknown>((current, key) => {
    if (!isPlainObject(current)) return undefined;
    return current[key];
  }, source);
}

export function setProfilePathValue(
  target: Record<string, unknown>,
  path: string,
  value: unknown,
): void {
  const parts = path.split(".").filter(Boolean);
  if (!parts.length) return;
  let cursor = target;
  for (let i = 0; i < parts.length - 1; i += 1) {
    const part = parts[i]!;
    if (!isPlainObject(cursor[part])) {
      cursor[part] = {};
    }
    cursor = cursor[part] as Record<string, unknown>;
  }
  cursor[parts[parts.length - 1]!] = value;
}

export function deleteProfilePathValue(
  target: Record<string, unknown>,
  path: string,
): void {
  const parts = path.split(".").filter(Boolean);
  if (!parts.length) return;
  let cursor: Record<string, unknown> = target;
  for (let i = 0; i < parts.length - 1; i += 1) {
    const part = parts[i]!;
    if (!isPlainObject(cursor[part])) return;
    cursor = cursor[part] as Record<string, unknown>;
  }
  delete cursor[parts[parts.length - 1]!];
}

export function flattenSyncLeafPaths(
  input: unknown,
  prefix = "",
): Array<[string, unknown]> {
  if (!isPlainObject(input)) return [];
  const entries: Array<[string, unknown]> = [];
  for (const [key, value] of Object.entries(input)) {
    const nextPath = prefix ? `${prefix}.${key}` : key;
    const root = nextPath.split(".")[0] || "";
    if (METADATA_ROOTS.has(root)) continue;
    if (value === undefined) continue;

    if (SYNC_WHOLE_ROOTS.has(nextPath)) {
      entries.push([nextPath, cloneJson(value)]);
      continue;
    }

    if (isPlainObject(value)) {
      const nested = flattenSyncLeafPaths(value, nextPath);
      if (nested.length > 0) {
        entries.push(...nested);
      }
      continue;
    }

    entries.push([nextPath, cloneJson(value)]);
  }
  return entries;
}

export function sanitizeProfileOverrides(
  input: unknown,
): Record<string, ProfileOverrideEntry> {
  if (!isPlainObject(input)) return {};
  const next: Record<string, ProfileOverrideEntry> = {};
  for (const [path, rawEntry] of Object.entries(input)) {
    if (!path || path.length > 160 || !isPlainObject(rawEntry)) continue;
    if (!("value" in rawEntry)) continue;
    const updatedAt =
      typeof rawEntry.updatedAt === "string" && Number.isFinite(Date.parse(rawEntry.updatedAt))
        ? rawEntry.updatedAt
        : new Date().toISOString();
    next[path] = {
      value: rawEntry.value === undefined ? "" : cloneJson(rawEntry.value),
      updatedAt,
    };
  }
  return next;
}

export function sanitizeProfileSyncedSnapshot(
  input: unknown,
  sanitizeMetrics: (raw: unknown) => ProfileMetricsSnapshot | undefined,
): ProfileSyncedSnapshot | undefined {
  if (!isPlainObject(input)) return undefined;
  const rawValues = isPlainObject(input.values) ? input.values : {};
  const values: Record<string, unknown> = {};
  for (const [path, val] of Object.entries(rawValues)) {
    if (!path || path.length > 160 || val === undefined) continue;
    values[path] = cloneJson(val);
  }
  const metricsSnapshot = sanitizeMetrics(input.metricsSnapshot);
  const previousMetricsSnapshot = sanitizeMetrics(input.previousMetricsSnapshot);
  const syncedAt =
    typeof input.syncedAt === "string" && Number.isFinite(Date.parse(input.syncedAt))
      ? input.syncedAt
      : undefined;
  const characterHash =
    typeof input.characterHash === "string" && input.characterHash.trim()
      ? input.characterHash.trim().slice(0, 100)
      : undefined;
  const characterHashTail =
    typeof input.characterHashTail === "string" && input.characterHashTail.trim()
      ? input.characterHashTail.trim().slice(-12)
      : undefined;
  const characterHashDigest =
    typeof input.characterHashDigest === "string" && input.characterHashDigest.trim()
      ? input.characterHashDigest.trim().slice(0, 128)
      : undefined;

  if (
    !syncedAt &&
    !characterHash &&
    !characterHashTail &&
    !metricsSnapshot &&
    Object.keys(values).length === 0
  ) {
    return undefined;
  }

  return {
    ...(syncedAt ? { syncedAt } : {}),
    ...(characterHash ? { characterHash } : {}),
    ...(characterHashTail ? { characterHashTail } : {}),
    ...(characterHashDigest ? { characterHashDigest } : {}),
    values,
    ...(metricsSnapshot ? { metricsSnapshot } : {}),
    ...(previousMetricsSnapshot ? { previousMetricsSnapshot } : {}),
  };
}

export function canonicalOverrideKey(path: string): string {
  if (path.startsWith("skills.") && path.split(".").length === 2) {
    return `${path}.level`;
  }
  return path;
}

export function isProfileFieldOverridden(
  profile: Pick<CharacterProfile, "overrides" | "fieldSources"> | null | undefined,
  path: string,
): boolean {
  if (!profile) return false;
  const overrides = profile.overrides;
  if (overrides) {
    if (path in overrides) return true;
    const canonical = canonicalOverrideKey(path);
    if (canonical in overrides) return true;
    const rootSkill = path.match(/^skills\.([^.]+)\.level$/)?.[1];
    if (rootSkill && `skills.${rootSkill}` in overrides) return true;
  }
  return false;
}

export function getProfileFieldSyncedValue(
  profile: Pick<CharacterProfile, "synced"> | null | undefined,
  path: string,
): { found: boolean; value: unknown } {
  const values = profile?.synced?.values;
  if (!values) return { found: false, value: undefined };
  if (path in values) return { found: true, value: values[path] };
  const canonical = canonicalOverrideKey(path);
  if (canonical in values) return { found: true, value: values[canonical] };
  return { found: false, value: undefined };
}

export function hasMetricsChanged(
  previous: ProfileMetricsSnapshot | undefined,
  next: ProfileMetricsSnapshot | undefined,
): boolean {
  if (!previous || !next) return false;
  const categories = new Set([
    ...Object.keys(previous.categories || {}),
    ...Object.keys(next.categories || {}),
  ]);
  for (const cat of categories) {
    const prevCat = previous.categories?.[cat] || {};
    const nextCat = next.categories?.[cat] || {};
    const metrics = new Set([...Object.keys(prevCat), ...Object.keys(nextCat)]);
    for (const metric of metrics) {
      if (prevCat[metric] !== nextCat[metric]) return true;
    }
  }
  return false;
}

export function computeMetricsDeltas(
  current: ProfileMetricsSnapshot | undefined,
  previous: ProfileMetricsSnapshot | undefined,
): Record<string, Record<string, MetricDeltaEntry>> {
  if (!current?.categories) return {};
  const result: Record<string, Record<string, MetricDeltaEntry>> = {};
  for (const [category, metrics] of Object.entries(current.categories)) {
    const prevMetrics = previous?.categories?.[category];
    const catOut: Record<string, MetricDeltaEntry> = {};
    for (const [metric, value] of Object.entries(metrics)) {
      const prevVal = prevMetrics && typeof prevMetrics[metric] === "number" ? prevMetrics[metric] : undefined;
      catOut[metric] = {
        category,
        metric,
        value,
        previous: prevVal,
        delta: prevVal !== undefined ? value - prevVal : 0,
      };
    }
    if (Object.keys(catOut).length > 0) {
      result[category] = catOut;
    }
  }
  return result;
}

export function getSkillXpProgress(
  levelInput: number | "" | undefined,
  experienceInput: number | "" | undefined,
): SkillXpProgress | null {
  const level = Number(levelInput);
  const experience = Number(experienceInput);
  if (!Number.isFinite(level) || level < 1 || !Number.isFinite(experience) || experience < 0) {
    return null;
  }
  const roundedLevel = Math.floor(level);
  if (roundedLevel >= 100) {
    return {
      level: roundedLevel,
      experience,
      percent: 100,
      xpIntoLevel: 0,
      xpForNextLevel: 0,
      xpRemaining: 0,
      isAscendedOrMax: true,
    };
  }
  const currentRow = SKILL_XP_TABLE[String(roundedLevel)];
  const nextRow = SKILL_XP_TABLE[String(roundedLevel + 1)];
  if (!currentRow || !nextRow) return null;
  const span = Math.max(1, nextRow.totalExpToReach - currentRow.totalExpToReach);
  const into = Math.max(0, experience - currentRow.totalExpToReach);
  const percent = Math.min(100, Math.max(0, (into / span) * 100));
  const remaining = Math.max(0, nextRow.totalExpToReach - experience);
  return {
    level: roundedLevel,
    experience,
    percent,
    xpIntoLevel: Math.min(span, into),
    xpForNextLevel: span,
    xpRemaining: remaining,
    isAscendedOrMax: false,
  };
}

export function isProfileSyncStale(
  profile: CharacterProfile | null | undefined,
  nowMs = Date.now(),
  staleAfterMs = SYNC_STALE_AFTER_MS,
): boolean {
  if (!profile) return false;
  const hasSyncTarget = Boolean(
    profile.importSource?.characterHash ||
    profile.synced?.characterHash ||
    profile.importSource?.importedAt ||
    profile.importSource?.refreshedAt,
  );
  if (!hasSyncTarget) return false;
  const ts = profile.importSource?.refreshedAt || profile.synced?.syncedAt || profile.importSource?.importedAt;
  if (!ts) return true;
  const parsed = Date.parse(ts);
  if (!Number.isFinite(parsed)) return true;
  return nowMs - parsed > staleAfterMs;
}

export function getSyncCooldownRemainingMs(
  profile: CharacterProfile | null | undefined,
  nowMs = Date.now(),
  cooldownMs = SYNC_HASH_COOLDOWN_MS,
): number {
  if (!profile) return 0;
  const ts = profile.synced?.syncedAt || profile.importSource?.refreshedAt || profile.importSource?.importedAt;
  if (!ts) return 0;
  const parsed = Date.parse(ts);
  if (!Number.isFinite(parsed)) return 0;
  return Math.max(0, cooldownMs - (nowMs - parsed));
}

export function formatProfileSyncAge(timestamp?: string, nowMs = Date.now()): string {
  if (!timestamp) return "Never";
  const parsed = Date.parse(timestamp);
  if (!Number.isFinite(parsed)) return "Unknown";
  const diffMs = Math.max(0, nowMs - parsed);
  const diffMin = Math.floor(diffMs / 60_000);
  if (diffMin < 1) return "Just now";
  if (diffMin < 60) return `${diffMin}m ago`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return `${diffHr}h ago`;
  const diffDays = Math.floor(diffHr / 24);
  return `${diffDays}d ago`;
}

export function migrateProfileToV2(
  profile: CharacterProfile,
  cachedHashesByTail?: Map<string, string>,
): CharacterProfile {
  if (profile.schemaVersion === 2 && (profile.overrides || profile.synced)) {
    const hashTail = profile.importSource?.characterHashTail;
    const backfillHash =
      !profile.importSource?.characterHash && hashTail
        ? cachedHashesByTail?.get(hashTail.toLowerCase())
        : undefined;
    if (!backfillHash) return profile;
    return {
      ...profile,
      importSource: {
        ...profile.importSource,
        characterHash: backfillHash,
      },
      synced: profile.synced
        ? { ...profile.synced, characterHash: profile.synced.characterHash || backfillHash }
        : undefined,
    };
  }

  const overrides: Record<string, ProfileOverrideEntry> = {
    ...(profile.overrides || {}),
  };
  const syncedValues: Record<string, unknown> = {
    ...(profile.synced?.values || {}),
  };
  const fieldSources = profile.fieldSources || {};

  for (const [rawPath, meta] of Object.entries(fieldSources)) {
    const path = canonicalOverrideKey(rawPath);
    if (!path || METADATA_ROOTS.has(path.split(".")[0] || "")) continue;
    const currentValue = getProfilePathValue(profile, path);
    if (meta.source === "manual") {
      if (currentValue !== undefined) {
        overrides[path] = {
          value: cloneJson(currentValue),
          updatedAt: meta.updatedAt || profile.updatedAt,
        };
      }
      continue;
    }
    if (meta.source === "imported" && currentValue !== undefined) {
      syncedValues[path] = cloneJson(currentValue);
    }
  }

  // Legacy skill maps might only have `fieldSources.skills` marked "imported"
  if (fieldSources.skills?.source === "imported" && isPlainObject(profile.skills)) {
    for (const [skillPath, skillVal] of flattenSyncLeafPaths({ skills: profile.skills })) {
      if (!(skillPath in syncedValues)) syncedValues[skillPath] = skillVal;
    }
  }

  const hashTail = profile.importSource?.characterHashTail;
  const backfillHash =
    profile.importSource?.characterHash ||
    (hashTail ? cachedHashesByTail?.get(hashTail.toLowerCase()) : undefined);

  const syncedAt = profile.importSource?.refreshedAt || profile.importSource?.importedAt;
  const hasSyncedData = Boolean(
    syncedAt ||
    profile.metricsSnapshot ||
    Object.keys(syncedValues).length > 0 ||
    backfillHash,
  );

  return {
    ...profile,
    schemaVersion: PROFILE_SCHEMA_VERSION,
    importSource: {
      ...profile.importSource,
      ...(backfillHash ? { characterHash: backfillHash } : {}),
    },
    synced: hasSyncedData
      ? {
          ...(syncedAt ? { syncedAt } : {}),
          ...(backfillHash ? { characterHash: backfillHash } : {}),
          ...(hashTail ? { characterHashTail: hashTail } : {}),
          ...(profile.importSource?.characterHashDigest
            ? { characterHashDigest: profile.importSource.characterHashDigest }
            : {}),
          values: syncedValues,
          ...(profile.metricsSnapshot
            ? { metricsSnapshot: cloneJson(profile.metricsSnapshot) }
            : {}),
          ...(profile.synced?.previousMetricsSnapshot
            ? { previousMetricsSnapshot: cloneJson(profile.synced.previousMetricsSnapshot) }
            : {}),
        }
      : undefined,
    overrides,
  };
}

export function resetProfileFieldValueToSynced(
  profile: CharacterProfile,
  rawPath: string,
  nowIso = new Date().toISOString(),
): CharacterProfile {
  const path = canonicalOverrideKey(rawPath);
  const pathsToReset = new Set<string>([path]);
  const pairedKey = SKILL_LEVEL_SYNC_PAIRS[path];
  if (pairedKey) {
    pathsToReset.add(pairedKey);
  }
  const nextOverrides = { ...(profile.overrides || {}) };
  const nextFieldSources: Record<string, ProfileFieldSource> = { ...(profile.fieldSources || {}) };
  const mutable = cloneJson(profile) as unknown as Record<string, unknown>;
  let restoredAny = false;

  const fallbackSyncedBartering = pairedKey
    ? getProfileFieldSyncedValue(profile, path).found
      ? getProfileFieldSyncedValue(profile, path)
      : getProfileFieldSyncedValue(profile, pairedKey)
    : null;

  for (const key of pathsToReset) {
    const syncedEntry = getProfileFieldSyncedValue(profile, key);
    const resolvedEntry = syncedEntry.found ? syncedEntry : fallbackSyncedBartering?.found ? fallbackSyncedBartering : null;
    if (pairedKey && key === pairedKey && !resolvedEntry) {
      continue;
    }

    delete nextOverrides[key];
    // Also remove any uncanonicalized legacy skill key (e.g. skills.woodcutting)
    const skillShort = key.match(/^skills\.([^.]+)\.level$/)?.[1];
    if (skillShort) {
      delete nextOverrides[`skills.${skillShort}`];
      delete nextFieldSources[`skills.${skillShort}`];
    }

    if (resolvedEntry) {
      setProfilePathValue(mutable, key, cloneJson(resolvedEntry.value));
      nextFieldSources[key] = {
        source: "imported",
        updatedAt: nowIso,
        importedAt: profile.synced?.syncedAt || nowIso,
      };
      restoredAny = true;
    } else {
      delete nextFieldSources[key];
    }
  }

  if (!restoredAny && Object.keys(nextOverrides).length === Object.keys(profile.overrides || {}).length) {
    return profile;
  }

  const nextProfile = mutable as unknown as CharacterProfile;
  nextProfile.overrides = nextOverrides;
  nextProfile.fieldSources = nextFieldSources;
  if (Object.keys(nextOverrides).length === 0 && nextProfile.synced && nextProfile.importSource?.mode === "mixed") {
    nextProfile.importSource = { ...nextProfile.importSource, mode: "imported" };
  }
  nextProfile.updatedAt = nowIso;
  return nextProfile;
}

export function resetAllProfileOverridesToSynced(
  profile: CharacterProfile,
  nowIso = new Date().toISOString(),
): CharacterProfile {
  const keys = Object.keys(profile.overrides || {});
  if (!keys.length) return profile;
  let next = profile;
  for (const key of keys) {
    next = resetProfileFieldValueToSynced(next, key, nowIso);
  }
  // Ensure any remaining overrides without synced values are cleared too
  const nextFieldSources = { ...(next.fieldSources || {}) };
  for (const key of keys) {
    if (!getProfileFieldSyncedValue(profile, key).found) {
      delete nextFieldSources[key];
    }
  }
  return {
    ...next,
    overrides: {},
    fieldSources: nextFieldSources,
    importSource: {
      ...next.importSource,
      mode: next.synced ? "imported" : "manual",
    },
    updatedAt: nowIso,
  };
}
