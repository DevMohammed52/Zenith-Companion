"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { Badge, Button, Icon, ModalSheet, ProgressBar, TextInput } from "@/components/ui";
import { CharacterIdHelp } from "@/components/CharacterIdHelp";
import {
  LIVE_IMPORT_STORAGE_KEY,
  PROFILE_IMPORT_API_URL,
  buildMergedLiveImportSnapshot,
  extractCharacterHashInput,
  formatWaitTime,
  getLiveImportErrorMessage,
  getPollAfterMs,
  getRetryAfterMs,
  isLiveImportTerminal,
  isRecord,
  normalizeCompletedImportResult,
  parseLiveImportSnapshot,
  resolveLiveImportStep,
  type LiveProfileImportStatus,
} from "@/lib/live-import-storage";
import { buildKnownMuseumsPayload, hydrateCharactersWithKnownMuseums } from "@/lib/museum";
import { saveCachedProfileImport } from "@/lib/profile-import-cache";
import { applyBulkProfileImportPlan, planBulkProfileImport } from "@/lib/profile-roster-sync";
import { useProfiles } from "@/lib/profiles";
import { TURNSTILE_SITE_KEY, useTurnstile } from "@/lib/use-turnstile";
import styles from "./QuickImportModal.module.css";

type QuickImportModalProps = {
  isOpen: boolean;
  onClose: () => void;
};

type ImportSummary = {
  summaryText: string;
  cached: boolean;
  characterCount: number;
};

