import {
  markProfileFieldSources,
  sanitizeProfile,
  sanitizeProfileImportSource,
  type CharacterProfile,
  type ProfileImportSource,
  type ProfileOverrideEntry,
} from "@/lib/profiles";
import { resolveUnchangedMuseum, sanitizeMuseumSnapshot } from "@/lib/museum";
import {
  PROFILE_SCHEMA_VERSION,
  canonicalOverrideKey,
  flattenSyncLeafPaths,
  hasMetricsChanged,
  migrateProfileToV2,
  setProfilePathValue,
} from "@/lib/profile-sync-model";
import {
  API_CLASS_TO_PROFILE_CLASS,
  ASCENSION_SKILL_KEYS,
  normalizeApiClassName,
  normalizeIdleMmoProfileImport as normalizeWorkerIdleMmoProfileImport,
  sha256Hex,
  type WorkerNormalizedProfileInput,
} from "../../cloudflare/profile-import-worker/src/normalize.mjs";

export {
  API_CLASS_TO_PROFILE_CLASS,
  ASCENSION_SKILL_KEYS,
  normalizeApiClassName,
  sha256Hex,
};

export type ImportedProfileDraft = Omit<
  Partial<Omit<CharacterProfile, "id" | "createdAt" | "updatedAt" | "fieldSources" | "synced" | "overrides" | "importSource">>,
  "boosts"
> & {
  boosts?: Partial<CharacterProfile["boosts"]>;
  importSource?: Partial<ProfileImportSource>;
};

export type ImportedProfileMergeResult = {
  profile: CharacterProfile;
  appliedPaths: string[];
  skippedManualPaths: string[];
};

