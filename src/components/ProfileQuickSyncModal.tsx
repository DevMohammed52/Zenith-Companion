"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { Badge, Button, Icon, ModalSheet, ProgressBar } from "@/components/ui";
import {
  PROFILE_IMPORT_API_URL,
  formatWaitTime,
  getLiveImportErrorMessage,
  getPollAfterMs,
  getRetryAfterMs,
  isRecord,
  resolveLiveImportStep,
  type LiveProfileImportResult,
  type LiveProfileImportStatus,
} from "@/lib/live-import-storage";
import {
  buildKnownMuseumsPayload,
  hydrateCharactersWithKnownMuseums,
} from "@/lib/museum";
import { mergeImportedProfileDraft } from "@/lib/profile-import";
import { saveCachedProfileImport } from "@/lib/profile-import-cache";
import {
  SYNC_HASH_COOLDOWN_MS,
  formatProfileSyncAge,
  getSyncCooldownRemainingMs,
} from "@/lib/profile-sync-model";
import { useProfiles, type CharacterProfile } from "@/lib/profiles";
import { TURNSTILE_SITE_KEY, useTurnstile } from "@/lib/use-turnstile";
import styles from "./ProfileQuickSyncModal.module.css";

type ProfileQuickSyncModalProps = {
  isOpen: boolean;
  onClose: () => void;
  profile: CharacterProfile;
};

type SyncOutcome = {
  appliedCount: number;
  keptManualCount: number;
  cached?: boolean;
  cacheAgeSeconds?: number;
};

