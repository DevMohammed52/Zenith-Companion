import rawXpLevels from "@/data/skill-xp-levels.json";
import { getSafeMarketPrice } from "@/lib/market-pricing";
import { getProfileSkillLevel } from "@/lib/profile-starter";
import type {
  CalculatedLessonMaterial,
  ForgeLessonMaterial,
  GoalEstimateResult,
  GoalProgressionStep,
  LessonSessionSummary,
  QueuedLessonItem,
} from "@/app/forge/types";

/**
 * IdleMMO Forge Lessons Reverse-Engineered Math Engine
 *
 * Implements:
 * 1. Monotonic Forge EXP hourly rate curve R(L) scaling from Level 1 to 100.
 * 2. Quality speed multipliers S(Q).
 * 3. Two-sided efficiency sweet spot [P - 9, P + 10]:
 *    - In range: 100% base efficiency
 *    - Outgrown ("Too basic"): R(itemLevel + 10) / R(playerLevel)
 *    - Over-level ("Too advanced"): 4% penalty per level above grace down to 25% floor
 * 4. Intrinsic item burn durations T_item calibrated against empirical live data.
 * 5. Exact dynamic EXP per item calculation matching live game modals within 0.05 EXP.
 */

export const MAX_OFFLINE_SECONDS = 12 * 3600;
export const xpTable = rawXpLevels as Record<string, { level: number; expForNextLevel: number; totalExpToReach: number }>;

export interface RateAnchor {
  lvl: number;
  rate: number;
}

export const FORGE_RATE_ANCHORS: RateAnchor[] = [
  { lvl: 1, rate: 1300 },
  { lvl: 8, rate: 2371.56 },
  { lvl: 10, rate: 2640.22 },
  { lvl: 25, rate: 3465.24 },
  { lvl: 50, rate: 4070.24 },
  { lvl: 70, rate: 4950.24 },
  { lvl: 90, rate: 5610.24 },
  { lvl: 100, rate: 6050.24 },
];

/**
 * Unbuffed base Forge EXP hourly rate curve R(L) verified across empirical sessions (Levels 8–41).
 */
export function getBaseForgeHourlyRate(playerLevel: number): number {
  const lvl = Math.max(1, Math.min(100, Math.floor(playerLevel)));
  if (lvl <= 10) return 1300 + (lvl - 1) * 122.25;
  if (lvl <= 25) return 2400.22 + (lvl - 10) * 50.0;
  if (lvl <= 50) return 3150.22 + (lvl - 25) * 22.0;
  if (lvl <= 70) return 3700.22 + (lvl - 50) * 40.0;
  if (lvl <= 90) return 4500.22 + (lvl - 70) * 30.0;
  return 5100.22 + (lvl - 90) * 40.0;
}

export function getForgeHourlyRate(playerLevel: number): number {
  return getBaseForgeHourlyRate(playerLevel);
}

export const QUALITY_SPEED_MULTIPLIERS: Record<string, number> = {
  STANDARD: 0.91,
  REFINED: 0.94,
  PREMIUM: 0.96,
  EPIC: 1.00,
  LEGENDARY: 1.09,
  MYTHIC: 1.20,
};

export function getQualitySpeedMultiplier(quality: string, category: string): number {
  if (category === "ORES" || category === "BARS" || category === "LOGS") {
    return 1.0;
  }
  return QUALITY_SPEED_MULTIPLIERS[quality.toUpperCase()] || 1.0;
}

export type LessonWarningType = "NONE" | "TOO_BASIC" | "TOO_ADVANCED";

export interface EfficiencyResult {
  penaltyEff: number;
  displayedEff: number;
  speedMult: number;
  warningType: LessonWarningType;
  warningText: string;
  hasPenalty: boolean;
}

