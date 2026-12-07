import {
  collectProfileFieldPaths,
  markProfileFieldSources,
  sanitizeProfile,
  sanitizeProfileImportSource,
  type CharacterProfile,
  type ProfileImportSource,
} from "@/lib/profiles";
import { sanitizeMuseumSnapshot } from "@/lib/museum";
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
  Partial<Omit<CharacterProfile, "id" | "createdAt" | "updatedAt" | "fieldSources">>,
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
  "createdAt",
  "updatedAt",
  "fieldSources",
  "importSource",
]);
const IMPORT_REPLACE_ROOTS = new Set([
  "metricsSnapshot",
  "museum",
  "ownedPets",
  "skills",
]);

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === "object" && !Array.isArray(value);
}

function getPathValue(source: unknown, path: string): unknown {
  return path.split(".").reduce<unknown>((current, key) => {
    if (!isPlainObject(current)) return undefined;
    return current[key];
  }, source);
}

function setPathValue(target: Record<string, unknown>, path: string, value: unknown) {
  const parts = path.split(".");
  let cursor = target;
  parts.slice(0, -1).forEach((part) => {
    if (!isPlainObject(cursor[part])) cursor[part] = {};
    cursor = cursor[part] as Record<string, unknown>;
  });
  cursor[parts[parts.length - 1]] = value;
}

function pathRoot(path: string) {
  return path.split(".")[0] || "";
}

function collectImportDraftPaths(importedDraft: ImportedProfileDraft) {
  const rawPaths = collectProfileFieldPaths(importedDraft)
    .filter((path) => !IMPORT_METADATA_ROOTS.has(pathRoot(path)));
  const replaceRoots = new Set(rawPaths.map(pathRoot).filter((root) => IMPORT_REPLACE_ROOTS.has(root)));
  return [
    ...Array.from(replaceRoots),
    ...rawPaths.filter((path) => !replaceRoots.has(pathRoot(path))),
  ];
}

function isEmptyManualValue(value: unknown) {
  return typeof value === "undefined"
    || value === null
    || value === ""
    || value === "Standard"
    || (typeof value === "number" && value === 0);
}

function shouldPreserveManual(existing: CharacterProfile, path: string, nextValue: unknown) {
  if (existing.fieldSources[path]?.source !== "manual") return false;
  if (typeof nextValue === "undefined") return true;
  return !isEmptyManualValue(getPathValue(existing, path));
}

export function normalizeIdleMmoProfileImport(
  input: WorkerNormalizedProfileInput,
): ImportedProfileDraft {
  const draft = normalizeWorkerIdleMmoProfileImport(input);
  return {
    ...draft,
    museum: draft.museum ? sanitizeMuseumSnapshot(draft.museum) : undefined,
  };
}

export function mergeImportedProfileDraft(
  existing: CharacterProfile,
  importedDraft: ImportedProfileDraft,
  importedAt = new Date().toISOString(),
): ImportedProfileMergeResult {
  const sanitizedExisting = sanitizeProfile(existing);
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

  const draftPaths = collectImportDraftPaths(effectiveDraft);
  const appliedPaths: string[] = [];
  const skippedManualPaths: string[] = [];
  const merged = JSON.parse(JSON.stringify(sanitizedExisting)) as Record<string, unknown>;

  for (const path of draftPaths) {
    const nextValue = getPathValue(effectiveDraft, path);
    if (typeof nextValue === "undefined") continue;
    if (shouldPreserveManual(sanitizedExisting, path, nextValue)) {
      skippedManualPaths.push(path);
      continue;
    }
    setPathValue(merged, path, nextValue);
    appliedPaths.push(path);
  }

  const previousImportSource = sanitizedExisting.importSource;
  const incomingImportSource = sanitizeProfileImportSource({
    ...previousImportSource,
    ...importedDraft.importSource,
    mode: previousImportSource.mode === "manual" ? "mixed" : previousImportSource.mode,
    refreshedAt: importedAt,
    importedSections: Array.from(new Set([
      ...previousImportSource.importedSections,
      ...(importedDraft.importSource?.importedSections || []),
    ])),
    missingOrPrivate: Array.from(new Set([
      ...previousImportSource.missingOrPrivate,
      ...(importedDraft.importSource?.missingOrPrivate || []),
    ])),
  });

  const profile = sanitizeProfile({
    ...merged,
    importSource: incomingImportSource,
    fieldSources: markProfileFieldSources(
      sanitizedExisting.fieldSources,
      appliedPaths,
      "imported",
      importedAt,
    ),
    updatedAt: importedAt,
  } as Partial<CharacterProfile>);

  return {
    profile,
    appliedPaths,
    skippedManualPaths,
  };
}
