"use client";

import React from "react";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Icon } from "@/components/ui/Icon";
import {
  LIVE_IMPORT_ERROR_ID,
  LIVE_IMPORT_STATUS_ID,
  LIVE_IMPORT_STEPS,
  formatWaitTime,
  type LiveProfileImportProgress,
  type LiveProfileImportResult,
  type LiveProfileImportStatus,
  type ResolvedLiveImportStep,
} from "../hooks/useLiveProfileImport";
import styles from "../Profiles.module.css";

const STEP_SHORT_LABELS: Record<string, string> = {
  root_baseline: "Root character",
  account_museum: "Museum",
  alt_characters: "Visible alts",
  final_assembly: "Assemble",
};

export interface ProfileImportProgressProps {
  status: LiveProfileImportStatus;
  progress: LiveProfileImportProgress | null;
  result: LiveProfileImportResult | null;
  resolvedStep: ResolvedLiveImportStep;
  liveImportJobId: string;
  liveImportBusy: boolean;
  liveImportWaitText: string;
  liveImportRetryText: string;
  liveImportRetryAfterMs: number | null;
  liveImportError: string;
  isTerminalError: boolean;
  isRateLimited: boolean;
  isActiveProgress: boolean;
  isComplete: boolean;
  onPoll: (jobId: string) => void;
  onReset: () => void;
}

