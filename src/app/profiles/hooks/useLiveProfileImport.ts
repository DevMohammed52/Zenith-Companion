"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { CharacterProfile, ProfilesState } from "@/lib/profiles";
import { createDefaultProfile, isStarterProfile, MAX_PROFILES } from "@/lib/profiles";
import { buildKnownMuseumsPayload, hydrateCharactersWithKnownMuseums } from "@/lib/museum";
import { mergeImportedProfileDraft, type ImportedProfileDraft } from "@/lib/profile-import";
import {
  applyBulkProfileImportPlan,
  planBulkProfileImport,
  type RosterSyncPlan,
} from "@/lib/profile-roster-sync";
import {
  getCachedProfileImport,
  getRecentCachedProfileImports,
  saveCachedProfileImport,
  type CachedProfileImportEntry,
  IMPORT_CACHE_EVENT,
} from "@/lib/profile-import-cache";
import {
  CHARACTER_HASH_PATTERN, extractCharacterHashInput,
  LIVE_IMPORT_CHANNEL,
  LIVE_IMPORT_ERROR_ID,
  LIVE_IMPORT_HASH_HELP_ID,
  LIVE_IMPORT_LEASE_KEY,
  LIVE_IMPORT_LEASE_MS,
  LIVE_IMPORT_STATUS_ID,
  LIVE_IMPORT_STEPS,
  LIVE_IMPORT_STORAGE_KEY,
  PROFILE_IMPORT_API_URL,
  buildMergedLiveImportSnapshot,
  deriveSavedDraftIndexes,
  formatWaitTime,
  getImportedCharacterIdentityKey,
  getLiveImportErrorMessage,
  getPollAfterMs,
  getRetryAfterMs,
  isLiveImportTerminal,
  isRecord,
  normalizeCompletedImportResult,
  parseLiveImportLease,
  parseLiveImportSnapshot,
  profileDraftDisplayName,
  resolveLiveImportStep,
  sortImportedCharacters,
  type LiveProfileImportCharacter,
  type LiveProfileImportLease,
  type LiveProfileImportProgress,
  type LiveProfileImportResult,
  type LiveProfileImportSnapshot,
  type LiveProfileImportStatus,
  type LiveProfileImportStepConfig,
  type LiveProfileImportStepKey,
  type ProfileImportReview,
  type ResolvedLiveImportStep,
} from "@/lib/live-import-storage";
import {
  TURNSTILE_SCRIPT_ID,
  TURNSTILE_SCRIPT_SRC,
  TURNSTILE_SITE_KEY,
  useTurnstile,
  type TurnstileApi,
} from "@/lib/use-turnstile";

export {
  CHARACTER_HASH_PATTERN, extractCharacterHashInput, LIVE_IMPORT_CHANNEL, LIVE_IMPORT_ERROR_ID, LIVE_IMPORT_HASH_HELP_ID,
  LIVE_IMPORT_LEASE_KEY, LIVE_IMPORT_LEASE_MS, LIVE_IMPORT_STATUS_ID, LIVE_IMPORT_STEPS,
  LIVE_IMPORT_STORAGE_KEY, PROFILE_IMPORT_API_URL, TURNSTILE_SCRIPT_ID, TURNSTILE_SCRIPT_SRC,
  TURNSTILE_SITE_KEY, formatWaitTime, getLiveImportErrorMessage, getPollAfterMs, getRetryAfterMs,
  isLiveImportTerminal, isRecord, parseLiveImportLease, parseLiveImportSnapshot,
  profileDraftDisplayName, resolveLiveImportStep, sortImportedCharacters,
  type LiveProfileImportCharacter, type LiveProfileImportLease, type LiveProfileImportProgress,
  type LiveProfileImportResult, type LiveProfileImportSnapshot, type LiveProfileImportStatus,
  type LiveProfileImportStepConfig, type LiveProfileImportStepKey, type ProfileImportReview,
  type ResolvedLiveImportStep, type TurnstileApi,
};

export interface UseLiveProfileImportOptions {
  profile: CharacterProfile | null;
  activeProfileSection: string;
  profilesState: ProfilesState;
  updateProfile: (id: string, updates: Partial<CharacterProfile>, options?: { markFields?: boolean }) => void;
  replaceState: (state: ProfilesState) => void;
  setToast: (message: string) => void;
  setTransferText?: (text: string) => void;
}

export interface UseLiveProfileImportReturn {
  liveImportHash: string;
  setLiveImportHash: (value: string) => void;
  liveImportJobId: string;
  liveImportStatus: LiveProfileImportStatus;
  liveImportProgress: LiveProfileImportProgress | null;
  liveImportResult: LiveProfileImportResult | null;
  liveImportSelectedIndex: number;
  savedDraftIndexes: number[];
  liveImportError: string;
  setLiveImportError: (value: string) => void;
  liveImportRetryAfterMs: number | null;
  liveImportEstimatedMs: number | null;
  importReview: ProfileImportReview | null;
  cachedImportMatch: CachedProfileImportEntry | null;
  setCachedImportMatch: (entry: CachedProfileImportEntry | null) => void;
  recentCachedImports: CachedProfileImportEntry[];
  forceRefreshScrape: boolean;
  setForceRefreshScrape: (force: boolean) => void;
  turnstileToken: string;
  turnstileReady: boolean;
  turnstileError: string;
  turnstileContainerRef: React.RefObject<HTMLDivElement | null>;
  liveImportWaitText: string;
  liveImportRetryText: string;
  liveImportBusy: boolean;
  liveImportHasUnsavedResult: boolean;
  resolvedStep: ResolvedLiveImportStep;
  isTerminalError: boolean;
  isRateLimited: boolean;
  isActiveProgress: boolean;
  isComplete: boolean;
  targetProfileMismatch: boolean;
  rosterPlan: RosterSyncPlan;
  handleSwitchReviewTargetToActive: () => void;
  handleStartLiveProfileImport: () => Promise<void>;
  handleReviewLiveImportCharacter: (index: number) => void;
  handleRestoreCachedImport: (cached: CachedProfileImportEntry) => void;
  handleApplyProfileImport: () => void;
  handleApplyAllImportedProfiles: () => void;
  handleCreateProfileFromSelectedImport: () => void;
  pollLiveImportJob: (jobId: string) => Promise<void>;
  resetLiveImportState: (broadcast?: boolean) => void;
}