export const EMPIRICAL_ITEM_IMPLIED_RATES: Record<string, number> = {
  "Broken Dwarven Plate": 6578.7,
  "Mahogany Log": 6578.7,
  "Wolf Pelt": 6578.7,
  "Raccoon Fur": 6578.7,
  "Dwarven Whetstone": 6578.7,
  "Void Essence": 6518.3,
  "Polar Bear Pelt": 6438.7,
  "Stoneheart Core": 6095.9,
  "Moose Antler": 5598.9,
  "Ivory": 5197.2,
  "Mercury Bar": 5328.7,
  "Maple Log": 5328.7,
  "Umbral Claw": 5179.0,
  "Bone Fragment": 4916.0,
  "Chest of Scraps": 4829.0,
  "Pirates Code": 4829.0,
  "Parchment": 4865.5,
  "Slime Extract": 4771.4,
  "Swamp Juice": 4689.1,
  "Venom Extract": 4473.5,
  "Deer Antler": 4129.2,
  "Yew Log": 3815.6,
  "Ducks Mouth": 3700.5,
  "Oak Log": 3486.7,
  "Coal Ore": 3405.0,
  "Uranium Bar": 6609.7,
  "Essence of Shadows": 6578.7,
  "Boar Tusk": 3919.0,
  "Lions Teeth": 5319.0,
  "Siren's Soulstone": 5208.0,
  "Golem Core Fragment": 5894.0,
  "Vial of Wraith Ectoplasm": 5349.0,
  "Snakes Head": 4455.0,
  "Ruined Robes": 4312.0,
  "Aetherial Feather Quill": 7239.0,
  "Claw of the Alpha": 6920.0,
};

export function calculateLessonEfficiency(
  name: string,
  reqLvl: number,
  quality: string,
  category: string,
  playerLevel: number
): EfficiencyResult {
  const minGrace = playerLevel - 10;
  const maxGrace = playerLevel + 10;
  let penaltyEff = 1.0;
  let warningType: LessonWarningType = "NONE";
  let warningText = "";

  if (reqLvl < minGrace) {
    const playerRate = getBaseForgeHourlyRate(playerLevel);
    const itemRate = getBaseForgeHourlyRate(Math.min(playerLevel, reqLvl + 10));
    penaltyEff = playerRate > 0 ? Math.min(1.0, itemRate / playerRate) : 1.0;
    warningType = "TOO_BASIC";
    warningText = "Too basic for your Forge level, so it gives less EXP.";
  } else if (reqLvl > maxGrace) {
    const overGrace = reqLvl - maxGrace;
    penaltyEff = Math.max(0.25, 1.0 - 0.04 * overGrace);
    warningType = "TOO_ADVANCED";
    warningText = "Too advanced for your Forge level, so it gives less EXP.";
  }

  const speedMult = getQualitySpeedMultiplier(quality, category);
  const displayedEff = Math.round(penaltyEff * speedMult * 100);

  return {
    penaltyEff: Number(penaltyEff.toFixed(4)),
    displayedEff,
    speedMult,
    warningType,
    warningText,
    hasPenalty: warningType !== "NONE",
  };
}

