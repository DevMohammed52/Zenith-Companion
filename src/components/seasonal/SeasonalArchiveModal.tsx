"use client";

import { useState } from "react";
import { GameImage } from "@/components/GameImage";
import { Badge, Button, Icon, ModalSheet, ProgressBar } from "@/components/ui";
import { useToast } from "@/components/ui/Toast";
import {
  buildDiscordShareText,
  type SeasonalChronicleFragment,
  type SeasonalCommunityStats,
  type SeasonalHuntProgress,
  type SeasonalPageTarget,
} from "@/lib/seasonal-hunt";
import { YuleCrystalBadgeIcon } from "./yule";
import styles from "./SeasonalHunt.module.css";

interface SeasonalArchiveModalProps {
  isOpen: boolean;
  onClose: () => void;
  progress: SeasonalHuntProgress;
  chronicles: readonly SeasonalChronicleFragment[];
  pages: readonly SeasonalPageTarget[];
  latestChapter: SeasonalChronicleFragment | null;
  communityStats: SeasonalCommunityStats | null;
  profileName?: string | null;
}

export function SeasonalArchiveModal({
  isOpen,
  onClose,
  progress,
  chronicles,
  pages,
  latestChapter,
  communityStats,
  profileName,
}: SeasonalArchiveModalProps) {
  const { toast } = useToast();
  const [copiedShare, setCopiedShare] = useState(false);

  const unlockedCount = progress.discoveredPages.length;
  const totalCount = chronicles.length || pages.length;
  const isComplete = totalCount > 0 && unlockedCount >= totalCount;
  const discoveredSet = new Set(progress.discoveredPages);
  const remainingClues = pages.filter((p) => !discoveredSet.has(p.page));

  const handleCopyShare = async () => {
    const shareText = buildDiscordShareText(progress, profileName);
    try {
      await navigator.clipboard.writeText(shareText);
      setCopiedShare(true);
      toast.success("Copied completion certificate to clipboard.");
      window.setTimeout(() => setCopiedShare(false), 2000);
    } catch {
      toast.error("Failed to copy completion summary.");
    }
  };

  return (
    <ModalSheet
      isOpen={isOpen}
      onClose={onClose}
      maxWidth="md"
      title={
        <span style={{ display: "inline-flex", alignItems: "center", gap: "0.5rem" }}>
          <YuleCrystalBadgeIcon />
          <span>Archive of Yulewood Glades</span>
        </span>
      }
      description="Unseal all seven winter relics across Zenith Companion to restore the solstice chronicle."
      footer={
        <div className={styles.modalFooterRow}>
          {isComplete && (
            <Button
              variant="primary"
              size="sm"
              onClick={handleCopyShare}
              icon={<Icon name={copiedShare ? "check" : "copy"} size="xs" />}
            >
              {copiedShare ? "Copied" : "Copy Discord Share"}
            </Button>
          )}
          <Button variant="secondary" size="sm" onClick={onClose}>
            Close
          </Button>
        </div>
      }
    >
      <div className={styles.modalBody}>
        {latestChapter && (
          <div className={styles.highlightCard} role="status" aria-live="polite">
            <div className={styles.highlightSpriteWrap}>
              <GameImage
                src={latestChapter.relicImageUrl}
                alt={latestChapter.relicName}
                width={40}
                height={40}
                className={styles.highlightSprite}
                fallback={<YuleCrystalBadgeIcon />}
              />
            </div>
            <div className={styles.highlightCopy}>
              <span className={styles.highlightEyebrow}>
                Chronicle {latestChapter.romanNumeral} Unsealed
              </span>
              <h3 className={styles.highlightTitle}>{latestChapter.relicName}</h3>
              <p className={styles.highlightText}>{latestChapter.inscription}</p>
            </div>
          </div>
        )}

        {isComplete && (
          <div className={styles.certificateBanner}>
            <div>
              <h3 className={styles.certificateTitle}>
                {progress.collectorNumber
                  ? `Solstice Seeker #${progress.collectorNumber.toLocaleString()}`
                  : "Solstice Seeker"}
              </h3>
              <p className={styles.certificateSub}>
                All seven Yulewood seals recovered. Your Hero crest is now active on the Dashboard.
              </p>
            </div>
            <Badge variant="premium" size="sm">
              7 / 7 Complete
            </Badge>
          </div>
        )}

        <div>
          <ProgressBar
            value={unlockedCount}
            max={Math.max(1, totalCount)}
            label="Seals recovered"
            valueText={`${unlockedCount} / ${totalCount}`}
            variant={isComplete ? "success" : "default"}
            size="sm"
          />
        </div>

        {communityStats && (communityStats.totalUnwraps > 0 || communityStats.totalFinishers > 0) && (
          <div className={styles.statsBar}>
            <span>
              Community total: {communityStats.totalUnwraps.toLocaleString()} seals unsealed
            </span>
            <span>
              {communityStats.totalFinishers.toLocaleString()} finishers
            </span>
          </div>
        )}

        <div style={{ display: "flex", flexDirection: "column", gap: "0.45rem" }}>
          <h4 className={styles.sectionHeading}>Chronicle Entries</h4>
          <div className={styles.chronicleList}>
            {chronicles.map((entry) => {
              const unlocked = entry.chapterIndex <= unlockedCount;
              return (
                <div
                  key={entry.chapterIndex}
                  className={
                    unlocked
                      ? styles.chronicleRow
                      : `${styles.chronicleRow} ${styles.chronicleRowLocked}`
                  }
                >
                  <div className={styles.chronicleIconBox}>
                    {unlocked ? (
                      <GameImage
                        src={entry.relicImageUrl}
                        alt={entry.relicName}
                        width={26}
                        height={26}
                        className={styles.chronicleSprite}
                        fallback={<YuleCrystalBadgeIcon />}
                      />
                    ) : (
                      <Icon name="locked" size="sm" aria-hidden="true" />
                    )}
                  </div>
                  <div>
                    <div className={styles.chronicleRowTitle}>
                      <span className={styles.chronicleRoman}>{entry.romanNumeral}</span>
                      <span>{unlocked ? entry.relicName : "Sealed Yulewood Fragment"}</span>
                    </div>
                    <p className={styles.chronicleCopy}>
                      {unlocked
                        ? entry.inscription
                        : "Unseal another parcel in the realms to reveal this passage."}
                    </p>
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {remainingClues.length > 0 && (
          <div style={{ display: "flex", flexDirection: "column", gap: "0.45rem" }}>
            <h4 className={styles.sectionHeading}>Unsorted Whisper Clues ({remainingClues.length} left)</h4>
            <ul className={styles.clueList}>
              {remainingClues.map((target) => (
                <li key={target.page} className={styles.clueItem}>
                  <Icon name="map" size="xs" aria-hidden="true" />
                  <span>{target.clueText}</span>
                </li>
              ))}
            </ul>
          </div>
        )}
      </div>
    </ModalSheet>
  );
}
