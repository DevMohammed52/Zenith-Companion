"use client";

import React from "react";
import { findProfileSkillEntry, getProfileSkillInputLevel, type CharacterProfile, type ProfileFieldSource } from "@/lib/profiles";
import { getSkillXpProgress } from "@/lib/profile-sync-model";
import styles from "../Profiles.module.css";
import { ProfileNumberField } from "./ProfileControls";

export { getProfileSkillInputLevel as getSkillInputLevel };

export const SKILL_FIELDS: Array<[string, string]> = [
  ["woodcutting", "Woodcutting"],
  ["mining", "Mining"],
  ["fishing", "Fishing"],
  ["cooking", "Cooking"],
  ["smelting", "Smelting"],
  ["alchemy", "Alchemy"],
  ["forge", "Forge"],
  ["construction", "Construction"],
  ["bartering", "Bartering"],
];

export const MASTERY_FIELDS: Array<[string, string]> = [
  ["meditation", "Meditation"],
  ["slayer", "Slayer"],
  ["village-mastery", "Village Mastery"],
  ["guild-mastery", "Guild Mastery"],
  ["shadow-mastery", "Shadow Mastery"],
  ["lunar-mastery", "Lunar Mastery"],
  ["springtide-mastery", "Springtide Mastery"],
  ["yule-mastery", "Yule Mastery"],
];

function formatCompactXp(value: number): string {
  if (value >= 1_000_000) return `${(value / 1_000_000).toFixed(2)}M`;
  if (value >= 1_000) return `${(value / 1_000).toFixed(1)}K`;
  return Math.round(value).toLocaleString();
}

export interface ProfileSkillsSectionProps {
  skills: CharacterProfile["skills"] | undefined;
  getSkillInputLevel?: (skillKey: string) => number | "";
  onUpdateSkill: (skillKey: string, levelValue: number | "") => void;
  fieldSource: (path: string) => ProfileFieldSource | undefined;
  isFieldOverridden?: (path: string) => boolean;
  getFieldSyncedValue?: (path: string) => { found: boolean; value: unknown };
  onResetField?: (path: string) => void;
}

export function ProfileSkillsSection({
  skills,
  getSkillInputLevel: customGetLevel,
  onUpdateSkill,
  fieldSource,
  isFieldOverridden,
  getFieldSyncedValue,
  onResetField,
}: ProfileSkillsSectionProps) {
  const resolveLevel = (key: string) => {
    if (customGetLevel) return customGetLevel(key);
    return getProfileSkillInputLevel(skills, key);
  };

  const renderSkillCard = ([key, label]: [string, string]) => {
    const currentLevel = resolveLevel(key);
    const entry = findProfileSkillEntry(skills, key);
    const asc = key !== "bartering" && typeof currentLevel === "number" && currentLevel > 100 ? currentLevel - 100 : 0;
    const path = `skills.${key}.level`;
    const overridden = isFieldOverridden?.(path) ?? false;
    const synced = getFieldSyncedValue?.(path);
    const canReset = Boolean(onResetField && overridden && synced?.found);
    const xpProgress = getSkillXpProgress(currentLevel, entry?.experience);

    return (
      <ProfileNumberField
        key={key}
        label={label}
        value={currentLevel}
        min={key === "bartering" ? 0 : 1}
        max={key === "bartering" ? 100 : 600}
        onChange={(value) => onUpdateSkill(key, value)}
        badge={asc ? `Asc. ${asc}` : key === "bartering" && typeof currentLevel === "number" && currentLevel > 0 ? `+${Math.round(Math.min(100, currentLevel) * 0.2)}%` : undefined}
        source={
          fieldSource(path) ||
          fieldSource(`skills.${key}`) ||
          (typeof currentLevel === "number" ? fieldSource("skills") : undefined)
        }
        onReset={canReset ? () => onResetField?.(path) : undefined}
        syncedValueLabel={canReset ? String(synced?.value ?? "") : undefined}
        footer={
          xpProgress ? (
            <div className={styles.skillXpBlock}>
              <div className={styles.skillXpMeta}>
                {xpProgress.isAscendedOrMax ? (
                  <>
                    <span>{formatCompactXp(xpProgress.experience)} XP</span>
                    <span>Lv. 100+</span>
                  </>
                ) : (
                  <>
                    <span>{formatCompactXp(xpProgress.xpRemaining)} to Lv. {xpProgress.level + 1}</span>
                    <span>{Math.round(xpProgress.percent)}%</span>
                  </>
                )}
              </div>
              <div
                className={styles.skillXpTrack}
                role="progressbar"
                aria-label={`${label} XP progress`}
                aria-valuenow={Math.round(xpProgress.percent)}
                aria-valuemin={0}
                aria-valuemax={100}
              >
                <div
                  className={styles.skillXpFill}
                  style={{ transform: `scaleX(${Math.max(0, Math.min(1, xpProgress.percent / 100))})` }}
                />
              </div>
            </div>
          ) : undefined
        }
      />
    );
  };

  return (
    <>
      <div className={styles.subHeading}>
        <div>
          <h3>Primary Skilling Levels</h3>
          <p>Gathering, refining, crafting, and bartering skills. Levels above 100 count as ascension.</p>
        </div>
      </div>

      <div className={styles.gridThree}>{SKILL_FIELDS.map(renderSkillCard)}</div>

      <div className={styles.subHeading}>
        <div>
          <h3>Masteries & Special Skills</h3>
          <p>Guild, meditation, and seasonal masteries exempt from market price penalties.</p>
        </div>
      </div>

      <div className={styles.gridFour}>{MASTERY_FIELDS.map(renderSkillCard)}</div>
    </>
  );
}