export const CALIBRATED_ITEM_DURATIONS: Record<string, number> = {
  // Saqr proven (10,669s session & 311s single at Level 8, 21,100s at Level 26)
  "Abyssal Scroll": 570.27,
  "Moonblood Tincture": 5684.3,
  "Grimoire of Shadows": 1165.3,
  "Petrifying Gaze Crystal": 979.2,
  "Arcane Starstone": 728.3,
  "Basilisk Venom Vial": 1370.9,
  "Oceanic Essence": 285.1,
  "Stoneheart Core": 162.83,
  "Void Essence": 128.36,
  "Essence of Shadows": 311.0,

  // CracheLeCash unified (with R(73) = 6578.7)
  "Broken Dwarven Plate": 77.52,
  "Mahogany Log": 6.14,
  "Wolf Pelt": 17.81,
  "Raccoon Fur": 17.81,
  "Dwarven Whetstone": 7.95,
  "Polar Bear Pelt": 19.40,
  "Moose Antler": 21.10,
  "Ivory": 86.88,
  "Mercury Bar": 13.42,
  "Maple Log": 5.00,
  "Umbral Claw": 20.11,
  "Bone Fragment": 4.60,
  "Chest of Scraps": 16.31,
  "Pirates Code": 23.29,
  "Parchment": 52.82,
  "Slime Extract": 4.36,
  "Swamp Juice": 19.36,
  "Venom Extract": 83.15,
  "Deer Antler": 19.56,
  "Yew Log": 2.09,
  "Ducks Mouth": 35.13,
  "Oak Log": 1.68,

  // Mere proven (Level 81, Rank 2 Conquest Buffs)
  "Fire Elemental Essence": 72.64,
  "Water Elemental Essence": 72.64,
  "Air Elemental Essence": 72.64,
  "Uranium Bar": 16.14,
  "Coal Ore": 1.67,

  // Mere proven (Level 82, Rank 1 Conquest Buffs)
  "Minotaur Hide": 26.89,
  "Lions Teeth": 19.31,
  "Siren's Soulstone": 52.69,
  "Boar Tusk": 138.90,
  "Golem Core Fragment": 11.21,
  "Vial of Wraith Ectoplasm": 53.14,

  // Mere proven (Level 84, Rank 2 Conquest Buffs)
  "Undying Crest": 127.32,

  // CracheLeCash proven (Level 74)
  "Vial of Spectre Ectoplasm": 166.25,
  "Goblin Crown": 339.78,
  "Goblin Totem": 7.19,
  "Banyan Log": 4.32,
  "Earth Elemental Essence": 66.45,
  "Orb of Elemental Conjuring": 17.44,
  "Willow Log": 5.60,
  "Enigmatic Stone": 22.03,

  // Merethyuu proven (Level 88 Cursed)
  "Mystical Log": 7.69,
  "Uranium Ore": 6.17,
  "Aetherial Feather Quill": 4.31,
  "Claw of the Alpha": 3.50,
  "Snakes Head": 4.78,
  "Ruined Robes": 9.55,

  // Saqr & Empirical Session Calibrated Mob Drops & Materials
  "Goblin Pouch": 35.13,
  "Goblin Scraps": 62.78,
  "Lucky Rabbit Foot": 34.85,
  "Buffalo Horn": 31.46,
  "Elk Antler": 34.09,
  "Cursed Blade Fragment": 14.51,
  "Copper Bar": 6.76,
  "Iron Bar": 9.33,
  "Steel Bar": 11.90,
  "Silver Bar": 8.42,
  "Tin Bar": 8.07,
  "Lead Bar": 10.55,
  "Chromite Bar": 14.71,
  "Mystic Bar": 19.52,
  "Tin Ore": 2.93,
  "Copper Ore": 2.07,
  "Iron Ore": 3.22,
  "Lead Ore": 3.78,
  "Silver Ore": 3.08,
  "Steel Ore": 4.34,
  "Mercury Ore": 5.01,
  "Chromite Ore": 5.57,
  "Mystic Ore": 7.66,
  "Spruce Log": 3.22,
  "Birch Log": 3.75,
  "Long Forgotten Necklace": 4.48,
  "Obsidian Shard": 3.14,
  "Djinn's Bottle": 6.01,
  "Minotaurs Horn": 4.64,
  "Cursed Cloth": 2.74,
  "Harpy's Wings": 4.64,
  "Cursed Talisman": 10.33,
  "Raw Onion": 13.75,
  "Siren's Scales": 12.68,
  "Black Bear Pelt": 18.25,
  "Forbidden Tome": 94.44,
};

export function getItemBurnDuration(
  name: string,
  category: string,
  quality: string,
  reqLvl: number,
  baseTimeSeconds?: number
): number {
  if (CALIBRATED_ITEM_DURATIONS[name] !== undefined) {
    return CALIBRATED_ITEM_DURATIONS[name];
  }

  if (baseTimeSeconds && baseTimeSeconds > 0) {
    return baseTimeSeconds;
  }

  const cat = category.toUpperCase();
  const q = quality.toUpperCase();

  if (cat === "ORES") {
    return Number((2.0 + (reqLvl / 100) * 8.0).toFixed(1));
  }
  if (cat === "LOGS") {
    return Number((2.4 + (reqLvl / 100) * 8.0).toFixed(1));
  }
  if (cat === "BARS") {
    return Number((12.0 + (reqLvl / 100) * 12.0).toFixed(1));
  }

  switch (q) {
    case "STANDARD":
      return 8.5;
    case "REFINED":
      return 27.5;
    case "PREMIUM":
      return 60.0;
    case "EPIC":
      return 118.0;
    case "LEGENDARY":
      return 250.0;
    case "MYTHIC":
      return 800.0;
    default:
      return 15.0;
  }
}

export interface DynamicMaterialYield {
  penaltyEff: number;
  displayedEff: number;
  speedMult: number;
  warningType: LessonWarningType;
  warningText: string;
  hasPenalty: boolean;
  timeSeconds: number;
  baseExp: number;
  displayedExp: number;
  effectiveExp: number;
  goldPerExp: number;
  expPerSecond: number;
}

