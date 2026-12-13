"use client";

import { useSeasonalHunt } from "./SeasonalHuntContext";
import { YuleCrystalBadgeIcon } from "./yule";
import styles from "./SeasonalHunt.module.css";

/**
 * Unlocked once all 7 seasonal seals are recovered; opens the Relic Archive & Discord Certificate modal.
 */
export function SeasonalHeroCrest() {
  const { enabled, mounted, isComplete, progress, openArchiveModal } = useSeasonalHunt();

  if (!enabled || !mounted || !isComplete) return null;

  const badgeText = progress.collectorNumber
    ? `Solstice Seeker #${progress.collectorNumber.toLocaleString()}`
    : "Solstice Seeker";

  return (
    <button
      type="button"
      onClick={openArchiveModal}
      className={styles.heroSeekerCrest}
      aria-label={`Open ${badgeText} Archive certificate`}
      title="View Yulewood Chronicle & Certificate"
    >
      <YuleCrystalBadgeIcon />
      <span>{badgeText}</span>
    </button>
  );
}