export default function QuickImportModal({ isOpen, onClose }: QuickImportModalProps) {
  const { state: profilesState, replaceState } = useProfiles();
  const [rawInput, setRawInput] = useState("");
  const [status, setStatus] = useState<LiveProfileImportStatus>("idle");
  const [progress, setProgress] = useState<Record<string, unknown> | null>(null);
  const [error, setError] = useState("");
  const [retryAfterMs, setRetryAfterMs] = useState<number | null>(null);
  const [summary, setSummary] = useState<ImportSummary | null>(null);

  const pollTimerRef = useRef<number | null>(null);
  const abortRef = useRef<AbortController | null>(null);
  const runIdRef = useRef(0);
  const isOpenRef = useRef(isOpen);
  isOpenRef.current = isOpen;
  const profilesStateRef = useRef(profilesState);
  profilesStateRef.current = profilesState;

  const isBusy = status === "queued" || status === "running" || status === "waiting_for_budget";

  const {
    turnstileToken,
    turnstileReady,
    turnstileError,
    turnstileContainerRef,
    resetTurnstile,
  } = useTurnstile(isOpen && status === "idle");

  const stopPolling = useCallback(() => {
    runIdRef.current += 1;
    if (pollTimerRef.current !== null) {
      window.clearTimeout(pollTimerRef.current);
      pollTimerRef.current = null;
    }
    abortRef.current?.abort();
    abortRef.current = null;
  }, []);

  const persistSnapshot = useCallback(
    (patch: Parameters<typeof buildMergedLiveImportSnapshot>[1]) => {
      try {
        const previous = parseLiveImportSnapshot(window.localStorage.getItem(LIVE_IMPORT_STORAGE_KEY));
        const next = buildMergedLiveImportSnapshot(previous, patch);
        window.localStorage.setItem(LIVE_IMPORT_STORAGE_KEY, JSON.stringify(next));
        window.dispatchEvent(new Event("zenith-live-import-updated"));
      } catch {}
    },
    [],
  );

  const applyCompletedResult = useCallback(
    (rawResult: unknown, characterHash: string, jobId: string, cached: boolean, runId: number) => {
      if (runId !== runIdRef.current) return;
      const parsed = normalizeCompletedImportResult(rawResult);
      const currentState = profilesStateRef.current;
      const characters = hydrateCharactersWithKnownMuseums(parsed.characters, currentState.profiles);
      if (!characters.length) {
        setStatus("error");
        setError("Import finished, but IdleMMO returned no visible characters.");
        return;
      }

      const nextResult = { ...parsed.nextResult, characters };
      saveCachedProfileImport(characterHash, nextResult);

      const plan = planBulkProfileImport(currentState.profiles, characters, {
        fallbackHash: characterHash,
        rootHashTail: nextResult.rootHashTail,
      });
      const applied = applyBulkProfileImportPlan(currentState, plan, {
        fallbackHash: characterHash,
        rootHashTail: nextResult.rootHashTail,
      });
      profilesStateRef.current = applied.nextState;
      replaceState(applied.nextState);

      persistSnapshot({
        jobId,
        characterHash,
        characterHashTail: characterHash.slice(-12),
        status: "done",
        progress: null,
        result: nextResult,
        savedDraftIndexes: applied.appliedIndexes,
        error: "",
        retryAfterMs: null,
      });

      const parts = [
        applied.replacedStarterCount > 0 ? `imported ${applied.replacedStarterCount} main` : "",
        applied.createdCount > 0 ? `added ${applied.createdCount} alt${applied.createdCount === 1 ? "" : "s"}` : "",
        applied.updatedCount > 0 ? `updated ${applied.updatedCount}` : "",
        applied.skippedCount > 0 ? `skipped ${applied.skippedCount}` : "",
      ].filter(Boolean);

      setSummary({
        summaryText: parts.length ? parts.join(", ") : "All matching characters were already up to date",
        cached,
        characterCount: characters.length,
      });
      setStatus("done");
    },
    [persistSnapshot, replaceState],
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
          throw new Error(getLiveImportErrorMessage(payload, "Could not check import status."));
        }

        const nextStatus = (isRecord(payload) && typeof payload.status === "string"
          ? payload.status
          : "error") as LiveProfileImportStatus;
        const nextProgress = isRecord(payload) && isRecord(payload.progress) ? payload.progress : null;
        setProgress(nextProgress);
        const nextRetry = getRetryAfterMs(payload);
        setRetryAfterMs(nextRetry);

        if (nextStatus === "done") {
          applyCompletedResult(isRecord(payload) ? payload.result : null, usedHash, activeJobId, false, runId);
          return;
        }
        if (nextStatus === "error" || nextStatus === "expired") {
          const msg = `${getLiveImportErrorMessage(payload, "Import failed.")} Nothing was changed.`;
          setStatus(nextStatus);
          setError(msg);
          persistSnapshot({ jobId: activeJobId, status: nextStatus, progress: nextProgress, error: msg });
          return;
        }

        setStatus(nextStatus);
        persistSnapshot({
          jobId: activeJobId,
          status: nextStatus,
          progress: nextProgress,
          retryAfterMs: nextRetry,
          error: "",
        });
        const delay = Math.max(2000, nextStatus === "waiting_for_budget" && nextRetry ? nextRetry : getPollAfterMs(payload, 3000));
        pollTimerRef.current = window.setTimeout(() => void pollJob(activeJobId, usedHash, runId), delay);
      } catch (err) {
        if (controller.signal.aborted || runId !== runIdRef.current || !isOpenRef.current) return;
        setStatus("error");
        setError(`${err instanceof Error ? err.message : "Could not check import status."} Nothing was changed.`);
      }
    },
    [applyCompletedResult, persistSnapshot],
  );

  useEffect(() => {
    if (!isOpen) {
      stopPolling();
      setError("");
      setSummary(null);
      setProgress(null);
      setRetryAfterMs(null);
      setStatus("idle");
      return;
    }
    try {
      const existing = parseLiveImportSnapshot(window.localStorage.getItem(LIVE_IMPORT_STORAGE_KEY));
      if (existing && !isLiveImportTerminal(existing.status) && existing.characterHash) {
        setRawInput(existing.characterHash);
        setStatus(existing.status);
        setProgress(existing.progress || null);
        const runId = runIdRef.current;
        void pollJob(existing.jobId, existing.characterHash, runId);
      }
    } catch {}
    return () => stopPolling();
  }, [isOpen, pollJob, stopPolling]);

  const handleStart = async () => {
    const parsed = extractCharacterHashInput(rawInput);
    if (!parsed.ok) {
      setError(parsed.error);
      return;
    }
    if (TURNSTILE_SITE_KEY && !turnstileToken) {
      setError("Complete the quick check before starting.");
      return;
    }

    stopPolling();
    const runId = runIdRef.current;
    const controller = new AbortController();
    abortRef.current = controller;
    setError("");
    setSummary(null);
    setProgress(null);
    setRetryAfterMs(null);
    setStatus("queued");

    const knownMuseums = buildKnownMuseumsPayload(profilesStateRef.current.profiles);

    try {
      if (parsed.extractedFromUrl) setRawInput(parsed.hash);
      const res = await fetch(`${PROFILE_IMPORT_API_URL}/profile-import/start`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          characterHash: parsed.hash,
          includeVisibleAlts: true,
          includeMuseum: true,
          knownMuseums: Object.keys(knownMuseums).length ? knownMuseums : undefined,
          turnstileToken: TURNSTILE_SITE_KEY ? turnstileToken : undefined,
        }),
        signal: controller.signal,
      });
      const payload = await res.json().catch(() => ({}));
      if (runId !== runIdRef.current || !isOpenRef.current) return;
      if (!res.ok) {
        setRetryAfterMs(getRetryAfterMs(payload));
        throw new Error(getLiveImportErrorMessage(payload, "Could not start the import."));
      }
      const nextJobId = isRecord(payload) && typeof payload.jobId === "string" ? payload.jobId : "";
      if (!nextJobId) throw new Error("Import started without a job ID. Try again.");

      if (isRecord(payload) && payload.status === "done") {
        applyCompletedResult(payload.result, parsed.hash, nextJobId, Boolean(payload.cached), runId);
        return;
      }

      persistSnapshot({
        jobId: nextJobId,
        characterHash: parsed.hash,
        characterHashTail: parsed.hash.slice(-12),
        status: "queued",
        progress: null,
        result: null,
        error: "",
      });
      const delay = Math.max(2000, getPollAfterMs(payload, 3000));
      pollTimerRef.current = window.setTimeout(() => void pollJob(nextJobId, parsed.hash, runId), delay);
    } catch (err) {
      if (controller.signal.aborted || runId !== runIdRef.current || !isOpenRef.current) return;
      setStatus("error");
      setError(`${err instanceof Error ? err.message : "Could not start the import."} Nothing was changed.`);
    } finally {
      resetTurnstile();
    }
  };

  const resolvedStep = resolveLiveImportStep(progress, status);

  return (
    <ModalSheet
      isOpen={isOpen}
      onClose={onClose}
      title="Import character"
      description="Load your class, skills, gear, pets, and museum so calculators use your real stats."
      maxWidth="sm"
      footer={
        <div className={styles.footerRow}>
          <Link href="/profiles" className={styles.manualLink} onClick={onClose}>
            {status === "done" ? "Open Profiles" : "Enter manually"}
          </Link>
          <div className={styles.footerActions}>
            <Button variant="ghost" size="md" onClick={onClose}>
              {status === "done" ? "Done" : isBusy ? "Keep browsing" : "Cancel"}
            </Button>
            {status === "idle" && (
              <Button
                variant="primary"
                size="md"
                icon={<Icon name="upload" size="sm" aria-hidden="true" />}
                onClick={() => void handleStart()}
                disabled={Boolean(TURNSTILE_SITE_KEY) && (!turnstileReady || !turnstileToken)}
              >
                Import
              </Button>
            )}
            {(status === "error" || status === "expired") && (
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
            )}
          </div>
        </div>
      }
    >
      <div className={styles.body}>
        {status === "idle" && (
          <div className={styles.fieldGroup}>
            <TextInput
              label="Character ID or profile link"
              value={rawInput}
              onChange={(event) => {
                setRawInput(event.target.value);
                setError("");
              }}
              onKeyDown={(event) => {
                if (event.key === "Enter" && (!TURNSTILE_SITE_KEY || (turnstileReady && turnstileToken))) {
                  void handleStart();
                }
              }}
              placeholder="Paste ID or idle-mmo.com link..."
              autoComplete="off"
              aria-invalid={error ? true : undefined}
            />
            <CharacterIdHelp />
          </div>
        )}

        {status === "idle" && TURNSTILE_SITE_KEY && (
          <div className={styles.turnstileWrap}>
            <div className={styles.turnstileHead}>
              <strong>Quick check</strong>
              <span>{turnstileReady ? "Ready" : "Loading..."}</span>
            </div>
            <div ref={turnstileContainerRef} className={styles.turnstileWidget} />
            {turnstileError && <p className={styles.errorText}>{turnstileError}</p>}
          </div>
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
                : `${resolvedStep.detail.replace(/\.?$/, ".")} You can close this and keep browsing.`}
            </p>
            <ProgressBar
              value={resolvedStep.stepIndex}
              min={0}
              max={4}
              label="Import progress"
              valueText={`Step ${resolvedStep.stepIndex} of 4`}
              size="sm"
            />
          </div>
        )}

        {status === "done" && summary && (
          <div className={styles.statusBox} role="status" aria-live="polite">
            <div className={styles.statusHeader}>
              <Badge variant="success" size="sm">Import complete</Badge>
              {summary.cached && <strong>Cached</strong>}
            </div>
            <p className={styles.statusDetail}>
              Found {summary.characterCount} character{summary.characterCount === 1 ? "" : "s"} ({summary.summaryText}). Calculators now use your saved stats.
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