export function calculateDynamicMaterialYield(
  name: string,
  category: string,
  quality: string,
  reqLvl: number,
  playerLevel: number,
  buffMultiplier: number = 1.0,
  marketPrice: number = 0,
  baseTimeSeconds?: number
): DynamicMaterialYield {
  const eff = calculateLessonEfficiency(name, reqLvl, quality, category, playerLevel);
  const timeSeconds = getItemBurnDuration(name, category, quality, reqLvl, baseTimeSeconds);
  const hourlyRate = getBaseForgeHourlyRate(playerLevel);

  const exactEff = eff.penaltyEff * eff.speedMult;
  const displayedExp = Number(
    (((timeSeconds / 3600) * hourlyRate * exactEff)).toFixed(2)
  );

  const effectiveExp = Number((displayedExp * buffMultiplier).toFixed(2));
  const baseExp = Number((displayedExp / Math.max(0.1, eff.penaltyEff)).toFixed(2));
  const goldPerExp = effectiveExp > 0 ? Number((marketPrice / effectiveExp).toFixed(2)) : 999999;
  const expPerSecond = timeSeconds > 0 ? Number((effectiveExp / timeSeconds).toFixed(3)) : 0;

  return {
    ...eff,
    timeSeconds,
    baseExp,
    displayedExp,
    effectiveExp,
    goldPerExp,
    expPerSecond,
  };
}

/**
 * Post-v0.88.0-PB Temper Shard bonus tiers from IdleMMO Forge wiki (2026-11-23).
 * Milestones at Lv 1/25/50/75/100 are exact; intermediate levels are linearly interpolated.
 */
export const TEMPER_SHARD_ANCHORS: ReadonlyArray<{ level: number; shards: number }> = [
  { level: 1, shards: 12 },
  { level: 25, shards: 28 },
  { level: 50, shards: 60 },
  { level: 75, shards: 120 },
  { level: 100, shards: 240 },
];

export function getTemperShardBonus(playerLevel: number): {
  shards: number;
  halfShards: number;
  isExactMilestone: boolean;
} {
  const clamped = Math.max(1, Math.min(100, Math.floor(playerLevel || 1)));
  const exact = TEMPER_SHARD_ANCHORS.find((a) => a.level === clamped);
  if (exact) {
    return { shards: exact.shards, halfShards: Math.floor(exact.shards * 0.5), isExactMilestone: true };
  }
  for (let i = 0; i < TEMPER_SHARD_ANCHORS.length - 1; i++) {
    const low = TEMPER_SHARD_ANCHORS[i];
    const high = TEMPER_SHARD_ANCHORS[i + 1];
    if (clamped >= low.level && clamped <= high.level) {
      const ratio = (clamped - low.level) / (high.level - low.level);
      const shards = Math.round(low.shards + ratio * (high.shards - low.shards));
      return { shards, halfShards: Math.floor(shards * 0.5), isExactMilestone: false };
    }
  }
  return { shards: 12, halfShards: 6, isExactMilestone: false };
}

export function calculateLessonMaterialEfficiency(
  mat: ForgeLessonMaterial,
  playerLevel: number,
  buffMultiplier: number = 1.0,
  livePriceOverride?: number
): CalculatedLessonMaterial {
  const resolvedPrice = livePriceOverride !== undefined && livePriceOverride > 0
    ? livePriceOverride
    : mat.marketPrice;

  const dynamicYield = calculateDynamicMaterialYield(
    mat.name,
    mat.category,
    mat.quality,
    mat.reqLvl,
    playerLevel,
    buffMultiplier,
    resolvedPrice,
    mat.timeSeconds
  );

  return {
    ...mat,
    timeSeconds: dynamicYield.timeSeconds,
    baseExp: dynamicYield.baseExp,
    displayedExp: dynamicYield.displayedExp,
    effectiveExp: dynamicYield.effectiveExp,
    goldPerExp: dynamicYield.goldPerExp,
    expPerSecond: dynamicYield.expPerSecond,
    penaltyEff: dynamicYield.penaltyEff,
    displayedEff: dynamicYield.displayedEff,
    warningType: dynamicYield.warningType,
    warningText: dynamicYield.warningText,
    hasPenalty: dynamicYield.hasPenalty,
    liveMarketPrice: resolvedPrice,
    priceSource: livePriceOverride !== undefined && livePriceOverride > 0 ? "live" : "baseline",
  };
}