export default function ProfileQuickSyncModal({
  isOpen,
  onClose,
  profile,
}: ProfileQuickSyncModalProps) {
  const { updateProfile } = useProfiles();
  const [status, setStatus] = useState<LiveProfileImportStatus>("idle");
  const [jobId, setJobId] = useState("");
  const [progress, setProgress] = useState<Record<string, unknown> | null>(null);
  const [error, setError] = useState("");
  const [retryAfterMs, setRetryAfterMs] = useState<number | null>(null);
  const [outcome, setOutcome] = useState<SyncOutcome | null>(null);
  const [preferForceRefresh, setPreferForceRefresh] = useState(false);
  const [nowMs, setNowMs] = useState(() => Date.now());

  const pollTimerRef = useRef<number | null>(null);
  const abortRef = useRef<AbortController | null>(null);
  const runIdRef = useRef(0);
  const isOpenRef = useRef(isOpen);
  isOpenRef.current = isOpen;
  const activeRunTargetRef = useRef<{
    id: string;
    tail?: string;
    digest?: string;
    characterId?: number;
  } | null>(null);

  const savedHash = profile.importSource?.characterHash || profile.synced?.characterHash || "";
  const lastSyncTs = profile.synced?.syncedAt || profile.importSource?.refreshedAt || profile.importSource?.importedAt;
  const cooldownMs = getSyncCooldownRemainingMs(profile, nowMs, SYNC_HASH_COOLDOWN_MS);
  const isBusy = status === "queued" || status === "running" || status === "waiting_for_budget";

  const {
    turnstileToken,
    turnstileReady,
    turnstileError,
    turnstileContainerRef,
    resetTurnstile,
  } = useTurnstile(isOpen && Boolean(savedHash) && status === "idle" && cooldownMs === 0);

  const stopPolling = useCallback(() => {
    runIdRef.current += 1;
    if (pollTimerRef.current !== null) {
      window.clearTimeout(pollTimerRef.current);
      pollTimerRef.current = null;
    }
    abortRef.current?.abort();
    abortRef.current = null;
  }, []);

  useEffect(() => {
    if (!isOpen) {
      stopPolling();
      setStatus("idle");
      setJobId("");
      setProgress(null);
      setError("");
      setRetryAfterMs(null);
      setOutcome(null);
      setPreferForceRefresh(false);
      return;
    }
    setNowMs(Date.now());
    const tick = window.setInterval(() => setNowMs(Date.now()), 15_000);
    return () => {
      window.clearInterval(tick);
      stopPolling();
    };
  }, [isOpen, stopPolling]);

  const { state: profilesState } = useProfiles();
  const profilesListRef = useRef(profilesState.profiles);
  profilesListRef.current = profilesState.profiles;

  const applyResultToProfile = useCallback(
    (
      result: LiveProfileImportResult,
      usedHash: string,
      cached = false,
      runId?: number,
      cacheAgeSeconds?: number,
    ) => {
      if (runId !== undefined && runId !== runIdRef.current) return;
      const rawCharacters = Array.isArray(result.characters)
        ? result.characters.filter((entry) => isRecord(entry?.draft))
        : [];
      const characters = hydrateCharactersWithKnownMuseums(rawCharacters, profilesListRef.current);
      if (!characters.length) {
        setStatus("error");
        setError("Sync finished, but IdleMMO returned no visible profile data.");
        return;
      }

      const runTarget = activeRunTargetRef.current;
      const target = runTarget
        ? profilesListRef.current.find((p) => p.id === runTarget.id)
        : undefined;
      if (!target) {
        setStatus("error");
        setError("The character you started syncing is no longer in your roster.");
        return;
      }

      const targetTail = (runTarget?.tail || target.importSource?.characterHashTail || "").toLowerCase();
      const targetDigest = (runTarget?.digest || target.importSource?.characterHashDigest || "").toLowerCase();
      const targetCharId = runTarget?.characterId || target.importSource?.characterId;

      const matched =
        (targetDigest
          ? characters.find((c) => c.draft?.importSource?.characterHashDigest?.toLowerCase() === targetDigest)
          : undefined) ||
        (targetCharId
          ? characters.find((c) => c.draft?.importSource?.characterId === targetCharId)
          : undefined) ||
        (targetTail
          ? characters.find((c) => c.draft?.importSource?.characterHashTail?.toLowerCase() === targetTail)
          : undefined) ||
        (characters.length === 1 && !targetTail && !targetDigest && !targetCharId ? characters[0] : undefined);

      if (!matched?.draft) {
        setStatus("error");
        setError("The returned IdleMMO character did not match this profile. Nothing was overwritten.");
        return;
      }

      // Never overwrite a multi-character local cache entry with a single-character Quick Sync payload.
      if (characters.length > 1) {
        saveCachedProfileImport(usedHash, { ...result, characters });
      }
      const merged = mergeImportedProfileDraft(target, matched.draft, new Date().toISOString(), {
        characterHash: usedHash,
      });
      const { kind: _ignoredKind, id: _ignoredId, ...patchWithoutRole } = merged.profile;
      void _ignoredKind;
      void _ignoredId;
      updateProfile(target.id, patchWithoutRole, { markFields: false });
      setOutcome({
        appliedCount: merged.appliedPaths.length,
        keptManualCount: merged.skippedManualPaths.length,
        cached,
        cacheAgeSeconds,
      });
      setPreferForceRefresh(false);
      setStatus("done");
      setNowMs(Date.now());
    },
    [updateProfile],
  );

  const pollJob = useCallback(
    async (activeJobId: string, usedHash: string, runId: number) => {
      if (runId !== runIdRef.current || !isOpenRef.current) return;
      const controller = new AbortController();
      abortRef.current = controller;
      try {
        const res = await fetch(
          `${PROFILE_IMPORT_API_URL}/profile-import/status/${encodeURIComponent(activeJobId)}`,
          { signal: controller.signal },
        );
        const payload = await res.json().catch(() => ({}));
        if (runId !== runIdRef.current || !isOpenRef.current) return;

        if (res.status === 429) {
          const retryMs = getRetryAfterMs(payload) || 30_000;
          setStatus("waiting_for_budget");
          setRetryAfterMs(retryMs);
          pollTimerRef.current = window.setTimeout(() => void pollJob(activeJobId, usedHash, runId), retryMs);
          return;
        }
        if (!res.ok && res.status !== 410) {
          throw new Error(getLiveImportErrorMessage(payload, "Could not check sync status."));
        }

        const nextStatus = (isRecord(payload) && typeof payload.status === "string"
          ? payload.status
          : "error") as LiveProfileImportStatus;
        setProgress(isRecord(payload) && isRecord(payload.progress) ? payload.progress : null);
        const nextRetry = getRetryAfterMs(payload);
        setRetryAfterMs(nextRetry);

        if (nextStatus === "done") {
          const result = isRecord(payload) && isRecord(payload.result)
            ? (payload.result as LiveProfileImportResult)
            : { characters: [] };
          applyResultToProfile(result, usedHash, false, runId);
          return;
        }
        if (nextStatus === "error" || nextStatus === "expired") {
          setStatus(nextStatus);
          setError(`${getLiveImportErrorMessage(payload, "Sync failed.")} Your saved stats did not change.`);
          return;
        }

        setStatus(nextStatus);
        const delay = Math.max(2000, (nextStatus === "waiting_for_budget" && nextRetry) ? nextRetry : getPollAfterMs(payload, 3000));
        pollTimerRef.current = window.setTimeout(() => void pollJob(activeJobId, usedHash, runId), delay);
      } catch (err) {
        if (controller.signal.aborted || runId !== runIdRef.current || !isOpenRef.current) return;
        setStatus("error");
        setError(`${err instanceof Error ? err.message : "Could not check sync status."} Your saved stats did not change.`);
      }
    },
    [applyResultToProfile],
  );

  const handleStartSync = async (forceRefresh = false) => {
    if (!savedHash || (forceRefresh && cooldownMs > 0)) return;
    if (TURNSTILE_SITE_KEY && !turnstileToken) {
      setError("Complete the quick check first.");
      return;
    }

    stopPolling();
    const runId = runIdRef.current;
    activeRunTargetRef.current = {
      id: profile.id,
      tail: profile.importSource?.characterHashTail,
      digest: profile.importSource?.characterHashDigest,
      characterId: profile.importSource?.characterId,
    };
    const knownMuseums = buildKnownMuseumsPayload([profile]);
    const controller = new AbortController();
    abortRef.current = controller;
    setError("");
    setOutcome(null);
    setProgress(null);
    setRetryAfterMs(null);
    setStatus("queued");

    try {
      const res = await fetch(`${PROFILE_IMPORT_API_URL}/profile-import/start`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          characterHash: savedHash,
          includeVisibleAlts: false,
          includeMuseum: true,
          forceRefresh: forceRefresh ? true : undefined,
          knownMuseums: Object.keys(knownMuseums).length ? knownMuseums : undefined,
          turnstileToken: TURNSTILE_SITE_KEY ? turnstileToken : undefined,
        }),
        signal: controller.signal,
      });
      const payload = await res.json().catch(() => ({}));
      if (runId !== runIdRef.current || !isOpenRef.current) return;
      if (!res.ok) {
        setRetryAfterMs(getRetryAfterMs(payload));
        throw new Error(getLiveImportErrorMessage(payload, "Could not start sync."));
      }

      const nextJobId = isRecord(payload) && typeof payload.jobId === "string" ? payload.jobId : "";
      if (!nextJobId) throw new Error("Sync started without a job ID.");
      setJobId(nextJobId);

      if (isRecord(payload) && payload.status === "done" && isRecord(payload.result)) {
        const ageSec = typeof payload.cacheAgeSeconds === "number" ? payload.cacheAgeSeconds : undefined;
        applyResultToProfile(payload.result as LiveProfileImportResult, savedHash, Boolean(payload.cached), runId, ageSec);
        return;
      }

      const delay = Math.max(2000, getPollAfterMs(payload, 3000));
      pollTimerRef.current = window.setTimeout(() => void pollJob(nextJobId, savedHash, runId), delay);
    } catch (err) {
      if (controller.signal.aborted || runId !== runIdRef.current || !isOpenRef.current) return;
      setStatus("error");
      setError(`${err instanceof Error ? err.message : "Could not start sync."} Your saved stats did not change.`);
    } finally {
      resetTurnstile();
    }
  };

  const resolvedStep = resolveLiveImportStep(progress, status);
  const cooldownLabel = formatWaitTime(cooldownMs);

  return (
    <ModalSheet
      isOpen={isOpen}
      onClose={onClose}
      title={`Sync ${profile.name || "Character"}`}
      description="Pull fresh stats, skills, metrics, and pets from IdleMMO while keeping your manual edits."
      maxWidth="sm"
      footer={
        <div className={styles.footerRow}>
          <Button variant="ghost" size="md" onClick={onClose}>
            {status === "done" ? "Done" : isBusy ? "Close" : "Cancel"}
          </Button>
          {!savedHash ? (
            <Link href="/profiles#profile-transfer" className={styles.linkButton} onClick={onClose}>
              Go to IdleMMO sync
            </Link>
          ) : status === "done" && outcome?.cached && cooldownMs === 0 ? (
            <Button
              variant="secondary"
              size="md"
              icon={<Icon name="refresh" size="sm" aria-hidden="true" />}
              onClick={() => {
                setPreferForceRefresh(true);
                setStatus("idle");
                setOutcome(null);
              }}
            >
              Fetch live now
            </Button>
          ) : status === "idle" && cooldownMs === 0 ? (
            <Button
              variant="primary"
              size="md"
              icon={<Icon name="refresh" size="sm" aria-hidden="true" />}
              onClick={() => void handleStartSync(preferForceRefresh)}
              disabled={Boolean(TURNSTILE_SITE_KEY) && (!turnstileReady || !turnstileToken)}
            >
              {preferForceRefresh ? "Fetch live now" : "Sync now"}
            </Button>
          ) : status === "error" || status === "expired" ? (
            <Button
              variant="secondary"
              size="md"
              icon={<Icon name="refresh" size="sm" aria-hidden="true" />}
              onClick={() => {
                setStatus("idle");
                setError("");
              }}
            >
              Try again
            </Button>
          ) : null}
        </div>
      }
    >
      <div className={styles.body}>
        <div className={styles.summaryRow}>
          <div className={styles.summaryCopy}>
            <strong>Last synced: {formatProfileSyncAge(lastSyncTs, nowMs)}</strong>
            <span>
              {!savedHash
                ? "Import this character once on Profiles so Zenith can save its public ID for one-click sync."
                : `Public ID ending in ${profile.importSource?.characterHashTail || savedHash.slice(-12)}`}
            </span>
          </div>
          {savedHash && cooldownMs > 0 && (
            <Badge variant="neutral" size="sm">
              Next in {cooldownLabel}
            </Badge>
          )}
        </div>

        {savedHash && status === "idle" && cooldownMs === 0 && TURNSTILE_SITE_KEY && (
          <div className={styles.turnstileWrap}>
            <div className={styles.turnstileHead}>
              <strong>Quick check</strong>
              <span>{turnstileReady ? "Ready" : "Loading..."}</span>
            </div>
            <div ref={turnstileContainerRef} className={styles.turnstileWidget} />
            {turnstileError && <p className={styles.errorText}>{turnstileError}</p>}
          </div>
        )}

        {savedHash && status === "idle" && cooldownMs > 0 && (
          <p className={styles.statusDetail}>
            This character was refreshed recently. Wait {cooldownLabel} before forcing another sync.
          </p>
        )}

        {isBusy && (
          <div className={styles.statusBox} role="status" aria-live="polite">
            <div className={styles.statusHeader}>
              <Badge variant={status === "waiting_for_budget" ? "warning" : "premium"} size="sm">
                {resolvedStep.badge}
              </Badge>
              {retryAfterMs ? <strong>Wait {formatWaitTime(retryAfterMs)}</strong> : null}
            </div>
            <p className={styles.statusDetail}>
              {status === "waiting_for_budget"
                ? "Rate limit active. Resuming automatically."
                : resolvedStep.detail}
            </p>
            <ProgressBar
              value={resolvedStep.stepIndex}
              min={1}
              max={4}
              label="Sync progress"
              valueText={`Step ${resolvedStep.stepIndex} of 4`}
              size="sm"
            />
            {jobId && (
              <span className={styles.statusDetail}>Job: {jobId.slice(0, 14)}...</span>
            )}
          </div>
        )}

        {status === "done" && outcome && (
          <div className={styles.statusBox} role="status" aria-live="polite">
            <div className={styles.statusHeader}>
              <Badge variant="success" size="sm">Sync complete</Badge>
              {outcome.cached && <strong>Cached</strong>}
            </div>
            <p className={styles.statusDetail}>
              {outcome.cached && typeof outcome.cacheAgeSeconds === "number"
                ? `Reused recent cache (${Math.max(1, Math.round(outcome.cacheAgeSeconds / 60))}m old, 0 API calls). `
                : ""}
              Updated {outcome.appliedCount} field{outcome.appliedCount === 1 ? "" : "s"}.
              {outcome.keptManualCount > 0
                ? ` Kept ${outcome.keptManualCount} manual edit${outcome.keptManualCount === 1 ? "" : "s"}.`
                : " No manual edits conflicted."}
            </p>
          </div>
        )}

        {(status === "error" || status === "expired" || (status === "idle" && error)) && (
          <p className={styles.errorText} role="alert">
            {error}
          </p>
        )}
      </div>
    </ModalSheet>
  );
}
