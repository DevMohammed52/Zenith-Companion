import type { ImportedProfileDraft, ImportedProfileMergeResult } from "@/lib/profile-import";

export const PROFILE_IMPORT_API_URL = "/api";
export const CHARACTER_HASH_PATTERN = /^[A-Za-z0-9_-]{8,100}$/;
export const QUICK_IMPORT_OPEN_EVENT = "zenith-open-quick-import";
const IDLEMMO_PROFILE_URL_PATTERN = /^https?:\/\/(?:web\.)?idle-mmo\.com\/(?:profile|character)\/([A-Za-z0-9_-]{8,100})(?:[/?#].*)?$/i;

export type CharacterHashParseResult =
  | { ok: true; hash: string; extractedFromUrl: boolean }
  | { ok: false; error: string };

export function extractCharacterHashInput(raw: string): CharacterHashParseResult {
  const cleaned = raw.replace(/[\u200B-\u200D\uFEFF]/g, "").trim();
  if (!cleaned) {
    return { ok: false, error: "Paste your IdleMMO character ID or profile link." };
  }
  const urlMatch = cleaned.match(IDLEMMO_PROFILE_URL_PATTERN);
  if (urlMatch?.[1] && CHARACTER_HASH_PATTERN.test(urlMatch[1])) {
    return { ok: true, hash: urlMatch[1], extractedFromUrl: true };
  }
  if (/^https?:\/\//i.test(cleaned) || cleaned.includes("/")) {
    return { ok: false, error: "That link does not contain a valid IdleMMO character ID." };
  }
  if (!CHARACTER_HASH_PATTERN.test(cleaned)) {
    return { ok: false, error: "Character IDs use 8 to 100 letters, numbers, dashes, or underscores." };
  }
  return { ok: true, hash: cleaned, extractedFromUrl: false };
}

export function openQuickImportModal(): void {
  if (typeof window !== "undefined") {
    window.dispatchEvent(new Event(QUICK_IMPORT_OPEN_EVENT));
  }
}
export const LIVE_IMPORT_STORAGE_KEY = "zenith.profileImport.active.v1";
export const LIVE_IMPORT_CHANNEL = "zenith-profile-import";
export const LIVE_IMPORT_LEASE_KEY = "zenith.profileImport.pollLease.v1";
export const LIVE_IMPORT_LEASE_MS = 18000;
export const LIVE_IMPORT_HASH_HELP_ID = "profile-live-import-hash-help";
export const LIVE_IMPORT_STATUS_ID = "profile-live-import-status";
export const LIVE_IMPORT_ERROR_ID = "profile-live-import-error";

export type LiveProfileImportStatus =
  | "idle"
  | "queued"
  | "running"
  | "waiting_for_budget"
  | "done"
  | "error"
  | "expired";

export type LiveProfileImportCharacter = {
  role?: "root" | "visible_alt";
  draft?: ImportedProfileDraft;
  characterId?: number;
  name?: string;
  className?: string;
};

export type LiveProfileImportResult = {
  rootHashTail?: string;
  requestCount?: number;
  durationMs?: number;
  characters?: LiveProfileImportCharacter[];
  warnings?: string[];
};

export type LiveProfileImportStepKey =
  | "root_baseline"
  | "account_museum"
  | "alt_characters"
  | "final_assembly";

export interface LiveProfileImportStepConfig {
  key: LiveProfileImportStepKey;
  index: number;
  defaultLabel: string;
  gamerCopy: string;
}

export const LIVE_IMPORT_STEPS: readonly LiveProfileImportStepConfig[] = [
  { key: "root_baseline", index: 1, defaultLabel: "Reading root character", gamerCopy: "Reading root character" },
  { key: "account_museum", index: 2, defaultLabel: "Scanning museum", gamerCopy: "Scanning museum" },
  { key: "alt_characters", index: 3, defaultLabel: "Importing alts", gamerCopy: "Importing Alt characters" },
  { key: "final_assembly", index: 4, defaultLabel: "Assembling profile", gamerCopy: "Assembling profile" },
] as const;

export interface ResolvedLiveImportStep {
  step: LiveProfileImportStepKey | string;
  stepIndex: number;
  stepTotal: number;
  stepLabel: string;
  badge: string;
  detail: string;
}

export type LiveProfileImportProgress = {
  current?: number;
  total?: number;
  label?: string;
  estimatedRemainingMs?: number;
  step?: LiveProfileImportStepKey | string;
  stepIndex?: number;
  stepTotal?: number;
  stepLabel?: string;
};

export type LiveProfileImportSnapshot = {
  version: 1;
  jobId: string;
  characterHash?: string;
  characterHashTail?: string;
  targetProfileId?: string;
  savedDraftIndexes?: number[];
  savedDraftKeys?: string[];
  status: LiveProfileImportStatus;
  progress?: LiveProfileImportProgress | null;
  result?: LiveProfileImportResult | null;
  selectedIndex?: number;
  error?: string;
  retryAfterMs?: number | null;
  estimatedMs?: number | null;
  startedAt: number;
  updatedAt: number;
};

export type LiveProfileImportLease = {
  tabId?: string;
  until?: number;
};

export type ProfileImportReview = ImportedProfileMergeResult & {
  draftName?: string;
  targetProfileId?: string;
  targetProfileName?: string;
  importedSections: string[];
  missingOrPrivate: string[];
};

export function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === "object" && !Array.isArray(value);
}

export function formatWaitTime(ms?: number): string {
  if (!ms || !Number.isFinite(ms) || ms <= 0) return "";
  const seconds = Math.ceil(ms / 1000);
  if (seconds < 60) return `${seconds} sec`;
  const minutes = Math.ceil(seconds / 60);
  return `${minutes} min`;
}

export function getRetryAfterMs(payload: unknown): number | null {
  if (!isRecord(payload)) return null;
  if (typeof payload.retryAfterMs === "number" && Number.isFinite(payload.retryAfterMs) && payload.retryAfterMs > 0) {
    return Math.round(payload.retryAfterMs);
  }
  return null;
}

export function getPollAfterMs(payload: unknown, defaultMs = 3500): number {
  if (!isRecord(payload)) return defaultMs;
  if (typeof payload.pollAfterMs === "number" && Number.isFinite(payload.pollAfterMs) && payload.pollAfterMs > 0) {
    return Math.round(payload.pollAfterMs);
  }
  return defaultMs;
}

export function resolveLiveImportStep(
  progress: unknown,
  status?: LiveProfileImportStatus,
): ResolvedLiveImportStep {
  const stepTotal = isRecord(progress) && typeof progress.stepTotal === "number" && progress.stepTotal > 0
    ? progress.stepTotal
    : 4;

  let matchedConfig: LiveProfileImportStepConfig | undefined;

  if (isRecord(progress)) {
    if (typeof progress.stepIndex === "number" && Number.isFinite(progress.stepIndex) && progress.stepIndex >= 1) {
      const clampedIndex = Math.min(stepTotal, Math.round(progress.stepIndex));
      matchedConfig = LIVE_IMPORT_STEPS.find((s) => s.index === clampedIndex);
    }
    if (!matchedConfig && typeof progress.step === "string") {
      matchedConfig = LIVE_IMPORT_STEPS.find((s) => s.key === progress.step);
    }
  }

  if (!matchedConfig) {
    matchedConfig = status === "done" ? LIVE_IMPORT_STEPS[3] : LIVE_IMPORT_STEPS[0];
  }

  const stepLabel =
    isRecord(progress) && typeof progress.stepLabel === "string" && progress.stepLabel.trim()
      ? progress.stepLabel.trim()
      : matchedConfig.defaultLabel;

  const badge = `Step ${matchedConfig.index} of ${stepTotal}: ${stepLabel}`;

  let detail = matchedConfig.gamerCopy;
  if (isRecord(progress) && typeof progress.label === "string" && progress.label.trim()) {
    detail = progress.label.trim();
  } else if (status === "done") {
    detail = "Profile assembled and ready to save.";
  } else if (status === "waiting_for_budget") {
    detail = "IdleMMO rate limit cooldown active. Resuming automatically.";
  }

  return {
    step: matchedConfig.key,
    stepIndex: matchedConfig.index,
    stepTotal,
    stepLabel,
    badge,
    detail,
  };
}

export function isLiveImportTerminal(status: LiveProfileImportStatus): boolean {
  return status === "done" || status === "error" || status === "expired";
}

export function parseLiveImportSnapshot(value: string | null): LiveProfileImportSnapshot | null {
  if (!value) return null;
  try {
    const parsed = JSON.parse(value);
    if (!isRecord(parsed) || parsed.version !== 1 || typeof parsed.jobId !== "string" || !parsed.jobId) return null;
    const status = typeof parsed.status === "string" ? (parsed.status as LiveProfileImportStatus) : "idle";
    if (!["queued", "running", "waiting_for_budget", "done", "error", "expired"].includes(status)) return null;
    const startedAt = typeof parsed.startedAt === "number" ? parsed.startedAt : Date.now();
    const updatedAt = typeof parsed.updatedAt === "number" ? parsed.updatedAt : startedAt;
    const savedDraftIndexes = Array.isArray(parsed.savedDraftIndexes)
      ? parsed.savedDraftIndexes.filter((n): n is number => typeof n === "number" && Number.isInteger(n) && n >= 0)
      : [];
    const savedDraftKeys = Array.isArray(parsed.savedDraftKeys)
      ? parsed.savedDraftKeys.filter((k): k is string => typeof k === "string" && k.length > 0)
      : [];
    return {
      version: 1,
      jobId: parsed.jobId,
      characterHash: typeof parsed.characterHash === "string" ? parsed.characterHash : undefined,
      characterHashTail: typeof parsed.characterHashTail === "string" ? parsed.characterHashTail : undefined,
      targetProfileId: typeof parsed.targetProfileId === "string" ? parsed.targetProfileId : undefined,
      savedDraftIndexes,
      savedDraftKeys,
      status,
      progress: isRecord(parsed.progress) ? parsed.progress : null,
      result: isRecord(parsed.result) ? (parsed.result as LiveProfileImportResult) : null,
      selectedIndex: typeof parsed.selectedIndex === "number" ? parsed.selectedIndex : 0,
      error: typeof parsed.error === "string" ? parsed.error : "",
      retryAfterMs: typeof parsed.retryAfterMs === "number" ? parsed.retryAfterMs : null,
      estimatedMs: typeof parsed.estimatedMs === "number" ? parsed.estimatedMs : null,
      startedAt,
      updatedAt,
    };
  } catch {
    return null;
  }
}

export function parseLiveImportLease(value: string | null): LiveProfileImportLease | null {
  if (!value) return null;
  try {
    const parsed = JSON.parse(value);
    return isRecord(parsed)
      ? {
          tabId: typeof parsed.tabId === "string" ? parsed.tabId : undefined,
          until: typeof parsed.until === "number" ? parsed.until : undefined,
        }
      : null;
  } catch {
    return null;
  }
}

export function profileDraftDisplayName(draft?: ImportedProfileDraft): string {
  return typeof draft?.name === "string" && draft.name.trim() ? draft.name.trim() : "Imported character";
}

export function sortImportedCharacters(
  characters: LiveProfileImportCharacter[],
): LiveProfileImportCharacter[] {
  return characters
    .map((character, originalIndex) => ({ character, originalIndex }))
    .sort((a, b) => {
      const aCreated = Date.parse(a.character.draft?.importSource?.characterCreatedAt || "");
      const bCreated = Date.parse(b.character.draft?.importSource?.characterCreatedAt || "");
      const aHasDate = Number.isFinite(aCreated);
      const bHasDate = Number.isFinite(bCreated);
      if (aHasDate && bHasDate && aCreated !== bCreated) return aCreated - bCreated;

      const aId = Number(a.character.draft?.importSource?.characterId);
      const bId = Number(b.character.draft?.importSource?.characterId);
      const aHasId = Number.isFinite(aId) && aId > 0;
      const bHasId = Number.isFinite(bId) && bId > 0;
      if (aHasId && bHasId && aId !== bId) return aId - bId;

      if (aHasDate !== bHasDate) return aHasDate ? -1 : 1;
      if (aHasId !== bHasId) return aHasId ? -1 : 1;
      return a.originalIndex - b.originalIndex;
    })
    .map(({ character }) => character);
}

export function getImportedCharacterIdentityKey(
  character: LiveProfileImportCharacter | undefined,
  fallbackIndex = 0,
): string {
  const src = character?.draft?.importSource;
  if (src?.characterHashDigest) return `digest:${src.characterHashDigest.toLowerCase()}`;
  if (typeof src?.characterId === "number" && Number.isFinite(src.characterId) && src.characterId > 0) {
    return `id:${src.characterId}`;
  }
  if (typeof character?.characterId === "number" && Number.isFinite(character.characterId) && character.characterId > 0) {
    return `id:${character.characterId}`;
  }
  if (src?.characterHashTail) return `tail:${src.characterHashTail.toLowerCase()}`;
  const name = (character?.draft?.name || character?.name || "").trim().toLowerCase();
  if (name) return `name:${name}:${fallbackIndex}`;
  return `idx:${fallbackIndex}`;
}

export function deriveSavedDraftIndexes(
  characters: LiveProfileImportCharacter[] | undefined,
  savedKeys: readonly string[],
  fallbackIndexes: readonly number[] = [],
): number[] {
  if (!characters?.length) return [];
  if (!savedKeys.length) return fallbackIndexes.filter((i) => i >= 0 && i < characters.length);
  const keySet = new Set(savedKeys);
  const matched: number[] = [];
  for (let i = 0; i < characters.length; i += 1) {
    if (keySet.has(getImportedCharacterIdentityKey(characters[i], i))) {
      matched.push(i);
    }
  }
  return matched;
}

export function normalizeCompletedImportResult(
  rawResult: unknown,
): { nextResult: LiveProfileImportResult; characters: LiveProfileImportCharacter[] } {
  const result = isRecord(rawResult) ? (rawResult as LiveProfileImportResult) : null;
  const rawCharacters = Array.isArray(result?.characters)
    ? result.characters.filter((entry) => isRecord(entry?.draft))
    : [];
  const characters = sortImportedCharacters(rawCharacters);
  return {
    nextResult: result ? { ...result, characters } : { characters: [] },
    characters,
  };
}

export function buildMergedLiveImportSnapshot(
  previous: LiveProfileImportSnapshot | null,
  patch: Partial<LiveProfileImportSnapshot> & { jobId: string; status: LiveProfileImportStatus },
  now = Date.now(),
): LiveProfileImportSnapshot {
  const base = previous && previous.jobId === patch.jobId ? previous : null;
  return {
    version: 1,
    jobId: patch.jobId,
    characterHash: patch.characterHash !== undefined ? patch.characterHash : base?.characterHash,
    characterHashTail: patch.characterHashTail !== undefined ? patch.characterHashTail : base?.characterHashTail,
    targetProfileId: patch.targetProfileId !== undefined ? patch.targetProfileId : base?.targetProfileId,
    savedDraftIndexes: patch.savedDraftIndexes !== undefined ? patch.savedDraftIndexes : base?.savedDraftIndexes ?? [],
    savedDraftKeys: patch.savedDraftKeys !== undefined ? patch.savedDraftKeys : base?.savedDraftKeys ?? [],
    status: patch.status,
    progress: patch.progress !== undefined ? patch.progress : base?.progress ?? null,
    result: patch.result !== undefined ? patch.result : base?.result ?? null,
    selectedIndex: patch.selectedIndex !== undefined ? patch.selectedIndex : base?.selectedIndex ?? 0,
    error: patch.error !== undefined ? patch.error : base?.error ?? "",
    retryAfterMs: patch.retryAfterMs !== undefined ? patch.retryAfterMs : base?.retryAfterMs ?? null,
    estimatedMs: patch.estimatedMs !== undefined ? patch.estimatedMs : base?.estimatedMs ?? null,
    startedAt: patch.startedAt || base?.startedAt || now,
    updatedAt: now,
  };
}

export function getLiveImportErrorMessage(payload: unknown, fallback: string): string {
  const retryAfterMs = getRetryAfterMs(payload);
  const retryText = retryAfterMs ? formatWaitTime(retryAfterMs) : "";
  if (isRecord(payload) && isRecord(payload.error) && typeof payload.error.message === "string") {
    const message = payload.error.message.trim();
    return retryText && !message.toLowerCase().includes("try again")
      ? `${message} Try again in about ${retryText}.`
      : message;
  }
  return retryText ? `${fallback} Try again in about ${retryText}.` : fallback;
}