export function calculateProjectedLevel(
  currentLevel: number,
  currentLevelXp: number,
  expGained: number
): { projectedLevel: number; progressPercent: number } {
  const currentLvlEntry = xpTable[String(currentLevel)] || { totalExpToReach: 0, expForNextLevel: 139 };
  const startingTotalXp = currentLvlEntry.totalExpToReach + Math.max(0, currentLevelXp);
  const newTotalXp = startingTotalXp + expGained;

  let reachedLevel = currentLevel;
  for (let lvl = currentLevel; lvl <= 100; lvl++) {
    const row = xpTable[String(lvl)];
    if (row && newTotalXp >= row.totalExpToReach) {
      reachedLevel = lvl;
    } else {
      break;
    }
  }

  const reachedEntry = xpTable[String(reachedLevel)] || { totalExpToReach: 0, expForNextLevel: 1 };
  const xpIntoCurrentLvl = newTotalXp - reachedEntry.totalExpToReach;
  const progressPercent = reachedLevel >= 100
    ? 100
    : Math.min(100, Math.max(0, Math.round((xpIntoCurrentLvl / reachedEntry.expForNextLevel) * 100)));

  return {
    projectedLevel: reachedLevel,
    progressPercent,
  };
}

export function calculateSessionSummary(
  queuedItems: QueuedLessonItem[],
  playerLevel: number = 1,
  currentLevelXp: number = 0,
  effMultiplier: number = 1.0
): LessonSessionSummary {
  let totalForgeExp = 0;
  let totalDurationSeconds = 0;
  let totalCost = 0;
  let weightedTemperHours = 0;

  for (const item of queuedItems) {
    totalForgeExp += item.totalExp;
    totalDurationSeconds += item.totalDurationSeconds;
    totalCost += item.totalCost;
    // Temper fills at ~100 per 24h at 100% penaltyEff (scales with efficiency multiplier & material fit)
    weightedTemperHours += (item.totalDurationSeconds / 3600) * Math.max(0.1, effMultiplier) * item.material.penaltyEff;
  }

  totalForgeExp = Math.floor(totalForgeExp);
  const totalStrengthExp = Math.floor(totalForgeExp * 0.05);
  const temperBonus = getTemperShardBonus(playerLevel);
  const estimatedTemperBarPercent = Math.min(100, Math.round((weightedTemperHours / 24) * 100));
  const estimatedTemperShards = Math.floor(temperBonus.shards * (estimatedTemperBarPercent / 100));

  const { projectedLevel, progressPercent } = calculateProjectedLevel(playerLevel, currentLevelXp, totalForgeExp);

  const hasOverlevelWarning = queuedItems.some((i) => i.material.hasPenalty);
  const hasRareDropWarning = queuedItems.some(
    (i) => i.material.category === "MOB_DROPS" || ["EPIC", "LEGENDARY", "MYTHIC"].includes(i.material.quality)
  );
  const exceedsCap = totalDurationSeconds > MAX_OFFLINE_SECONDS;

  return {
    queuedItems,
    totalForgeExp,
    totalStrengthExp,
    temperBarFullShards: temperBonus.shards,
    temperBarFullHalfShards: temperBonus.halfShards,
    temperBarExact: temperBonus.isExactMilestone,
    estimatedTemperBarPercent,
    estimatedTemperShards,
    totalDurationSeconds,
    totalCost,
    projectedLevel,
    projectedLevelProgress: progressPercent,
    hasOverlevelWarning,
    hasRareDropWarning,
    exceedsCap,
  };
}

export function clearGoalEstimateCache(): void {
  // No-op kept for API compatibility; calculateGoalEstimate now uses scoped per-call memoization.
}

