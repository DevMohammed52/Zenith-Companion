"use client";

import React from "react";
import { MAX_PROFILES, type CharacterProfile } from "@/lib/profiles";
import { deleteCachedProfileImport, formatCacheAge } from "@/lib/profile-import-cache";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Checkbox } from "@/components/ui/Checkbox";
import { Icon } from "@/components/ui/Icon";
import { CharacterIdHelp } from "@/components/CharacterIdHelp";
import { TextInput } from "@/components/ui/TextInput";
import styles from "../Profiles.module.css";
import {
  LIVE_IMPORT_ERROR_ID,
  LIVE_IMPORT_HASH_HELP_ID,
  LIVE_IMPORT_STATUS_ID,
  TURNSTILE_SITE_KEY,
  profileDraftDisplayName,
  type UseLiveProfileImportReturn,
} from "../hooks/useLiveProfileImport";
import { formatProfileSourceDate } from "./ProfileHeader";
import { ProfileImportProgress } from "./ProfileImportProgress";

export function formatProfileSourceMode(mode?: string): string {
  if (mode === "imported") return "Imported";
  if (mode === "mixed") return "Mixed";
  return "Manual";
}

export interface ProfileLiveImportModalProps {
  profile: CharacterProfile;
  liveImport: UseLiveProfileImportReturn;
  profilesCount: number;
  profileHashDraft: string;
  setProfileHashDraft: (value: string) => void;
  handleCreateProfileFromHash: () => void;
}