export function ProfileImportProgress({
  status,
  progress,
  result,
  resolvedStep,
  liveImportJobId,
  liveImportBusy,
  liveImportWaitText,
  liveImportRetryText,
  liveImportRetryAfterMs,
  liveImportError,
  isTerminalError,
  isRateLimited,
  isActiveProgress,
  isComplete,
  onPoll,
  onReset,
}: ProfileImportProgressProps) {
  if (!isTerminalError && !isRateLimited && !isActiveProgress && !isComplete) {
    if (liveImportError) {
      return (
        <div id={LIVE_IMPORT_STATUS_ID} className={styles.stepperIdle} role="alert" aria-live="assertive">
          <Icon name="warning" size="xs" aria-hidden="true" />
          <span id={LIVE_IMPORT_ERROR_ID} className={styles.stepperErrorCopy}>{liveImportError}</span>
        </div>
      );
    }
    return (
      <div id={LIVE_IMPORT_STATUS_ID} className={styles.stepperIdle} role="status" aria-live="polite">
        <Icon name="info" size="xs" aria-hidden="true" />
        <span>Nothing changes locally until you confirm saving.</span>
      </div>
    );
  }

  const totalSteps = LIVE_IMPORT_STEPS.length;
  const activeStepIndex = isComplete ? totalSteps : Math.max(1, Math.min(totalSteps, resolvedStep.stepIndex));
  const fillFraction = isComplete
    ? 1
    : Math.max(0.08, Math.min(1, (activeStepIndex - 0.5) / totalSteps));
  const requestLabel =
    progress?.current !== undefined
      ? `${progress.current}/${progress.total || 12} req`
      : result?.requestCount
        ? `${result.requestCount} req`
        : "";
  const durationLabel = result?.durationMs ? formatWaitTime(result.durationMs) : "";
  const charCount = result?.characters?.length || 0;
  const modeKey = isTerminalError
    ? "error"
    : isRateLimited
      ? "waiting"
      : isComplete
        ? "complete"
        : "active";

  return (
    <div
      id={LIVE_IMPORT_STATUS_ID}
      className={styles.stepperCard}
      data-mode={modeKey}
      role="status"
      aria-live="polite"
      aria-atomic="true"
    >
      <div className={styles.stepperHeader}>
        <div className={styles.stepperHeading}>
          <div className={styles.stepperTitleRow}>
            {isTerminalError && (
              <Badge variant="danger" size="sm">
                {status === "expired" ? "Import expired" : "Import failed"}
              </Badge>
            )}
            {isRateLimited && (
              <Badge variant="warning" size="sm">
                Rate limit pause
              </Badge>
            )}
            {isActiveProgress && (
              <span className={styles.stepperLivePill}>
                <span className={styles.stepperLiveDot} aria-hidden="true" />
                <span>Step {activeStepIndex} of {totalSteps}</span>
              </span>
            )}
            {isComplete && (
              <Badge variant="success" size="sm">
                Ready to save
              </Badge>
            )}

            <strong className={styles.stepperTitle}>
              {isTerminalError
                ? "Local profile unchanged"
                : isRateLimited
                  ? liveImportRetryText || formatWaitTime(liveImportRetryAfterMs ?? 0) || "Resuming soon"
                  : isComplete
                    ? `${charCount} character${charCount === 1 ? "" : "s"} fetched`
                    : resolvedStep.stepLabel}
            </strong>
          </div>

          <p
            id={isTerminalError ? LIVE_IMPORT_ERROR_ID : undefined}
            className={isTerminalError ? styles.stepperErrorCopy : styles.stepperMetaCopy}
          >
            {isTerminalError
              ? liveImportError || "The import could not finish. Your local profile was not changed."
              : isRateLimited
                ? progress?.label || "IdleMMO rate limit active. Resuming automatically."
                : isComplete
                  ? [
                      requestLabel ? `${requestLabel} used` : "",
                      durationLabel ? `Finished in ${durationLabel}` : "",
                      "Review the import plan below before saving.",
                    ]
                      .filter(Boolean)
                      .join(" / ")
                  : [
                      liveImportWaitText ? `About ${liveImportWaitText} left` : "",
                      requestLabel,
                    ]
                      .filter(Boolean)
                      .join(" / ") || "You can switch tabs while Zenith fetches."}
          </p>
        </div>

        <div className={styles.actionRow}>
          {isActiveProgress && liveImportJobId && (
            <Button
              variant="secondary"
              size="sm"
              loading={liveImportBusy}
              icon={!liveImportBusy ? <Icon name="refresh" size="xs" aria-hidden="true" /> : undefined}
              onClick={() => onPoll(liveImportJobId)}
              disabled={liveImportBusy}
            >
              Check status
            </Button>
          )}
          <Button
            variant={isTerminalError || isComplete ? "secondary" : "ghost"}
            size="sm"
            icon={<Icon name="close" size="xs" aria-hidden="true" />}
            onClick={onReset}
          >
            {isTerminalError ? "Start new" : isComplete ? "Clear import" : "Cancel"}
          </Button>
        </div>
      </div>

      {!isTerminalError && (
        <>
          <div
            className={styles.stepperBarTrack}
            role="progressbar"
            aria-label="Import progress"
            aria-valuenow={Math.round(fillFraction * 100)}
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuetext={isComplete ? "Complete" : `Step ${activeStepIndex} of ${totalSteps}: ${resolvedStep.stepLabel}`}
          >
            <div
              className={styles.stepperBarFill}
              data-mode={modeKey}
              style={{ transform: `scaleX(${fillFraction})` }}
            />
            {isActiveProgress && (
              <div className={styles.stepperBarSheen} aria-hidden="true" />
            )}
          </div>

          <ol className={styles.stepperNodes} aria-label="Import steps">
            {LIVE_IMPORT_STEPS.map((step) => {
              const nodeState = isComplete || step.index < activeStepIndex
                ? "done"
                : step.index === activeStepIndex
                  ? isRateLimited
                    ? "waiting"
                    : "active"
                  : "pending";
              const shortLabel = STEP_SHORT_LABELS[step.key] || step.defaultLabel;
              return (
                <li key={step.key} className={styles.stepperNode} data-state={nodeState}>
                  <span className={styles.stepperCircle} aria-hidden="true">
                    {nodeState === "done" ? (
                      <Icon name="check" size="xs" className={styles.stepperCheckIcon} />
                    ) : nodeState === "waiting" ? (
                      <Icon name="clockDelay" size="xs" />
                    ) : (
                      <span>{step.index}</span>
                    )}
                    {nodeState === "active" && <span className={styles.stepperPing} />}
                  </span>
                  <span className={styles.stepperNodeText}>
                    <span className={styles.stepperNodeLabel}>{shortLabel}</span>
                    <span className={styles.stepperNodeState}>
                      {nodeState === "done"
                        ? "Done"
                        : nodeState === "active"
                          ? "Running"
                          : nodeState === "waiting"
                            ? "Paused"
                            : "Queued"}
                    </span>
                  </span>
                </li>
              );
            })}
          </ol>
        </>
      )}
    </div>
  );
}