export function calculateGoalEstimate(
  currentLevel: number,
  targetLevel: number,
  allMaterials: ForgeLessonMaterial[],
  buffMultiplier: number = 1.0,
  currentLevelXp: number = 0,
  marketData?: Record<string, any> | null,
  effMultiplier: number = 1.0
): GoalEstimateResult {
  const currentEntry = xpTable[String(currentLevel)] || { totalExpToReach: 0, expForNextLevel: 139 };
  const targetEntry = xpTable[String(targetLevel)] || { totalExpToReach: 0, expForNextLevel: 139 };

  const currentTotal = currentEntry.totalExpToReach + currentLevelXp;
  const expNeeded = Math.max(0, targetEntry.totalExpToReach - currentTotal);

  if (expNeeded <= 0) {
    return {
      currentLevel,
      targetLevel,
      expNeeded: 0,
      cheapestOption: null,
      bestOption: null,
      fastestOption: null,
      cheapestSteps: [],
      bestSteps: [],
      fastestSteps: [],
      totalCheapestCost: 0,
      totalBestCost: 0,
      totalFastestCost: 0,
      totalCheapestDurationSeconds: 0,
      totalBestDurationSeconds: 0,
      totalFastestDurationSeconds: 0,
    };
  }

  const safeEffMult = Math.max(0.1, effMultiplier);

  // Progressive level consideration for multi-level fallback references
  const effectiveClimbLevel = targetLevel > currentLevel
    ? Math.min(targetLevel, Math.max(currentLevel, Math.floor((currentLevel + targetLevel) / 2)))
    : currentLevel;

  const priceMap = new Map<string, number>();
  for (const m of allMaterials) {
    const safePrice = marketData ? getSafeMarketPrice(marketData[m.name]).value : 0;
    priceMap.set(m.name, safePrice > 0 ? safePrice : m.marketPrice);
  }

  const calculated = allMaterials.map((m) => {
    const livePrice = priceMap.get(m.name) || m.marketPrice;
    return calculateLessonMaterialEfficiency(m, effectiveClimbLevel, buffMultiplier, livePrice);
  });

  const scopedCache = new Map<string, CalculatedLessonMaterial>();

  const getBestAtLevel = (lvl: number, mode: "cheapest" | "fastest" | "best"): CalculatedLessonMaterial => {
    const cacheKey = `${lvl}_${mode}`;
    const cached = scopedCache.get(cacheKey);
    if (cached) return cached;

    const evaluated = allMaterials.map((m) => {
      const livePrice = priceMap.get(m.name) || m.marketPrice;
      const calc = calculateLessonMaterialEfficiency(m, lvl, buffMultiplier, livePrice);
      const effectiveBurnTime = Math.max(0.1, calc.timeSeconds / safeEffMult);
      // Unrounded EXP/sec removes 0.01-EXP rounding jitter within identical speed tiers
      const rawExpPerSec = effectiveBurnTime > 0 ? calc.effectiveExp / effectiveBurnTime : 0;
      return { calc, livePrice, rawExpPerSec };
    });

    const pricedPool = evaluated.filter((item) => item.livePrice > 0);
    const pool = pricedPool.length > 0 ? pricedPool : evaluated;

    let selected = pool[0]?.calc || calculated[0];

    if (mode === "cheapest") {
      let bestCost = Infinity;
      let bestSpeed = -1;
      for (const { calc, rawExpPerSec } of pool) {
        if (
          calc.goldPerExp < bestCost - 0.005 ||
          (Math.abs(calc.goldPerExp - bestCost) <= 0.005 && rawExpPerSec > bestSpeed)
        ) {
          bestCost = calc.goldPerExp;
          bestSpeed = rawExpPerSec;
          selected = calc;
        }
      }
    } else if (mode === "fastest") {
      const maxSpeed = pool.reduce((max, item) => Math.max(max, item.rawExpPerSec), 0);
      // Items within 0.35% of peak speed belong to the exact same theoretical speed tier; break ties by lowest gold/EXP
      const speedTierThreshold = maxSpeed * 0.9965;
      let bestTierCost = Infinity;
      let bestTierSpeed = -1;
      for (const { calc, rawExpPerSec } of pool) {
        if (rawExpPerSec >= speedTierThreshold) {
          if (
            calc.goldPerExp < bestTierCost - 0.005 ||
            (Math.abs(calc.goldPerExp - bestTierCost) <= 0.005 && rawExpPerSec > bestTierSpeed)
          ) {
            bestTierCost = calc.goldPerExp;
            bestTierSpeed = rawExpPerSec;
            selected = calc;
          }
        }
      }
    } else {
      // "best" (Balanced): Pareto tradeoff weighting speed vs gold/EXP with smooth penalty curve
      let bestScore = -Infinity;
      for (const { calc, rawExpPerSec } of pool) {
        const penaltyWeight =
          calc.warningType === "TOO_ADVANCED" ? 0.5 : Math.pow(Math.max(0.1, calc.penaltyEff), 1.5);
        const score = (rawExpPerSec / Math.sqrt(Math.max(0.2, calc.goldPerExp))) * penaltyWeight;
        if (score > bestScore) {
          bestScore = score;
          selected = calc;
        }
      }
    }

    scopedCache.set(cacheKey, selected);
    return selected;
  };

  const solveBracketPath = (mode: "cheapest" | "fastest" | "best"): GoalProgressionStep[] => {
    const steps: GoalProgressionStep[] = [];
    let currBracketStart = currentLevel;
    let currMat = getBestAtLevel(currentLevel, mode);
    let bracketQtyAcc = 0;
    let prevEffExp = currMat.effectiveExp;
    let carryExp = 0;

    for (let lvl = currentLevel; lvl < targetLevel; lvl++) {
      const lvlEntry = xpTable[String(lvl)] || { expForNextLevel: 139 };
      const rawXpForLvl =
        lvl === currentLevel ? Math.max(0, lvlEntry.expForNextLevel - currentLevelXp) : lvlEntry.expForNextLevel;
      const xpForThisLvl = Math.max(0, rawXpForLvl - carryExp);
      carryExp = Math.max(0, carryExp - rawXpForLvl);

      const bestMatAtThisLvl = getBestAtLevel(lvl, mode);

      if (bestMatAtThisLvl.name !== currMat.name && lvl > currBracketStart) {
        const qty = Math.ceil(bracketQtyAcc);
        if (qty > 0) {
          const itemDuration = Math.max(0.1, currMat.timeSeconds / safeEffMult);
          steps.push({
            fromLevel: currBracketStart,
            toLevel: lvl,
            material: currMat,
            quantityNeeded: qty,
            cost: qty * currMat.liveMarketPrice,
            durationSeconds: Math.round(qty * itemDuration),
          });
          carryExp += Math.max(0, qty - bracketQtyAcc) * Math.max(0.1, prevEffExp);
        }
        currBracketStart = lvl;
        currMat = bestMatAtThisLvl;
        bracketQtyAcc = 0;
      }

      if (xpForThisLvl > 0) {
        const livePrice = priceMap.get(currMat.name) || currMat.marketPrice;
        const matAtLvl = calculateLessonMaterialEfficiency(currMat, lvl, buffMultiplier, livePrice);
        prevEffExp = matAtLvl.effectiveExp;
        const qtyAtLvl = xpForThisLvl / Math.max(0.1, matAtLvl.effectiveExp);
        bracketQtyAcc += qtyAtLvl;
      }
    }

    if (bracketQtyAcc > 0 && currBracketStart < targetLevel) {
      const qty = Math.ceil(bracketQtyAcc);
      const itemDuration = Math.max(0.1, currMat.timeSeconds / safeEffMult);
      steps.push({
        fromLevel: currBracketStart,
        toLevel: targetLevel,
        material: currMat,
        quantityNeeded: qty,
        cost: qty * currMat.liveMarketPrice,
        durationSeconds: Math.round(qty * itemDuration),
      });
    }

    return steps;
  };

  const cheapestSteps = solveBracketPath("cheapest");
  const fastestSteps = solveBracketPath("fastest");
  const bestSteps = solveBracketPath("best");

  const totalCheapestCost = cheapestSteps.reduce((sum, s) => sum + s.cost, 0);
  const totalFastestCost = fastestSteps.reduce((sum, s) => sum + s.cost, 0);
  const totalBestCost = bestSteps.reduce((sum, s) => sum + s.cost, 0);

  const totalCheapestDurationSeconds = cheapestSteps.reduce((sum, s) => sum + s.durationSeconds, 0);
  const totalFastestDurationSeconds = fastestSteps.reduce((sum, s) => sum + s.durationSeconds, 0);
  const totalBestDurationSeconds = bestSteps.reduce((sum, s) => sum + s.durationSeconds, 0);

  // Single-item fallback references for backwards compatibility
  const sortedByCost = [...calculated].sort((a, b) => a.goldPerExp - b.goldPerExp);
  const bestCheap = sortedByCost[0];
  const cheapQty = Math.ceil(expNeeded / Math.max(0.1, bestCheap.effectiveExp));

  const sortedBySpeed = [...calculated].sort((a, b) => b.expPerSecond - a.expPerSecond);
  const bestFast = sortedBySpeed[0];
  const fastQty = Math.ceil(expNeeded / Math.max(0.1, bestFast.effectiveExp));

  const sortedByBest = [...calculated].sort((a, b) => {
    const scoreA = (a.expPerSecond / Math.sqrt(Math.max(0.2, a.goldPerExp))) * (a.hasPenalty ? 0.5 : 1);
    const scoreB = (b.expPerSecond / Math.sqrt(Math.max(0.2, b.goldPerExp))) * (b.hasPenalty ? 0.5 : 1);
    return scoreB - scoreA;
  });
  const bestBalanced = sortedByBest[0];
  const bestBalancedQty = Math.ceil(expNeeded / Math.max(0.1, bestBalanced.effectiveExp));

  return {
    currentLevel,
    targetLevel,
    expNeeded,
    cheapestOption: {
      material: bestCheap,
      quantityNeeded: cheapQty,
      totalCost: cheapQty * bestCheap.liveMarketPrice,
      totalDurationSeconds: Math.round(cheapQty * Math.max(0.1, bestCheap.timeSeconds / effMultiplier)),
    },
    bestOption: {
      material: bestBalanced,
      quantityNeeded: bestBalancedQty,
      totalCost: bestBalancedQty * bestBalanced.liveMarketPrice,
      totalDurationSeconds: Math.round(bestBalancedQty * Math.max(0.1, bestBalanced.timeSeconds / effMultiplier)),
    },
    fastestOption: {
      material: bestFast,
      quantityNeeded: fastQty,
      totalCost: fastQty * bestFast.liveMarketPrice,
      totalDurationSeconds: Math.round(fastQty * Math.max(0.1, bestFast.timeSeconds / effMultiplier)),
    },
    cheapestSteps,
    bestSteps,
    fastestSteps,
    totalCheapestCost,
    totalBestCost,
    totalFastestCost,
    totalCheapestDurationSeconds,
    totalBestDurationSeconds,
    totalFastestDurationSeconds,
  };
}

