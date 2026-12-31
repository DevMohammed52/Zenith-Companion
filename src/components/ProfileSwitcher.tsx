"use client";

import Link from "next/link";
import { useEffect, useId, useRef, useState } from "react";
import { DEFAULT_PROFILE_BACKGROUND_IMAGE_URL, isStarterProfile, type CharacterProfile, useProfiles } from "@/lib/profiles";
import {
  LIVE_IMPORT_STORAGE_KEY,
  QUICK_IMPORT_OPEN_EVENT,
  isLiveImportTerminal,
  parseLiveImportSnapshot,
} from "@/lib/live-import-storage";
import {
  formatProfileSyncAge,
  getSyncCooldownRemainingMs,
  isProfileSyncStale,
} from "@/lib/profile-sync-model";
import { Avatar, Icon, Popover, PopoverContent, PopoverTrigger } from "@/components/ui";
import ProfileQuickSyncModal from "@/components/ProfileQuickSyncModal";
import QuickImportModal from "@/components/QuickImportModal";
import styles from "./ProfileSwitcher.module.css";

type ProfileSwitcherProps = {
  compact?: boolean;
};

function profileInitial(profile?: Pick<CharacterProfile, "name"> | null) {
  return profile?.name?.slice(0, 1).toUpperCase() || "?";
}