function buildReviewForTarget(
  target: CharacterProfile | null | undefined,
  importedDraft: ImportedProfileDraft,
  characterHash?: string,
): ProfileImportReview | null {
  if (!target) return null;
  const result = mergeImportedProfileDraft(target, importedDraft, new Date().toISOString(), {
    characterHash,
  });
  return {
    ...result,
    draftName: typeof importedDraft.name === "string" ? importedDraft.name : undefined,
    targetProfileId: target.id,
    targetProfileName: target.name || "Active profile",
    importedSections: importedDraft.importSource?.importedSections || [],
    missingOrPrivate: result.profile.importSource.missingOrPrivate || [],
  };
}

export function useLiveProfileImport({
  profile,
  activeProfileSection,
  profilesState,
  updateProfile,
  replaceState,
  setToast,
  setTransferText,
}: UseLiveProfileImportOptions): UseLiveProfileImportReturn {
  const [importReview, setImportReview] = useState<ProfileImportReview | null>(null);
  const [reviewTargetProfileId, setReviewTargetProfileId] = useState<string | null>(null);
  const [liveImportHash, setLiveImportHash] = useState("");
  const [liveImportJobId, setLiveImportJobId] = useState("");
  const [liveImportStatus, setLiveImportStatus] = useState<LiveProfileImportStatus>("idle");
  const [liveImportProgress, setLiveImportProgress] = useState<LiveProfileImportProgress | null>(null);
  const [liveImportResult, setLiveImportResult] = useState<LiveProfileImportResult | null>(null);
  const [liveImportSelectedIndex, setLiveImportSelectedIndex] = useState(0);
  const [liveImportError, setLiveImportError] = useState("");
  const [liveImportRetryAfterMs, setLiveImportRetryAfterMs] = useState<number | null>(null);
  const [liveImportEstimatedMs, setLiveImportEstimatedMs] = useState<number | null>(null);
  const [cachedImportMatch, setCachedImportMatch] = useState<CachedProfileImportEntry | null>(null);
  const [recentCachedImports, setRecentCachedImports] = useState<CachedProfileImportEntry[]>([]);
  const [forceRefreshScrape, setForceRefreshScrape] = useState(false);
  const [savedDraftKeys, setSavedDraftKeys] = useState<string[]>([]);
  const [savedDraftIndexes, setSavedDraftIndexes] = useState<number[]>([]);

  const {
    turnstileToken,
    turnstileReady,
    turnstileError,
    turnstileContainerRef,
    resetTurnstile,
  } = useTurnstile(activeProfileSection === "transfer");

  const liveImportPollRef = useRef<number | null>(null);
  const liveImportAbortRef = useRef<AbortController | null>(null);
  const pollAbortRef = useRef<AbortController | null>(null);
  const pollGenerationRef = useRef(0);
  const liveImportChannelRef = useRef<BroadcastChannel | null>(null);
  const liveImportTabIdRef = useRef(`profile-import-${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}`);
  const profilesStateRef = useRef(profilesState);
  profilesStateRef.current = profilesState;
  const activeProfileRef = useRef(profile);
  activeProfileRef.current = profile;
  const reviewTargetProfileIdRef = useRef<string | null>(reviewTargetProfileId);
  reviewTargetProfileIdRef.current = reviewTargetProfileId;
  const liveImportHashRef = useRef(liveImportHash);
  liveImportHashRef.current = liveImportHash;
  const liveImportJobIdRef = useRef(liveImportJobId);
  liveImportJobIdRef.current = liveImportJobId;
  const liveImportStatusRef = useRef(liveImportStatus);
  liveImportStatusRef.current = liveImportStatus;

  const resolveReviewTarget = useCallback((preferredId?: string | null): CharacterProfile | null => {
    const list = profilesStateRef.current.profiles;
    if (preferredId) {
      const match = list.find((p) => p.id === preferredId);
      if (match) return match;
    }
    return activeProfileRef.current || list[0] || null;
  }, []);

  const pickSmartTargetId = useCallback(
    (
      list: LiveProfileImportCharacter[],
      index: number,
      fallbackHash?: string,
      rootHashTail?: string,
      explicitPreferredId?: string | null,
    ): string | null => {
      const currentProfiles = profilesStateRef.current.profiles;
      if (explicitPreferredId && currentProfiles.some((p) => p.id === explicitPreferredId)) {
        return explicitPreferredId;
      }
      const plan = planBulkProfileImport(currentProfiles, list, { fallbackHash, rootHashTail });
      const item = plan.items.find((entry) => entry.index === index);
      return item?.targetProfileId || null;
    },
    [],
  );

  const prepareProfileImportReview = useCallback(
    (
      importedDraft: ImportedProfileDraft,
      source = "Imported character ready to save.",
      preferredTargetId?: string | null,
      characterHash?: string,
    ) => {
      const target = resolveReviewTarget(preferredTargetId ?? reviewTargetProfileIdRef.current);
      if (!target) return;
      const hashToSave = characterHash?.trim() || undefined;
      const nextReview = buildReviewForTarget(target, importedDraft, hashToSave);
      if (!nextReview) return;
      setReviewTargetProfileId(target.id);
      setImportReview(nextReview);
      if (source) setToast(source);
    },
    [resolveReviewTarget, setToast],
  );

  const clearLiveImportSnapshot = useCallback(() => {
    window.localStorage.removeItem(LIVE_IMPORT_STORAGE_KEY);
    const lease = parseLiveImportLease(window.localStorage.getItem(LIVE_IMPORT_LEASE_KEY));
    if (lease?.tabId === liveImportTabIdRef.current) {
      window.localStorage.removeItem(LIVE_IMPORT_LEASE_KEY);
    }
    liveImportChannelRef.current?.postMessage({ type: "clear" });
  }, []);

  const saveLiveImportSnapshot = useCallback(
    (patch: Partial<LiveProfileImportSnapshot> & { jobId: string; status: LiveProfileImportStatus }) => {
      const previous =
        typeof window !== "undefined"
          ? parseLiveImportSnapshot(window.localStorage.getItem(LIVE_IMPORT_STORAGE_KEY))
          : null;
      const snapshot = buildMergedLiveImportSnapshot(previous, patch);
      try {
        window.localStorage.setItem(LIVE_IMPORT_STORAGE_KEY, JSON.stringify(snapshot));
      } catch {}
      liveImportChannelRef.current?.postMessage({ type: "snapshot", snapshot });
      return snapshot;
    },
    [],
  );

  const acquireLiveImportPollingLease = useCallback(() => {
    const now = Date.now();
    const current = parseLiveImportLease(window.localStorage.getItem(LIVE_IMPORT_LEASE_KEY));
    if (current?.tabId && current.tabId !== liveImportTabIdRef.current && Number(current.until || 0) > now) {
      return false;
    }
    window.localStorage.setItem(
      LIVE_IMPORT_LEASE_KEY,
      JSON.stringify({ tabId: liveImportTabIdRef.current, until: now + LIVE_IMPORT_LEASE_MS }),
    );
    return true;
  }, []);

  const pollLiveImportJobRef = useRef<(jobId: string) => Promise<void>>(async () => {});

  const scheduleLiveImportPoll = useCallback((jobId: string, delayMs = 3500) => {
    if (liveImportPollRef.current !== null) {
      window.clearTimeout(liveImportPollRef.current);
    }
    const fallbackDelay = document.visibilityState === "hidden" ? 15000 : 3500;
    const parsedDelay = Number(delayMs) || fallbackDelay;
    const minDelay = document.visibilityState === "hidden" ? 15000 : 2000;
    liveImportPollRef.current = window.setTimeout(() => {
      void pollLiveImportJobRef.current(jobId);
    }, Math.max(minDelay, parsedDelay));
  }, []);

  const pollLiveImportJob = useCallback(
    async (jobId: string) => {
      const generation = pollGenerationRef.current;
      if (!acquireLiveImportPollingLease()) {
        scheduleLiveImportPoll(jobId, document.visibilityState === "hidden" ? 15000 : 5000);
        return;
      }
      pollAbortRef.current?.abort();
      const controller = new AbortController();
      pollAbortRef.current = controller;

      try {
        const response = await fetch(`${PROFILE_IMPORT_API_URL}/profile-import/status/${encodeURIComponent(jobId)}`, {
          signal: controller.signal,
        });
        const payload = await response.json().catch(() => ({}));
        if (generation !== pollGenerationRef.current || controller.signal.aborted) return;

        if (response.status === 429) {
          const retryAfterHeader = response.headers.get("retry-after");
          const headerSeconds = retryAfterHeader ? Number(retryAfterHeader) : null;
          const headerMs = headerSeconds && Number.isFinite(headerSeconds) && headerSeconds > 0 ? headerSeconds * 1000 : null;
          const cooldownMs = headerMs || getRetryAfterMs(payload) || 30000;
          setLiveImportStatus("waiting_for_budget");
          setLiveImportRetryAfterMs(cooldownMs);
          setLiveImportError("");
          saveLiveImportSnapshot({
            jobId,
            status: "waiting_for_budget",
            progress: isRecord(payload) && isRecord(payload.progress) ? payload.progress : null,
            error: "",
            retryAfterMs: cooldownMs,
          });
          scheduleLiveImportPoll(jobId, cooldownMs);
          return;
        }

        if (!response.ok && response.status !== 410) {
          throw new Error(getLiveImportErrorMessage(payload, "Could not read import status."));
        }

        const nextStatus = (isRecord(payload) && typeof payload.status === "string" ? payload.status : "error") as LiveProfileImportStatus;
        setLiveImportStatus(nextStatus);
        setLiveImportProgress(isRecord(payload) && isRecord(payload.progress) ? payload.progress : null);
        const retryAfterMs = getRetryAfterMs(payload);
        const pollAfterMs = getPollAfterMs(payload, 3500);
        setLiveImportRetryAfterMs(retryAfterMs);

        if (nextStatus === "done") {
          const parsedDone = normalizeCompletedImportResult(isRecord(payload) ? payload.result : null);
          const characters = hydrateCharactersWithKnownMuseums(parsedDone.characters, profilesStateRef.current.profiles);
          const nextResult = { ...parsedDone.nextResult, characters };
          const targetHash =
            liveImportHashRef.current.trim() ||
            (isRecord(payload) && typeof payload.targetHash === "string" ? payload.targetHash : "");

          setLiveImportResult(nextResult);
          setLiveImportSelectedIndex(0);
          setSavedDraftKeys([]);
          setSavedDraftIndexes([]);
          setLiveImportError(characters.length ? "" : "The import finished, but no visible character profile was returned.");
          const smartTargetId = pickSmartTargetId(characters, 0, targetHash, nextResult.rootHashTail);
          saveLiveImportSnapshot({
            jobId,
            characterHash: targetHash || undefined,
            targetProfileId: smartTargetId || undefined,
            status: nextStatus,
            progress: isRecord(payload) && isRecord(payload.progress) ? payload.progress : null,
            result: nextResult,
            selectedIndex: 0,
            savedDraftIndexes: [],
            savedDraftKeys: [],
            error: characters.length ? "" : "The import finished, but no visible character profile was returned.",
            retryAfterMs: null,
          });

          if (characters.length && targetHash) {
            saveCachedProfileImport(targetHash, nextResult);
          }

          if (characters[0]?.draft) {
            const draftHash = characters[0].role === "root" ? targetHash : undefined;
            prepareProfileImportReview(characters[0].draft, "Imported character ready to save.", smartTargetId, draftHash);
          }
          return;
        }

        if (nextStatus === "error" || nextStatus === "expired") {
          const errorMessage = `${getLiveImportErrorMessage(payload, "This import could not finish.")} Your local profile was not changed.`;
          setLiveImportError(errorMessage);
          saveLiveImportSnapshot({
            jobId,
            status: nextStatus,
            progress: isRecord(payload) && isRecord(payload.progress) ? payload.progress : null,
            error: errorMessage,
            retryAfterMs,
          });
          return;
        }

        saveLiveImportSnapshot({
          jobId,
          status: nextStatus,
          progress: isRecord(payload) && isRecord(payload.progress) ? payload.progress : null,
          error: "",
          retryAfterMs,
        });
        scheduleLiveImportPoll(jobId, nextStatus === "waiting_for_budget" && retryAfterMs ? retryAfterMs : pollAfterMs);
      } catch (error) {
        if (generation !== pollGenerationRef.current || controller.signal.aborted) return;
        const errorMessage = `${error instanceof Error ? error.message : "Could not read import status."} Your local profile was not changed.`;
        setLiveImportStatus("error");
        setLiveImportError(errorMessage);
        saveLiveImportSnapshot({ jobId, status: "error", error: errorMessage });
      }
    },
    [acquireLiveImportPollingLease, pickSmartTargetId, prepareProfileImportReview, saveLiveImportSnapshot, scheduleLiveImportPoll],
  );

  pollLiveImportJobRef.current = pollLiveImportJob;

  const applyLiveImportSnapshot = useCallback(
    (snapshot: LiveProfileImportSnapshot, source: "local" | "remote" = "remote") => {
      if (
        source === "remote" &&
        snapshot.status === "done" &&
        liveImportStatusRef.current === "done" &&
        liveImportJobIdRef.current &&
        liveImportJobIdRef.current !== snapshot.jobId
      ) {
        return;
      }
      const { nextResult, characters } = snapshot.result
        ? normalizeCompletedImportResult(snapshot.result)
        : { nextResult: null, characters: [] };
      const nextKeys = snapshot.savedDraftKeys?.length
        ? snapshot.savedDraftKeys
        : (snapshot.savedDraftIndexes || [])
            .filter((idx) => Boolean(characters[idx]))
            .map((idx) => getImportedCharacterIdentityKey(characters[idx], idx));
      const nextIndexes = deriveSavedDraftIndexes(characters, nextKeys, snapshot.savedDraftIndexes || []);

      setLiveImportJobId(snapshot.jobId);
      if (snapshot.characterHash) setLiveImportHash(snapshot.characterHash);
      setLiveImportStatus(snapshot.status);
      setLiveImportProgress(snapshot.progress || null);
      setLiveImportRetryAfterMs(snapshot.retryAfterMs ?? null);
      setLiveImportEstimatedMs(snapshot.estimatedMs ?? null);
      setLiveImportSelectedIndex(snapshot.selectedIndex || 0);
      setSavedDraftKeys(nextKeys);
      setSavedDraftIndexes(nextIndexes);
      setLiveImportError(snapshot.error || "");
      if (snapshot.targetProfileId) setReviewTargetProfileId(snapshot.targetProfileId);
      setLiveImportResult(nextResult);

      const safeIdx = Math.min(snapshot.selectedIndex || 0, Math.max(0, (characters.length || 1) - 1));
      const selectedEntry = characters[safeIdx];
      if (snapshot.status === "done" && selectedEntry?.draft) {
        const smartTargetId = pickSmartTargetId(
          characters,
          safeIdx,
          snapshot.characterHash,
          nextResult?.rootHashTail,
          snapshot.targetProfileId,
        );
        const draftHash = selectedEntry.role === "root" ? snapshot.characterHash : undefined;
        prepareProfileImportReview(
          selectedEntry.draft,
          source === "local" ? "" : "Imported character ready to save.",
          smartTargetId,
          draftHash,
        );
      } else if (snapshot.status !== "done") {
        setImportReview(null);
      }

      if (!isLiveImportTerminal(snapshot.status)) {
        scheduleLiveImportPoll(snapshot.jobId, document.visibilityState === "hidden" ? 15000 : 3500);
      }
    },
    [pickSmartTargetId, prepareProfileImportReview, scheduleLiveImportPoll],
  );

  const resetLiveImportState = useCallback(
    (broadcast = true) => {
      pollGenerationRef.current += 1;
      pollAbortRef.current?.abort();
      liveImportAbortRef.current?.abort();
      if (liveImportPollRef.current !== null) {
        window.clearTimeout(liveImportPollRef.current);
        liveImportPollRef.current = null;
      }
      setLiveImportJobId("");
      setLiveImportStatus("idle");
      setLiveImportProgress(null);
      setLiveImportResult(null);
      setLiveImportSelectedIndex(0);
      setSavedDraftKeys([]);
      setSavedDraftIndexes([]);
      setLiveImportError("");
      setLiveImportRetryAfterMs(null);
      setLiveImportEstimatedMs(null);
      setImportReview(null);
      setReviewTargetProfileId(null);
      if (broadcast) clearLiveImportSnapshot();
    },
    [clearLiveImportSnapshot],
  );

  useEffect(
    () => () => {
      pollGenerationRef.current += 1;
      if (liveImportPollRef.current !== null) {
        window.clearTimeout(liveImportPollRef.current);
      }
      liveImportAbortRef.current?.abort();
      pollAbortRef.current?.abort();
      try {
        const lease = parseLiveImportLease(window.localStorage.getItem(LIVE_IMPORT_LEASE_KEY));
        if (lease?.tabId === liveImportTabIdRef.current) {
          window.localStorage.removeItem(LIVE_IMPORT_LEASE_KEY);
        }
      } catch {}
    },
    [],
  );

  const handleStartLiveProfileImport = async () => {
    if (!profile) return;
    const parsed = extractCharacterHashInput(liveImportHash); if (!parsed.ok) { setLiveImportError(parsed.error); return; }
    const characterHash = parsed.hash; if (parsed.extractedFromUrl) setLiveImportHash(characterHash);
    if (TURNSTILE_SITE_KEY && !turnstileToken) {
      setLiveImportError("Complete the quick check before starting the import.");
      return;
    }

    pollGenerationRef.current += 1;
    pollAbortRef.current?.abort();
    if (liveImportPollRef.current !== null) window.clearTimeout(liveImportPollRef.current);
    liveImportAbortRef.current?.abort();
    const controller = new AbortController();
    liveImportAbortRef.current = controller;

    setLiveImportError("");
    setLiveImportResult(null);
    setLiveImportProgress(null);
    setLiveImportRetryAfterMs(null);
    setLiveImportEstimatedMs(null);
    setSavedDraftKeys([]);
    setSavedDraftIndexes([]);
    setImportReview(null);
    setReviewTargetProfileId(profile.id);
    setLiveImportStatus("queued");

    try {
      const response = await fetch(`${PROFILE_IMPORT_API_URL}/profile-import/start`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          characterHash,
          includeVisibleAlts: true,
          includeMuseum: true,
          knownMuseums: (() => { const m = buildKnownMuseumsPayload(profilesStateRef.current.profiles); return Object.keys(m).length ? m : undefined; })(),
          forceRefresh: forceRefreshScrape ? true : undefined,
          turnstileToken: TURNSTILE_SITE_KEY ? turnstileToken : undefined,
        }),
        signal: controller.signal,
      });
      const payload = await response.json().catch(() => ({}));
      if (!response.ok) {
        setLiveImportRetryAfterMs(getRetryAfterMs(payload));
        throw new Error(getLiveImportErrorMessage(payload, "Could not start the import."));
      }
      const jobId = isRecord(payload) && typeof payload.jobId === "string" ? payload.jobId : "";
      if (!jobId) throw new Error("Import started without a job reference. Try again.");

      if (isRecord(payload) && payload.status === "done") {
        const parsedDone = normalizeCompletedImportResult(payload.result);
        const characters = hydrateCharactersWithKnownMuseums(parsedDone.characters, profilesStateRef.current.profiles);
        const nextResult = { ...parsedDone.nextResult, characters };
        const smartTargetId = pickSmartTargetId(characters, 0, characterHash, nextResult.rootHashTail);
        setLiveImportJobId(jobId);
        setLiveImportStatus("done");
        setLiveImportProgress(null);
        setLiveImportResult(nextResult);
        setLiveImportSelectedIndex(0);
        setSavedDraftKeys([]);
        setSavedDraftIndexes([]);
        setLiveImportError(characters.length ? "" : "The import finished, but no visible character profile was returned.");
        saveLiveImportSnapshot({
          jobId,
          characterHash,
          characterHashTail: characterHash.slice(-12),
          targetProfileId: smartTargetId || profile.id,
          savedDraftIndexes: [],
          savedDraftKeys: [],
          status: "done",
          progress: null,
          result: nextResult,
          selectedIndex: 0,
          error: characters.length ? "" : "The import finished, but no visible character profile was returned.",
          retryAfterMs: null,
          estimatedMs: 0,
          startedAt: Date.now(),
        });
        if (characters.length) saveCachedProfileImport(characterHash, nextResult);
        if (characters[0]?.draft) {
          const cacheAgeMsg = typeof payload.cacheAgeSeconds === "number"
            ? `${Math.max(1, Math.round(payload.cacheAgeSeconds / 60))}m ago`
            : "fresh cache";
          const draftHash = characters[0].role === "root" ? characterHash : undefined;
          prepareProfileImportReview(characters[0].draft, `Loaded from cache (${cacheAgeMsg}).`, smartTargetId, draftHash);
        }
        return;
      }

      const estimatedMs = isRecord(payload) && typeof payload.estimatedDurationMs === "number" ? payload.estimatedDurationMs : null;
      setLiveImportJobId(jobId);
      setLiveImportEstimatedMs(estimatedMs);
      setLiveImportStatus("queued");
      saveLiveImportSnapshot({
        jobId,
        characterHash,
        characterHashTail: characterHash.slice(-12),
        targetProfileId: profile.id,
        savedDraftIndexes: [],
        savedDraftKeys: [],
        status: "queued",
        progress: null,
        result: null,
        selectedIndex: 0,
        error: "",
        retryAfterMs: null,
        estimatedMs,
        startedAt: Date.now(),
      });
      scheduleLiveImportPoll(jobId, getPollAfterMs(payload, 3000));
      setToast("Import started. You can switch pages while Zenith fetches your character.");
    } catch (error) {
      if (controller.signal.aborted) return;
      setLiveImportStatus("error");
      setLiveImportJobId("");
      setLiveImportError(`${error instanceof Error ? error.message : "Could not start the import."} Your local profile was not changed.`);
    } finally {
      resetTurnstile();
    }
  };

  const handleReviewLiveImportCharacter = (index: number) => {
    const characters = liveImportResult?.characters || [];
    const character = characters[index];
    if (!character?.draft) return;
    setLiveImportSelectedIndex(index);
    const hashForDraft = character.role === "root" ? liveImportHash.trim() || undefined : undefined;
    const matchedTargetId = pickSmartTargetId(
      characters,
      index,
      liveImportHash.trim() || undefined,
      liveImportResult?.rootHashTail,
    );
    prepareProfileImportReview(character.draft, "Selected character ready to save.", matchedTargetId, hashForDraft);
    if (liveImportJobId) {
      saveLiveImportSnapshot({
        jobId: liveImportJobId,
        status: liveImportStatus,
        selectedIndex: index,
        targetProfileId: matchedTargetId || undefined,
      });
    }
  };

  const handleSwitchReviewTargetToActive = () => {
    if (!profile) return;
    const selectedEntry = liveImportResult?.characters?.[liveImportSelectedIndex];
    if (!selectedEntry?.draft) return;
    const hashForDraft = selectedEntry.role === "root" ? liveImportHash.trim() || undefined : undefined;
    prepareProfileImportReview(
      selectedEntry.draft,
      `Preview switched to ${profile.name || "active profile"}.`,
      profile.id,
      hashForDraft,
    );
    if (liveImportJobId) {
      saveLiveImportSnapshot({ jobId: liveImportJobId, status: liveImportStatus, targetProfileId: profile.id });
    }
  };

  const handleRestoreCachedImport = (cached: CachedProfileImportEntry) => {
    const { nextResult: sortedResult, characters } = normalizeCompletedImportResult(cached.result);
    if (!characters.length) return;
    pollGenerationRef.current += 1;
    pollAbortRef.current?.abort();
    if (liveImportPollRef.current !== null) {
      window.clearTimeout(liveImportPollRef.current);
      liveImportPollRef.current = null;
    }
    liveImportAbortRef.current?.abort();

    const smartTargetId = pickSmartTargetId(characters, 0, cached.characterHash, sortedResult.rootHashTail);
    const fakeJobId = `cached-${cached.timestamp}`;
    setLiveImportJobId(fakeJobId);
    setLiveImportHash(cached.characterHash);
    setLiveImportStatus("done");
    setLiveImportProgress(null);
    setLiveImportResult(sortedResult);
    setLiveImportSelectedIndex(0);
    setSavedDraftKeys([]);
    setSavedDraftIndexes([]);
    setLiveImportError("");
    setLiveImportRetryAfterMs(null);
    setLiveImportEstimatedMs(null);
    setReviewTargetProfileId(smartTargetId);

    saveLiveImportSnapshot({
      jobId: fakeJobId,
      characterHash: cached.characterHash,
      characterHashTail: cached.characterHashTail,
      targetProfileId: smartTargetId || undefined,
      savedDraftIndexes: [],
      savedDraftKeys: [],
      status: "done",
      progress: null,
      result: sortedResult,
      selectedIndex: 0,
      error: "",
      retryAfterMs: null,
    });
    if (characters[0]?.draft) {
      const draftHash = characters[0].role === "root" ? cached.characterHash : undefined;
      prepareProfileImportReview(characters[0].draft, `Loaded ${cached.mainName} from recent cache.`, smartTargetId, draftHash);
    }
  };

  useEffect(() => {
    const updateCacheMatch = () => {
      const hash = liveImportHash.trim();
      setCachedImportMatch(hash ? getCachedProfileImport(hash) : null);
      setRecentCachedImports(getRecentCachedProfileImports());
    };
    updateCacheMatch();
    window.addEventListener(IMPORT_CACHE_EVENT, updateCacheMatch);
    return () => window.removeEventListener(IMPORT_CACHE_EVENT, updateCacheMatch);
  }, [liveImportHash]);

  useEffect(() => {
    const saved = parseLiveImportSnapshot(window.localStorage.getItem(LIVE_IMPORT_STORAGE_KEY));
    if (saved) applyLiveImportSnapshot(saved, "local");

    const handleStorage = (event: StorageEvent) => {
      if (event.key !== LIVE_IMPORT_STORAGE_KEY) return;
      if (!event.newValue) {
        resetLiveImportState(false);
        return;
      }
      const snapshot = parseLiveImportSnapshot(event.newValue);
      if (snapshot) applyLiveImportSnapshot(snapshot, "remote");
    };

    const channel = typeof BroadcastChannel !== "undefined" ? new BroadcastChannel(LIVE_IMPORT_CHANNEL) : null;
    liveImportChannelRef.current = channel;
    if (channel) {
      channel.onmessage = (event: MessageEvent) => {
        const message = event.data;
        if (!isRecord(message)) return;
        if (message.type === "clear") {
          resetLiveImportState(false);
          return;
        }
        if (message.type === "snapshot") {
          const snapshot = parseLiveImportSnapshot(JSON.stringify(message.snapshot));
          if (snapshot) applyLiveImportSnapshot(snapshot, "remote");
        }
      };
    }

    window.addEventListener("storage", handleStorage);
    return () => {
      window.removeEventListener("storage", handleStorage);
      if (channel) {
        channel.close();
        if (liveImportChannelRef.current === channel) liveImportChannelRef.current = null;
      }
    };
  }, [applyLiveImportSnapshot, resetLiveImportState]);

  useEffect(() => {
    const handleVisibilityChange = () => {
      const snapshot = parseLiveImportSnapshot(window.localStorage.getItem(LIVE_IMPORT_STORAGE_KEY));
      if (!snapshot || isLiveImportTerminal(snapshot.status)) return;
      scheduleLiveImportPoll(snapshot.jobId, document.visibilityState === "hidden" ? 15000 : 1500);
    };
    document.addEventListener("visibilitychange", handleVisibilityChange);
    return () => document.removeEventListener("visibilitychange", handleVisibilityChange);
  }, [scheduleLiveImportPoll]);

  const markIndexesSaved = (indexesToAdd: number[]) => {
    const characters = liveImportResult?.characters || [];
    const addedKeys = indexesToAdd
      .filter((idx) => Boolean(characters[idx]))
      .map((idx) => getImportedCharacterIdentityKey(characters[idx], idx));
    const nextKeys = Array.from(new Set([...savedDraftKeys, ...addedKeys]));
    const nextSaved = deriveSavedDraftIndexes(characters, nextKeys, Array.from(new Set([...savedDraftIndexes, ...indexesToAdd])));
    setSavedDraftKeys(nextKeys);
    setSavedDraftIndexes(nextSaved);
    if (liveImportJobId) {
      saveLiveImportSnapshot({
        jobId: liveImportJobId,
        status: liveImportStatus,
        savedDraftIndexes: nextSaved,
        savedDraftKeys: nextKeys,
      });
    }
    return nextSaved;
  };

  const handleApplyProfileImport = () => {
    if (!importReview) return;
    const target = resolveReviewTarget(importReview.targetProfileId ?? reviewTargetProfileId);
    if (!target) return;
    // Never overwrite the slot's main/alt role when saving into an existing profile.
    const { kind: _ignoredKind, id: _ignoredId, ...patchWithoutRole } = importReview.profile;
    void _ignoredKind;
    void _ignoredId;
    updateProfile(target.id, patchWithoutRole, { markFields: false });
    if (setTransferText) setTransferText("");

    const nextSaved = markIndexesSaved([liveImportSelectedIndex]);
    const remaining = (liveImportResult?.characters?.length || 0) - nextSaved.length;
    setToast(
      remaining > 0
        ? `Saved ${importReview.draftName || "imported details"} to ${target.name || "profile"}. ${remaining} character${remaining === 1 ? "" : "s"} left below.`
        : `Saved ${importReview.draftName || "imported details"} to ${target.name || "profile"}.`,
    );
  };

  const handleCreateProfileFromSelectedImport = () => {
    const selected = liveImportResult?.characters?.[liveImportSelectedIndex];
    const importedDraft = selected?.draft;
    if (!importedDraft) return;
    const currentState = profilesStateRef.current;
    const onlyStarterExists =
      currentState.profiles.length === 1 && isStarterProfile(currentState.profiles[0]);
    if (!onlyStarterExists && currentState.profiles.length >= MAX_PROFILES) {
      setToast("Profile limit reached.");
      return;
    }

    const hashForDraft = selected?.role === "root" ? liveImportHash.trim() || undefined : undefined;
    const hasMain = !onlyStarterExists && currentState.profiles.some((p) => p.kind === "main");
    const assignedKind: "main" | "alt" =
      onlyStarterExists ? (selected?.role === "visible_alt" ? "alt" : "main") : hasMain ? "alt" : "main";

    const baseProfile = onlyStarterExists
      ? { ...currentState.profiles[0]!, kind: assignedKind }
      : { ...createDefaultProfile(""), kind: assignedKind };
    const created: CharacterProfile = {
      ...mergeImportedProfileDraft(baseProfile, importedDraft, new Date().toISOString(), {
        characterHash: hashForDraft,
      }).profile,
      id: baseProfile.id,
      kind: assignedKind,
    };

    const nextProfiles = onlyStarterExists ? [created] : [...currentState.profiles, created];
    const nextState: ProfilesState = {
      ...currentState,
      activeProfileId: created.id,
      profiles: nextProfiles,
    };
    profilesStateRef.current = nextState;
    replaceState(nextState);

    const nextSaved = markIndexesSaved([liveImportSelectedIndex]);
    const remaining = (liveImportResult?.characters?.length || 0) - nextSaved.length;
    setToast(
      remaining > 0
        ? `${onlyStarterExists ? "Replaced starter with" : "Created"} ${created.name || "new profile"}. ${remaining} character${remaining === 1 ? "" : "s"} left below.`
        : `${onlyStarterExists ? "Replaced starter with" : "Created"} ${created.name || "new profile"} from the import.`,
    );
  };

  const rosterPlan = planBulkProfileImport(
    profilesState.profiles,
    liveImportResult?.characters || [],
    {
      fallbackHash: liveImportHash.trim() || undefined,
      rootHashTail: liveImportResult?.rootHashTail,
      savedDraftIndexes,
    },
  );

  const handleApplyAllImportedProfiles = () => {
    const characters = liveImportResult?.characters || [];
    if (!characters.length) return;
    const currentState = profilesStateRef.current;
    const freshPlan = planBulkProfileImport(currentState.profiles, characters, {
      fallbackHash: liveImportHash.trim() || undefined,
      rootHashTail: liveImportResult?.rootHashTail,
      savedDraftIndexes,
    });
    if (freshPlan.actionableCount === 0) {
      setToast("Nothing left to create or update automatically.");
      return;
    }
    const result = applyBulkProfileImportPlan(currentState, freshPlan, {
      fallbackHash: liveImportHash.trim() || undefined,
      rootHashTail: liveImportResult?.rootHashTail,
      savedDraftIndexes,
    });
    profilesStateRef.current = result.nextState;
    replaceState(result.nextState);
    if (setTransferText) setTransferText("");
    markIndexesSaved(result.appliedIndexes);
    const parts = [
      result.replacedStarterCount > 0 ? `replaced starter with ${result.replacedStarterCount}` : "",
      result.updatedCount > 0 ? `updated ${result.updatedCount}` : "",
      result.createdCount > 0 ? `created ${result.createdCount}` : "",
      result.skippedCount > 0 ? `skipped ${result.skippedCount}` : "",
    ].filter(Boolean);
    const manualNote = result.manualKeptCount > 0 ? ` (${result.manualKeptCount} manual edits kept)` : "";
    setToast(`Roster synced: ${parts.join(", ")}${manualNote}.`);
  };

  const liveImportWaitText = formatWaitTime(liveImportProgress?.estimatedRemainingMs || liveImportEstimatedMs || undefined);
  const liveImportRetryText = formatWaitTime(liveImportRetryAfterMs || undefined);
  const liveImportBusy =
    liveImportStatus === "queued" || liveImportStatus === "running" || liveImportStatus === "waiting_for_budget";
  const liveImportHasUnsavedResult = Boolean(
    liveImportResult?.characters?.length && importReview && !savedDraftIndexes.includes(liveImportSelectedIndex),
  );
  const targetProfileMismatch = Boolean(
    importReview &&
    profile &&
    reviewTargetProfileId &&
    reviewTargetProfileId !== profile.id,
  );

  const resolvedStep = resolveLiveImportStep(liveImportProgress, liveImportStatus);
  const isTerminalError = liveImportStatus === "error" || liveImportStatus === "expired";
  const isRateLimited =
    !isTerminalError &&
    (liveImportStatus === "waiting_for_budget" || Boolean(liveImportRetryAfterMs && liveImportRetryAfterMs > 0));
  const isActiveProgress =
    !isTerminalError &&
    !isRateLimited &&
    (liveImportStatus === "running" || liveImportStatus === "queued" || (Boolean(liveImportJobId) && !isLiveImportTerminal(liveImportStatus)));
  const isComplete = !isTerminalError && liveImportStatus === "done";

  return {
    liveImportHash,
    setLiveImportHash,
    liveImportJobId,
    liveImportStatus,
    liveImportProgress,
    liveImportResult,
    liveImportSelectedIndex,
    savedDraftIndexes,
    liveImportError,
    setLiveImportError,
    liveImportRetryAfterMs,
    liveImportEstimatedMs,
    importReview,
    cachedImportMatch,
    setCachedImportMatch,
    recentCachedImports,
    forceRefreshScrape,
    setForceRefreshScrape,
    turnstileToken,
    turnstileReady,
    turnstileError,
    turnstileContainerRef,
    liveImportWaitText,
    liveImportRetryText,
    liveImportBusy,
    liveImportHasUnsavedResult,
    resolvedStep,
    isTerminalError,
    isRateLimited,
    isActiveProgress,
    isComplete,
    targetProfileMismatch,
    rosterPlan,
    handleSwitchReviewTargetToActive,
    handleStartLiveProfileImport,
    handleReviewLiveImportCharacter,
    handleRestoreCachedImport,
    handleApplyProfileImport,
    handleApplyAllImportedProfiles,
    handleCreateProfileFromSelectedImport,
    pollLiveImportJob,
    resetLiveImportState,
  };
}