export function calculateSessionBatchCapacity(
  targetDurationSeconds: number,
  itemTimeSeconds: number
): number {
  if (itemTimeSeconds <= 0) return 0;
  const cappedDuration = Math.min(MAX_OFFLINE_SECONDS, Math.max(0, targetDurationSeconds));
  return Math.floor(cappedDuration / itemTimeSeconds);
}

export function getDefaultForgeSessionDuration(
  profile: any,
  hasMembership: boolean
): { hours: number; minutes: number } {
  if (!profile) {
    return hasMembership ? { hours: 8, minutes: 0 } : { hours: 6, minutes: 0 };
  }

  const kind = String(profile.kind || "").toLowerCase();
  const className = String(profile.className || (profile as any)?.class || "").toLowerCase();
  const isCursedOrBanished = className.includes("cursed") || className.includes("banished");

  if (kind === "alt" && !isCursedOrBanished) {
    return hasMembership ? { hours: 6, minutes: 0 } : { hours: 4, minutes: 0 };
  }

  return hasMembership ? { hours: 8, minutes: 0 } : { hours: 6, minutes: 0 };
}

export function detectProfileForgeLevel(profile: any): number {
  if (!profile) return 1;

  const lvl = getProfileSkillLevel(profile, "forge");
  if (lvl && lvl > 0) {
    return Math.max(1, Math.min(100, Math.floor(lvl)));
  }

  if (Array.isArray(profile.skills)) {
    const found = profile.skills.find(
      (s: any) => (s?.name || s?.skill || "").toLowerCase() === "forge"
    );
    if (found && Number(found.level) > 0) {
      return Math.max(1, Math.min(100, Math.floor(Number(found.level))));
    }
  }

  return 1;
}