const IMPORT_METADATA_ROOTS = new Set([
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

function cloneValue<T>(value: T): T {
  if (value === undefined) return value;
  return JSON.parse(JSON.stringify(value)) as T;
}

function hasManualOverride(
  existing: CharacterProfile,
  overrides: Record<string, ProfileOverrideEntry>,
  path: string,
): boolean {
  // Replacement snapshots like ownedPets must never lock permanently via fieldSources
  if (path === "ownedPets") return path in overrides;
  if (path in overrides) return true;
  const canonical = canonicalOverrideKey(path);
  if (canonical in overrides) return true;
  // Backward check for uncanonicalized v1 skill keys like `skills.woodcutting`
  const skillShort = path.match(/^skills\.([^.]+)\.level$/)?.[1];
  if (skillShort && `skills.${skillShort}` in overrides) return true;
  if (canonical === "boosts.barteringLevel" && hasManualOverrideRaw(existing, overrides, "skills.bartering.level")) {
    return true;
  }
  if (canonical === "skills.bartering.level" && hasManualOverrideRaw(existing, overrides, "boosts.barteringLevel")) {
    return true;
  }
  if (existing.fieldSources?.[path]?.source === "manual") return true;
  if (skillShort && existing.fieldSources?.[`skills.${skillShort}`]?.source === "manual") return true;
  return false;
}

function hasManualOverrideRaw(
  existing: CharacterProfile,
  overrides: Record<string, ProfileOverrideEntry>,
  path: string,
): boolean {
  if (path in overrides) return true;
  if (existing.fieldSources?.[path]?.source === "manual") return true;
  return false;
}

export function normalizeIdleMmoProfileImport(
  input: WorkerNormalizedProfileInput,
): ImportedProfileDraft {
  const draft = normalizeWorkerIdleMmoProfileImport(input);
  const cleanHash = typeof input.hash === "string" && input.hash.trim() ? input.hash.trim() : undefined;
  return {
    ...draft,
    museum: draft.museum ? sanitizeMuseumSnapshot(draft.museum) : undefined,
    importSource: draft.importSource
      ? {
          ...draft.importSource,
          ...(cleanHash ? { characterHash: cleanHash } : {}),
        }
      : undefined,
  };
}

export function mergeImportedProfileDraft(
  existing: CharacterProfile,
  importedDraft: ImportedProfileDraft,
  importedAt = new Date().toISOString(),
  options?: { characterHash?: string },
): ImportedProfileMergeResult {
  const migratedExisting = migrateProfileToV2(sanitizeProfile(existing));
  const skillBarteringRaw = importedDraft.skills?.bartering?.level;
  const fallbackBartering =
    importedDraft.boosts?.barteringLevel === undefined &&
    typeof skillBarteringRaw === "number" &&
    Number.isFinite(skillBarteringRaw)
      ? Math.min(100, Math.max(0, Math.round(skillBarteringRaw)))
      : undefined;

  const effectiveDraft: ImportedProfileDraft =
    fallbackBartering !== undefined
      ? {
          ...importedDraft,
          boosts: {
            ...(importedDraft.boosts || {}),
            barteringLevel: fallbackBartering,
          },
        }
      : importedDraft;

  const overrides: Record<string, ProfileOverrideEntry> = {
    ...(migratedExisting.overrides || {}),
  };

  const incomingMetricsOwner = {
    sourceCharacterId: importedDraft.importSource?.characterId ?? migratedExisting.importSource.characterId,
    sourceHashTail: importedDraft.importSource?.characterHashTail ?? migratedExisting.importSource.characterHashTail,
    sourceHashDigest: importedDraft.importSource?.characterHashDigest ?? migratedExisting.importSource.characterHashDigest,
  };
  const taggedIncomingMetrics = effectiveDraft.metricsSnapshot
    ? {
        ...effectiveDraft.metricsSnapshot,
        ...(effectiveDraft.metricsSnapshot.sourceCharacterId ?? incomingMetricsOwner.sourceCharacterId
          ? { sourceCharacterId: effectiveDraft.metricsSnapshot.sourceCharacterId ?? incomingMetricsOwner.sourceCharacterId }
          : {}),
        ...(effectiveDraft.metricsSnapshot.sourceHashTail ?? incomingMetricsOwner.sourceHashTail
          ? { sourceHashTail: effectiveDraft.metricsSnapshot.sourceHashTail ?? incomingMetricsOwner.sourceHashTail }
          : {}),
        ...(effectiveDraft.metricsSnapshot.sourceHashDigest ?? incomingMetricsOwner.sourceHashDigest
          ? { sourceHashDigest: effectiveDraft.metricsSnapshot.sourceHashDigest ?? incomingMetricsOwner.sourceHashDigest }
          : {}),
      }
    : undefined;

  const resolvedMuseum =
    effectiveDraft.museum?.status === "unchanged"
      ? resolveUnchangedMuseum(effectiveDraft.museum, migratedExisting.museum, importedAt)
      : effectiveDraft.museum;
  const museumWasDropped = effectiveDraft.museum?.status === "unchanged" && !resolvedMuseum;
  const draftWithMuseum: ImportedProfileDraft =
    effectiveDraft.museum?.status === "unchanged"
      ? { ...effectiveDraft, museum: resolvedMuseum }
      : effectiveDraft;

  const effectiveDraftTagged: ImportedProfileDraft = taggedIncomingMetrics
    ? { ...draftWithMuseum, metricsSnapshot: taggedIncomingMetrics }
    : draftWithMuseum;

  const leafEntries = flattenSyncLeafPaths(effectiveDraftTagged).filter(([path]) => {
    const root = path.split(".")[0] || "";
    return !IMPORT_METADATA_ROOTS.has(root);
  });

  const nextSyncedValues: Record<string, unknown> = {
    ...(migratedExisting.synced?.values || {}),
  };

  const appliedPaths: string[] = [];
  const skippedManualPaths: string[] = [];
  const merged = cloneValue(migratedExisting) as unknown as Record<string, unknown>;

  for (const [path, nextValue] of leafEntries) {
    if (nextValue === undefined) continue;
    // Always store raw API data in synced so "Reset to synced" restores the latest game value
    nextSyncedValues[path] = cloneValue(nextValue);

    if (hasManualOverride(migratedExisting, overrides, path)) {
      skippedManualPaths.push(path);
      continue;
    }

    setProfilePathValue(merged, path, cloneValue(nextValue));
    appliedPaths.push(path);
  }

  const rawPrevMetrics = migratedExisting.synced?.metricsSnapshot ?? migratedExisting.metricsSnapshot;
  const prevMetricsOwnerMismatch = Boolean(
    rawPrevMetrics &&
    ((rawPrevMetrics.sourceHashTail &&
      incomingMetricsOwner.sourceHashTail &&
      rawPrevMetrics.sourceHashTail.toLowerCase() !== incomingMetricsOwner.sourceHashTail.toLowerCase()) ||
      (rawPrevMetrics.sourceCharacterId &&
        incomingMetricsOwner.sourceCharacterId &&
        rawPrevMetrics.sourceCharacterId !== incomingMetricsOwner.sourceCharacterId)),
  );
  const prevMetrics = prevMetricsOwnerMismatch ? undefined : rawPrevMetrics;
  const nextMetrics = taggedIncomingMetrics ?? prevMetrics;
  const metricsChanged = hasMetricsChanged(prevMetrics, taggedIncomingMetrics);
  const previousMetricsSnapshot = prevMetricsOwnerMismatch
    ? undefined
    : metricsChanged
      ? cloneValue(prevMetrics)
      : cloneValue(migratedExisting.synced?.previousMetricsSnapshot);
  if (prevMetricsOwnerMismatch && !taggedIncomingMetrics) {
    delete merged.metricsSnapshot;
    delete nextSyncedValues.metricsSnapshot;
  }

  const incomingSections = (importedDraft.importSource?.importedSections || []).filter(
    (section) => !(museumWasDropped && section === "museum"),
  );
  const incomingMissing = importedDraft.importSource?.missingOrPrivate || [];
  const previousImportSource = migratedExisting.importSource;

  // Full character syncs authoritatively replace missingOrPrivate so resolved warnings clear immediately.
  const isFullSectionSync = incomingSections.includes("information");
  const resolvedMissingOrPrivate = isFullSectionSync
    ? incomingMissing
    : previousImportSource.missingOrPrivate.filter((entry) => {
        const cleanEntry = entry.replace(/^alt:[^:]+:/, "").split(".")[0] || entry;
        return !incomingSections.includes(cleanEntry);
      }).concat(incomingMissing);

  const resolvedCharacterHash =
    options?.characterHash?.trim() ||
    importedDraft.importSource?.characterHash?.trim() ||
    previousImportSource.characterHash ||
    migratedExisting.synced?.characterHash;

  const incomingMode = skippedManualPaths.length > 0 || Object.keys(overrides).length > 0
    ? "mixed"
    : "imported";

  const incomingImportSource = sanitizeProfileImportSource({
    ...previousImportSource,
    ...importedDraft.importSource,
    mode: incomingMode,
    characterHash: resolvedCharacterHash,
    importedAt: importedDraft.importSource?.importedAt || previousImportSource.importedAt || importedAt,
    refreshedAt: importedAt,
    importedSections: isFullSectionSync
      ? Array.from(new Set(incomingSections))
      : Array.from(new Set([...previousImportSource.importedSections, ...incomingSections])),
    missingOrPrivate: Array.from(new Set(resolvedMissingOrPrivate)),
  });

  // Also ensure skill bartering stays mirrored cleanly in appliedPaths when not overridden
  if (
    effectiveDraft.boosts?.barteringLevel !== undefined &&
    !hasManualOverride(migratedExisting, overrides, "boosts.barteringLevel") &&
    !appliedPaths.includes("boosts.barteringLevel")
  ) {
    setProfilePathValue(merged, "boosts.barteringLevel", effectiveDraft.boosts.barteringLevel);
    appliedPaths.push("boosts.barteringLevel");
  }

  // Ensure cleared legacy skill overrides do not leak back in
  const fieldSourcesAfter = markProfileFieldSources(
    migratedExisting.fieldSources,
    appliedPaths,
    "imported",
    importedAt,
  );
  for (const [path] of leafEntries) {
    if (appliedPaths.includes(path)) {
      const skillShort = path.match(/^skills\.([^.]+)\.level$/)?.[1];
      if (skillShort && fieldSourcesAfter[`skills.${skillShort}`]?.source === "imported") {
        delete fieldSourcesAfter[`skills.${skillShort}`];
      }
    }
  }

  const profile = sanitizeProfile({
    ...merged,
    schemaVersion: PROFILE_SCHEMA_VERSION,
    importSource: incomingImportSource,
    fieldSources: fieldSourcesAfter,
    synced: {
      syncedAt: importedAt,
      ...(resolvedCharacterHash ? { characterHash: resolvedCharacterHash } : {}),
      ...(incomingImportSource.characterHashTail ? { characterHashTail: incomingImportSource.characterHashTail } : {}),
      ...(incomingImportSource.characterHashDigest ? { characterHashDigest: incomingImportSource.characterHashDigest } : {}),
      values: nextSyncedValues,
      ...(nextMetrics ? { metricsSnapshot: cloneValue(nextMetrics) } : {}),
      ...(previousMetricsSnapshot ? { previousMetricsSnapshot } : {}),
    },
    overrides,
    updatedAt: importedAt,
  } as Partial<CharacterProfile>);

  return {
    profile,
    appliedPaths,
    skippedManualPaths,
  };
}