export function ProfileLiveImportModal({
  profile,
  liveImport,
  profilesCount,
  profileHashDraft,
  setProfileHashDraft,
  handleCreateProfileFromHash,
}: ProfileLiveImportModalProps) {
  const {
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
  } = liveImport;

  const bulkSummaryParts = [
    rosterPlan.replaceStarterCount > 0 ? `${rosterPlan.replaceStarterCount} starter replace` : "",
    rosterPlan.updateCount > 0 ? `${rosterPlan.updateCount} update${rosterPlan.updateCount === 1 ? "" : "s"}` : "",
    rosterPlan.createCount > 0 ? `${rosterPlan.createCount} new` : "",
    rosterPlan.skipCapCount > 0 ? `${rosterPlan.skipCapCount} full` : "",
    rosterPlan.skipAmbiguousCount > 0 ? `${rosterPlan.skipAmbiguousCount} manual` : "",
  ].filter(Boolean);

  const selectedPlanItem = rosterPlan.items.find((item) => item.index === liveImportSelectedIndex);
  const selectedIsUnmatched = selectedPlanItem?.action === "create" || selectedPlanItem?.action === "skip-cap" || selectedPlanItem?.action === "skip-ambiguous";
  const bulkButtonLabel =
    rosterPlan.updateCount > 0 && rosterPlan.createCount + rosterPlan.replaceStarterCount > 0
      ? "Import & update all"
      : rosterPlan.updateCount > 0
        ? `Update all (${rosterPlan.updateCount})`
        : `Import all (${rosterPlan.actionableCount})`;

  return (
    <div className={styles.importShell}>
      <div className={styles.panelHeading}>
        <div>
          <h2>Import from IdleMMO</h2>
          <p>
            Fetch visible IdleMMO character details, review what you want, and save locally into your roster.
          </p>
        </div>
        <Badge variant="neutral" size="md">
          Mode: {formatProfileSourceMode(profile.importSource.mode)}
        </Badge>
      </div>

      <div className={styles.importColumns}>
        <div className={styles.importShell} aria-label="Import character from IdleMMO">
          {(profile.importSource.importedAt || profile.importSource.refreshedAt) && (
            <div className={styles.importHint}>
              Last import: {formatProfileSourceDate(
                profile.importSource.importedAt || profile.importSource.refreshedAt,
              )}
              {profile.importSource.missingOrPrivate.length
                ? ` (${profile.importSource.missingOrPrivate.length} section${
                    profile.importSource.missingOrPrivate.length === 1 ? "" : "s"
                  } unavailable or private)`
                : ""}
            </div>
          )}

          <div className={styles.importForm}>
            <TextInput
              label="Character ID or profile link"
              value={liveImportHash}
              aria-describedby={`${LIVE_IMPORT_HASH_HELP_ID} ${LIVE_IMPORT_STATUS_ID}${
                liveImportError ? ` ${LIVE_IMPORT_ERROR_ID}` : ""
              }`}
              aria-invalid={liveImportError && !liveImportJobId ? true : undefined}
              onChange={(event) => {
                setLiveImportHash(event.target.value);
                setLiveImportError("");
              }}
              placeholder="Paste character ID or profile link..."
              autoComplete="off"
            />

            <Button
              variant="primary"
              size="md"
              loading={liveImportBusy}
              icon={!liveImportBusy ? <Icon name="upload" size="sm" aria-hidden="true" /> : undefined}
              onClick={handleStartLiveProfileImport}
              disabled={
                liveImportBusy ||
                (Boolean(TURNSTILE_SITE_KEY) && (!turnstileReady || !turnstileToken))
              }
            >
              Start import
            </Button>
          </div>

          <div id={LIVE_IMPORT_HASH_HELP_ID} className={styles.importHint}>
            <CharacterIdHelp
              showToggle={false}
              privacyText={`Public hashed ID only (not your character name). No API key or password. Typical fetch takes ${liveImportWaitText || "1-2 min"}.`}
            />
          </div>

          {TURNSTILE_SITE_KEY ? (
            <div className={`${styles.turnstileCard} profile-turnstile`} aria-label="Import safety check">
              <div className={styles.turnstileHead}>
                <strong>Verification check</strong>
                <span>{turnstileReady ? "Ready" : "Loading quick check..."}</span>
              </div>
              <div ref={turnstileContainerRef} className={styles.turnstileWidget} />
              {turnstileError && (
                <span style={{ color: "var(--text-danger)", fontSize: "0.8rem" }}>{turnstileError}</span>
              )}
            </div>
          ) : null}

          <div className={styles.importOptionsRow}>
            <Checkbox
              label="Force fresh scrape from game (bypass cache)"
              checked={forceRefreshScrape}
              onChange={(event) => setForceRefreshScrape(event.target.checked)}
              disabled={liveImportBusy}
            />
          </div>

          {!liveImportHash.trim() && recentCachedImports.length > 0 && !liveImportBusy && !liveImportHasUnsavedResult && (
            <div className={styles.importOptionsRow}>
              <span style={{ fontSize: "0.8rem", color: "var(--text-muted)", fontWeight: 600 }}>
                Recent imports:
              </span>
              <div className={styles.actionRow}>
                {recentCachedImports.map((entry) => (
                  <Button
                    key={entry.characterHash}
                    variant="secondary"
                    size="sm"
                    icon={<Icon name="history" size="xs" aria-hidden="true" />}
                    onClick={() => {
                      setLiveImportHash(entry.characterHash);
                      setLiveImportError("");
                    }}
                  >
                    {entry.mainName} ({formatCacheAge(entry.timestamp)})
                  </Button>
                ))}
              </div>
            </div>
          )}

          {cachedImportMatch && !liveImportBusy && !liveImportHasUnsavedResult && (
            <div className={styles.statusCard} role="region" aria-label="Cached character import">
              <div className={styles.statusHeader}>
                <div className={styles.statusTitleGroup}>
                  <div className={styles.statusTitleRow}>
                    <Badge variant="premium" size="sm" icon={<Icon name="history" size="xs" aria-hidden="true" />}>
                      Instant Cache Available
                    </Badge>
                    <strong>{cachedImportMatch.mainName}</strong>
                  </div>
                  <p>
                    {cachedImportMatch.characterCount}{" "}
                    {cachedImportMatch.characterCount === 1 ? "character" : "characters"} |{" "}
                    {cachedImportMatch.classes.join(", ") || "Saved draft"} | {formatCacheAge(cachedImportMatch.timestamp)}
                  </p>
                </div>
                <div className={styles.actionRow}>
                  <Button
                    variant="secondary"
                    size="sm"
                    icon={<Icon name="speed" size="xs" aria-hidden="true" />}
                    onClick={() => handleRestoreCachedImport(cachedImportMatch)}
                  >
                    Restore Cached
                  </Button>
                  <Button
                    variant="ghost"
                    size="sm"
                    icon={<Icon name="close" size="xs" aria-hidden="true" />}
                    onClick={() => {
                      deleteCachedProfileImport(cachedImportMatch.characterHash);
                      setCachedImportMatch(null);
                    }}
                    aria-label="Clear cached draft"
                  />
                </div>
              </div>
            </div>
          )}

          <ProfileImportProgress
            status={liveImportStatus}
            progress={liveImportProgress}
            result={liveImportResult}
            resolvedStep={resolvedStep}
            liveImportJobId={liveImportJobId}
            liveImportBusy={liveImportBusy}
            liveImportWaitText={liveImportWaitText}
            liveImportRetryText={liveImportRetryText}
            liveImportRetryAfterMs={liveImportRetryAfterMs}
            liveImportError={liveImportError}
            isTerminalError={isTerminalError}
            isRateLimited={isRateLimited}
            isActiveProgress={isActiveProgress}
            isComplete={isComplete}
            onPoll={(id) => void pollLiveImportJob(id)}
            onReset={() => resetLiveImportState()}
          />

          {liveImportResult?.characters?.length ? (
            <div className={styles.importShell} aria-label="Imported characters ready to save">
              {liveImportResult.characters.length > 1 && (
                <div className={styles.bulkSyncBar}>
                  <div className={styles.bulkSyncCopy}>
                    <strong>
                      {rosterPlan.actionableCount > 0
                        ? `Ready for ${rosterPlan.actionableCount} character${rosterPlan.actionableCount === 1 ? "" : "s"}`
                        : "All fetched characters synced"}
                    </strong>
                    <span>
                      {bulkSummaryParts.length
                        ? `${bulkSummaryParts.join(" / ")}. Manual edits stay locked.`
                        : "Sorted oldest to newest by IdleMMO creation order."}
                    </span>
                  </div>
                  <Button
                    variant="primary"
                    size="md"
                    icon={<Icon name="checkCircle" size="sm" aria-hidden="true" />}
                    onClick={handleApplyAllImportedProfiles}
                    disabled={rosterPlan.actionableCount === 0}
                  >
                    {bulkButtonLabel}
                  </Button>
                </div>
              )}

              <div className={styles.importOptionsRow}>
                <strong>{liveImportResult.characters.length} character{liveImportResult.characters.length === 1 ? "" : "s"} found</strong>
                <span className={styles.importHint}>
                  Ordered by creation date / {liveImportResult.requestCount || 0} safe request{liveImportResult.requestCount === 1 ? "" : "s"} used
                </span>
              </div>

              <div className={styles.characterList}>
                {liveImportResult.characters.map((character, index) => {
                  const draft = character.draft;
                  const selected = index === liveImportSelectedIndex;
                  const isSaved = savedDraftIndexes.includes(index);
                  const planItem = rosterPlan.items.find((item) => item.index === index);
                  const actionLabel = isSaved
                    ? "Saved"
                    : planItem?.action === "update"
                      ? `Update ${planItem.targetProfileName || "match"}`
                      : planItem?.action === "replace-starter"
                        ? "Replaces starter"
                        : planItem?.action === "create"
                          ? "Create new"
                          : planItem?.action === "skip-cap"
                            ? "Roster full"
                            : planItem?.action === "skip-ambiguous"
                              ? "Pick manually"
                              : "";
                  const actionTone = isSaved
                    ? "saved"
                    : planItem?.action === "skip-cap" || planItem?.action === "skip-ambiguous"
                      ? "warn"
                      : planItem?.action === "update" || planItem?.action === "replace-starter"
                        ? "update"
                        : "create";
                  const totalLvl = Number(draft?.levels?.totalLevel || 0);
                  const roleMeta = [
                    character.role === "visible_alt" ? "Alt" : "Entered",
                    draft?.className || "",
                    totalLvl ? `TL ${totalLvl.toLocaleString()}` : "",
                  ]
                    .filter(Boolean)
                    .join(" / ");
                  return (
                    <button
                      type="button"
                      key={`${character.role || "character"}-${index}-${profileDraftDisplayName(draft)}`}
                      className={`${styles.characterOption} ${selected ? styles.characterOptionSelected : ""}`}
                      aria-pressed={selected}
                      onClick={() => handleReviewLiveImportCharacter(index)}
                    >
                      <span className={styles.characterOptionMain}>
                        <strong>{profileDraftDisplayName(draft)}</strong>
                        <small>{roleMeta}</small>
                      </span>
                      {actionLabel && (
                        <span className={styles.rosterActionTag} data-tone={actionTone}>
                          {actionLabel}
                        </span>
                      )}
                      <span className={styles.characterOptionStatus}>
                        {draft?.importSource?.importedSections?.length || 0} sections
                      </span>
                    </button>
                  );
                })}
              </div>

              {(liveImportResult.warnings || []).length > 0 && (
                <p className={styles.importHint}>
                  {liveImportResult.warnings?.join(" ")}
                </p>
              )}

              {importReview && (
                <div className={styles.selectedCard}>
                  <div className={styles.selectedCardCopy}>
                    <strong>
                      {selectedIsUnmatched
                        ? `${importReview.draftName || "Selected character"} is not linked yet`
                        : `Ready to save ${importReview.draftName || "selected character"} to ${importReview.targetProfileName || profile.name || "active profile"}`}
                    </strong>
                    <small>
                      {selectedIsUnmatched
                        ? selectedPlanItem?.action === "skip-cap"
                          ? "Your roster is at 5/5. Pick a slot below to overwrite or remove one profile first."
                          : "Create a new profile slot below, or save into the active profile manually."
                        : `${importReview.appliedPaths.length} fields will update. ${
                            importReview.skippedManualPaths.length
                              ? `${importReview.skippedManualPaths.length} manual edit${importReview.skippedManualPaths.length === 1 ? "" : "s"} stay locked.`
                              : "Empty fields will be filled from this import."
                          }`}
                    </small>
                    {targetProfileMismatch && !selectedIsUnmatched && (
                      <small style={{ color: "var(--text-warning, #f5b041)" }}>
                        Active profile switched to {profile.name || "another profile"}. Preview targets{" "}
                        {importReview.targetProfileName || "the matched profile"}.
                      </small>
                    )}
                  </div>
                  <div className={styles.actionRow}>
                    {targetProfileMismatch && (
                      <Button variant="ghost" size="md" onClick={handleSwitchReviewTargetToActive}>
                        Target {profile.name || "active profile"}
                      </Button>
                    )}
                    <Button
                      variant={selectedIsUnmatched ? "secondary" : "primary"}
                      size="md"
                      icon={<Icon name="membership" size="sm" aria-hidden="true" />}
                      onClick={handleApplyProfileImport}
                    >
                      Save to {importReview.targetProfileName || profile.name || "profile"}
                    </Button>
                    <Button
                      variant={selectedIsUnmatched ? "primary" : "secondary"}
                      size="md"
                      icon={<Icon name="plus" size="sm" aria-hidden="true" />}
                      onClick={handleCreateProfileFromSelectedImport}
                      disabled={profilesCount >= MAX_PROFILES}
                    >
                      Create new profile
                    </Button>
                  </div>
                </div>
              )}
            </div>
          ) : null}
        </div>

        <aside className={styles.importShell} aria-label="Import guide and alt quick add">
          <div className={styles.sideCard}>
            <h3>How to find your Hashed ID</h3>
            <ol className={styles.sideSteps}>
              <li>Open IdleMMO Settings → Account.</li>
              <li>Enable <strong>Show Hashed Identifiers</strong>.</li>
              <li>Open your character profile and copy the Hashed ID under Birth Date.</li>
            </ol>
            <p className={styles.importHint}>
              Your data stays in this browser. Zenith only reads public profile pages and never accesses bank, inventory, market orders, gear, tools, or private alts.
            </p>
          </div>

          <div className={styles.sideCard}>
            <h3>Hidden alt or separate character?</h3>
            <p className={styles.importHint}>
              Create a new local alt slot and import that character&apos;s hashed ID above.
            </p>
            <TextInput
              label="Character hash"
              value={profileHashDraft}
              onChange={(event) => setProfileHashDraft(event.target.value)}
              placeholder="Paste character hash ID..."
              autoComplete="off"
            />
            <Button
              variant="secondary"
              size="md"
              icon={<Icon name="plus" size="sm" aria-hidden="true" />}
              onClick={handleCreateProfileFromHash}
              disabled={profilesCount >= MAX_PROFILES}
              fullWidth
            >
              Create alt profile
            </Button>
          </div>

          {(profile.importSource.importedSections.length > 0 ||
            profile.importSource.missingOrPrivate.length > 0 ||
            profile.importSource.notes) && (
            <details className={styles.accordionCard} style={{ marginTop: 0 }} aria-label="Saved profile import detail">
              <summary className={styles.accordionSummary}>
                <span className={styles.accordionTitleGroup}>
                  <strong>Last Import Details</strong>
                  <span>View imported and private sections from last sync</span>
                </span>
                <span className={styles.accordionCue}>
                  <span>Details</span>
                  <Icon name="chevronDown" size="sm" className={styles.accordionChevron} aria-hidden="true" />
                </span>
              </summary>
              <div className={styles.accordionBody} style={{ fontSize: "0.82rem", color: "var(--text-muted)" }}>
                <div>
                  <strong style={{ color: "var(--text-main)" }}>Imported: </strong>
                  <span>{profile.importSource.importedSections.join(", ") || "None recorded"}</span>
                </div>
                {profile.importSource.missingOrPrivate.length > 0 && (
                  <div>
                    <strong style={{ color: "var(--text-main)" }}>Not imported: </strong>
                    <span>{profile.importSource.missingOrPrivate.join(", ")}</span>
                  </div>
                )}
                {profile.importSource.notes && (
                  <div>
                    <strong style={{ color: "var(--text-main)" }}>Notes: </strong>
                    <span>{profile.importSource.notes}</span>
                  </div>
                )}
              </div>
            </details>
          )}
        </aside>
      </div>
    </div>
  );
}