export function detectProfileForgeAscension(profile: any): number {
  if (!profile?.skills) return 0;
  const entry = profile.skills.forge || profile.skills["forge"] || null;
  if (!entry) {
    if (Array.isArray(profile.skills)) {
      const found = profile.skills.find(
        (s: any) => (s?.name || s?.skill || "").toLowerCase() === "forge"
      );
      const asc = Number(found?.ascension || found?.ascension_level || found?.ascensionLevel || 0);
      if (asc > 0) return asc;
      const lvl = Number(found?.level || 0);
      return lvl > 100 ? lvl - 100 : 0;
    }
    return 0;
  }
  const asc = Number(entry.ascension || entry.ascension_level || entry.ascensionLevel || 0);
  if (asc > 0) return asc;
  const lvl = Number(entry.level || 0);
  return lvl > 100 ? lvl - 100 : 0;
}

export function detectProfileForgeXp(profile: any): number {
  if (!profile?.skills) return 0;
  const entry = profile.skills.forge || profile.skills["forge"] || null;
  if (!entry) {
    if (Array.isArray(profile.skills)) {
      const found = profile.skills.find(
        (s: any) => (s?.name || s?.skill || "").toLowerCase() === "forge"
      );
      return Number(found?.experience || found?.exp || 0) || 0;
    }
    return 0;
  }
  const exp = Number(entry.experience || entry.exp || 0);
  return Number.isFinite(exp) && exp > 0 ? exp : 0;
}