export default function ProfileSwitcher({ compact = false }: ProfileSwitcherProps) {
  const { state, activeProfile, setActiveProfile } = useProfiles();
  const [open, setOpen] = useState(false);
  const [syncOpen, setSyncOpen] = useState(false);
  const [importOpen, setImportOpen] = useState(false);
  const [hasActiveImport, setHasActiveImport] = useState(false);
  const [nowMs, setNowMs] = useState(() => Date.now());
  const idPrefix = useId().replace(/:/g, "");
  const triggerRef = useRef<HTMLButtonElement | null>(null);

  useEffect(() => {
    const id = window.setInterval(() => setNowMs(Date.now()), 60_000);
    return () => window.clearInterval(id);
  }, []);

  useEffect(() => {
    const handleOpenImport = () => {
      setOpen(false);
      setImportOpen(true);
    };
    const checkImportStatus = () => {
      try {
        const snap = parseLiveImportSnapshot(window.localStorage.getItem(LIVE_IMPORT_STORAGE_KEY));
        setHasActiveImport(Boolean(snap && !isLiveImportTerminal(snap.status)));
      } catch {
        setHasActiveImport(false);
      }
    };
    checkImportStatus();
    const pollId = window.setInterval(checkImportStatus, 4000);
    window.addEventListener(QUICK_IMPORT_OPEN_EVENT, handleOpenImport);
    window.addEventListener("zenith-live-import-updated", checkImportStatus);
    window.addEventListener("storage", checkImportStatus);
    return () => {
      window.clearInterval(pollId);
      window.removeEventListener(QUICK_IMPORT_OPEN_EVENT, handleOpenImport);
      window.removeEventListener("zenith-live-import-updated", checkImportStatus);
      window.removeEventListener("storage", checkImportStatus);
    };
  }, []);

  const isGuest = !activeProfile || isStarterProfile(activeProfile);
  const activeLabel = isGuest ? "Guest" : activeProfile.name || "Unnamed";
  const activeMeta = isGuest
    ? (hasActiveImport ? "Importing..." : "Import or set up")
    : `${activeProfile.kind === "main" ? "Main" : "Alt"} - TL ${activeProfile.levels.totalLevel || 0}`;
  const isStale = !isGuest && isProfileSyncStale(activeProfile, nowMs);
  const cooldownMs = isGuest ? 0 : getSyncCooldownRemainingMs(activeProfile, nowMs);
  const cooldownMins = Math.ceil(cooldownMs / 60_000);
  const lastSyncTs =
    activeProfile?.synced?.syncedAt ||
    activeProfile?.importSource?.refreshedAt ||
    activeProfile?.importSource?.importedAt;
  const syncAge = formatProfileSyncAge(lastSyncTs, nowMs);
  const hasSavedHash = Boolean(
    activeProfile?.importSource?.characterHash || activeProfile?.synced?.characterHash,
  );
  const wasPreviouslyImported = Boolean(
    activeProfile?.importSource?.importedAt || activeProfile?.importSource?.refreshedAt,
  );
  const syncTooltip = isGuest
    ? (hasActiveImport ? "Import running in background" : "Import character from IdleMMO")
    : !hasSavedHash
      ? (wasPreviouslyImported
          ? "Re-import once to save your ID for 1-click sync"
          : "Import character to enable one-click sync")
      : cooldownMs > 0
        ? `Synced ${syncAge} | Next sync in ${cooldownMins}m`
        : isStale
          ? `Synced ${syncAge} | Refresh recommended`
          : `Sync ${activeLabel} (${syncAge})`;

  const triggerId = `${idPrefix}-profile-switcher-trigger`;

  return (
    <div className={`${styles.wrapper} profile-switcher ${compact ? "compact" : ""}`}>
      {activeProfile && (
        <button
          type="button"
          className={styles.syncDesktopBtn}
          aria-label={syncTooltip}
          title={syncTooltip}
          onClick={() => (isGuest || !hasSavedHash ? setImportOpen(true) : setSyncOpen(true))}
        >
          <Icon name={isGuest || !hasSavedHash ? "upload" : "refresh"} size={15} />
          {(isStale || hasActiveImport) && <span className={styles.staleDot} aria-hidden="true" />}
        </button>
      )}
      <Popover open={open} onOpenChange={setOpen} placement="bottom-end" offset={8}>
        <PopoverTrigger>
          <button
            id={triggerId}
            ref={triggerRef}
            type="button"
            className={`${styles.trigger} profile-switcher-trigger`}
            aria-label={`Switch active profile. Current profile: ${activeLabel}`}
          >
            <span className={styles.avatarWrap}>
              <Avatar
                src={isGuest ? undefined : activeProfile?.imageUrl}
                alt={activeLabel}
                size="sm"
                shape="rounded"
                fallback={isGuest ? <Icon name="profile" size={16} /> : profileInitial(activeProfile)}
              />
              {(isStale || hasActiveImport) && <span className={styles.mobileStaleDot} aria-hidden="true" />}
            </span>
            <span className={`${styles.triggerText} profile-switcher-text`}>
              <strong className={styles.name}>{activeLabel}</strong>
              <small className={`${styles.meta} profile-switcher-meta`}>{activeMeta}</small>
            </span>
            <Icon
              name="chevronDown"
              size={14}
              className={`${styles.chevron} ${open ? styles.chevronOpen : ""}`}
            />
          </button>
        </PopoverTrigger>

        <PopoverContent className={styles.popoverMenu} showArrow={false}>
          <div className={styles.menuHeader}>
            <div className={styles.headerLeft}>
              <Icon name="profileSwitch" size={14} />
              <span>Active Profile</span>
            </div>
            <span className={styles.countBadge} aria-label={`${state.profiles.length} profiles saved`}>
              {state.profiles.length}
            </span>
          </div>

          <div
            className={`${styles.profileList} custom-scrollbar`}
            role="radiogroup"
            aria-label="Character profiles"
          >
            {state.profiles.length === 0 ? (
              <div className={styles.emptyNotice}>
                No characters imported yet.
              </div>
            ) : (
              state.profiles.map((profile) => {
                const isSelected = profile.id === activeProfile?.id;
                const hasCustomBg = Boolean(
                  profile.backgroundUrl && profile.backgroundUrl !== DEFAULT_PROFILE_BACKGROUND_IMAGE_URL
                );

                return (
                  <button
                    key={profile.id}
                    type="button"
                    className={`${styles.option} ${isSelected ? styles.selected : ""}`}
                    onClick={() => {
                      setActiveProfile(profile.id);
                      setOpen(false);
                      triggerRef.current?.focus({ preventScroll: true });
                    }}
                    role="radio"
                    aria-checked={isSelected}
                    aria-label={`Select ${profile.name || "Unnamed"}, ${profile.kind === "main" ? "Main" : "Alt"} ${profile.className || "Adventurer"} level ${profile.levels.totalLevel || 0}`}
                  >
                    <div className={styles.optionArt}>
                      {hasCustomBg && (
                        <div
                          className={styles.optionArtBg}
                          style={{ backgroundImage: `url("${profile.backgroundUrl}")` }}
                          aria-hidden="true"
                        />
                      )}
                      {profile.imageUrl ? (
                        <img
                          src={profile.imageUrl}
                          alt=""
                          className={styles.optionArtImg}
                          loading="lazy"
                          fetchPriority="low"
                        />
                      ) : (
                        <span className={styles.optionInitial}>
                          {profileInitial(profile)}
                        </span>
                      )}
                    </div>

                    <div className={styles.optionText}>
                      <span className={styles.optionName}>
                        {profile.name || "Unnamed profile"}
                      </span>
                      <span className={styles.optionMeta}>
                        {profile.kind === "main" ? "Main" : "Alt"} | {profile.className || "Adventurer"} | TL {profile.levels.totalLevel || 0}
                      </span>
                    </div>

                    {isSelected && (
                      <Icon name="check" size={16} className={styles.checkIcon} />
                    )}
                  </button>
                );
              })
            )}
          </div>

          <div className={styles.menuFooter}>
            {activeProfile && (
              <button
                type="button"
                className={styles.syncMenuButton}
                onClick={() => {
                  setOpen(false);
                  if (isGuest || !hasSavedHash) setImportOpen(true);
                  else setSyncOpen(true);
                }}
              >
                <span className={styles.syncMenuLeft}>
                  <Icon name={isGuest || !hasSavedHash ? "upload" : "refresh"} size={14} />
                  <span>{isGuest || !hasSavedHash ? "Import character" : `Sync ${activeProfile.name || "profile"}`}</span>
                </span>
                <span className={styles.syncMenuMeta}>
                  {hasActiveImport
                    ? "Running"
                    : isGuest || !hasSavedHash
                      ? "1 field"
                      : cooldownMs > 0
                        ? `In ${cooldownMins}m`
                        : isStale
                          ? "Due"
                          : syncAge}
                </span>
              </button>
            )}
            <Link
              href="/profiles"
              className={styles.manageLink}
              onClick={() => setOpen(false)}
            >
              <span>Manage all profiles</span>
              <Icon name="chevronRight" size={14} />
            </Link>
          </div>
        </PopoverContent>
      </Popover>
      {activeProfile && !isGuest && (
        <ProfileQuickSyncModal
          isOpen={syncOpen}
          onClose={() => setSyncOpen(false)}
          profile={activeProfile}
        />
      )}
      <QuickImportModal
        isOpen={importOpen}
        onClose={() => setImportOpen(false)}
      />
    </div>
  );
}
