"use client";

import React from "react";
import { getProfileSkillInputLevel, type CharacterProfile, type ProfileFieldSource } from "@/lib/profiles";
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

export interface ProfileSkillsSectionProps {
  skills: CharacterProfile["skills"] | undefined;
  getSkillInputLevel?: (skillKey: string) => number | "";
  onUpdateSkill: (skillKey: string, levelValue: number | "") => void;
  fieldSource: (path: string) => ProfileFieldSource | undefined;
}

export function ProfileSkillsSection({
  skills,
  getSkillInputLevel: customGetLevel,
  onUpdateSkill,
  fieldSource,
}: ProfileSkillsSectionProps) {
  const resolveLevel = (key: string) => {
    if (customGetLevel) return customGetLevel(key);
    return getProfileSkillInputLevel(skills, key);
  };

  return (
    <>
      <div className={styles.subHeading}>
        <div>
          <h3>Primary Skilling Levels</h3>
          <p>Gathering, refining, and crafting skills. Levels above 100 count as ascension.</p>
        </div>
      </div>

      <div className={styles.gridFour}>
        {SKILL_FIELDS.map(([key, label]) => {
          const currentLevel = resolveLevel(key);
          const asc = typeof currentLevel === "number" && currentLevel > 100 ? currentLevel - 100 : 0;
          return (
            <ProfileNumberField
              key={key}
              label={label}
              value={currentLevel}
              min={1}
              max={600}
              onChange={(value) => onUpdateSkill(key, value)}
              badge={asc ? `Asc. ${asc}` : undefined}
              source={
                fieldSource(`skills.${key}.level`) ||
                fieldSource(`skills.${key}`) ||
                (typeof currentLevel === "number" ? fieldSource("skills") : undefined)
              }
            />
          );
        })}
      </div>

      <div className={styles.subHeading}>
        <div>
          <h3>Masteries & Special Skills</h3>
          <p>Guild, meditation, and seasonal masteries exempt from market price penalties.</p>
        </div>
      </div>

      <div className={styles.gridFour}>
        {MASTERY_FIELDS.map(([key, label]) => {
          const currentLevel = resolveLevel(key);
          const asc = typeof currentLevel === "number" && currentLevel > 100 ? currentLevel - 100 : 0;
          return (
            <ProfileNumberField
              key={key}
              label={label}
              value={currentLevel}
              min={1}
              max={600}
              onChange={(value) => onUpdateSkill(key, value)}
              badge={asc ? `Asc. ${asc}` : undefined}
              source={
                fieldSource(`skills.${key}.level`) ||
                fieldSource(`skills.${key}`) ||
                (typeof currentLevel === "number" ? fieldSource("skills") : undefined)
              }
            />
          );
        })}
      </div>
    </>
  );
}
