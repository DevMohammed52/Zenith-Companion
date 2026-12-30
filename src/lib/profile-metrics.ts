import type { IconConcept } from "@/lib/icons";
import type { MetricDeltaEntry } from "@/lib/profile-sync-model";

export type MetricGroupKey = "skilling" | "combat" | "economy" | "guild" | "other";
export type MetricUnit = "duration" | "gold" | "shards" | "xp" | "count";

export const METRIC_GROUP_LABELS: Record<MetricGroupKey, string> = {
  skilling: "Skilling",
  combat: "Combat",
  economy: "Economy",
  guild: "Guild",
  other: "Other",
};

const SKILLING_CATEGORIES = new Set([
  "woodcutting",
  "mining",
  "fishing",
  "cooking",
  "smelting",
  "alchemy",
  "forge",
  "forge_lessons",
  "construction",
  "meditation",
  "slayer",
]);

const COMBAT_CATEGORIES = new Set([
  "battle",
  "hunt",
  "dungeon",
  "world_boss",
  "pet_battle",
  "party_slayer",
  "radiant_quest",
  "campaign",
  "travel",
  "league",
]);

const ECONOMY_CATEGORIES = new Set([
  "market",
  "direct_trade",
  "shrine",
  "village",
]);

const GUILD_CATEGORIES = new Set([
  "guild_raid",
  "guild_challenge",
  "guild_stockpile",
  "tavern",
]);

const SKILL_CATEGORY_ICONS: Record<string, IconConcept> = {
  woodcutting: "skillWoodcutting",
  mining: "skillMining",
  fishing: "skillFishing",
  cooking: "skillCooking",
  smelting: "skillSmelting",
  alchemy: "alchemy",
  forge: "forge",
  forge_lessons: "forgeLessons",
  construction: "skillConstruction",
  meditation: "skillMeditation",
  "shadow-mastery": "weatherMagicStorm",
  "yule-mastery": "weatherSnow",
  "lunar-mastery": "magic",
  "springtide-mastery": "forest",
};

const CATEGORY_LABELS: Record<string, string> = {
  battle: "Battle",
  hunt: "Hunting",
  dungeon: "Dungeons",
  world_boss: "World Bosses",
  pet_battle: "Pet Battles",
  party_slayer: "Party Slayer",
  radiant_quest: "Radiant Quests",
  campaign: "Campaigns",
  travel: "Travel",
  league: "Leagues",
  market: "Player Market",
  direct_trade: "Direct Trades",
  shrine: "Shrine",
  forge_lessons: "Forge Lessons",
  village: "Village",
  guild_raid: "Guild Raids",
  guild_challenge: "Guild Challenges",
  guild_stockpile: "Guild Stockpile",
  tavern: "Tavern",
  "shadow-mastery": "Shadow Mastery",
  "yule-mastery": "Yule Mastery",
  "lunar-mastery": "Lunar Mastery",
  "springtide-mastery": "Springtide Mastery",
};

const METRIC_LABELS: Record<string, string> = {
  items_gathered: "Items / actions",
  items_consumed: "Items consumed",
  token_contribution: "Tokens donated",
  total_experience: "XP earned",
  total_time: "Time logged",
  enemies_killed: "Enemies killed",
  enemies_slain: "Enemies slain",
  times_defeated: "Times defeated",
  food_used: "Food eaten",
  times_performed: "Runs completed",
  enemies_found: "Enemies found",
  bonus_enemies: "Bonus enemies",
  times_completed: "Completed",
  gold_spent: "Gold spent",
  gold_contribution: "Gold donated",
  teleportation_cost: "Teleport cost",
  times_teleported: "Teleports",
  items_sold: "Items sold",
  items_purchased: "Items bought",
  orders_fulfilled: "Orders filled",
  rewards_redeemed: "Rewards claimed",
  community_goal_contributions: "Community goals",
  participated: "Joined",
  contributions: "Contributions",
  comments_created: "Comments posted",
  experience_contribution: "League XP",
  winnable_leagues: "Winnable leagues",
  total_shards_won: "Shards won",
  shards_obtained: "Shards earned",
  clicks_made: "Clicks",
  buildings_made: "Built",
  buildings_upgraded: "Upgraded",
  buildings_demolished: "Demolished",
  buildings_repaired: "Repaired",
  completions: "Completed",
};

const GOLD_METRICS = new Set(["gold_spent", "gold_contribution", "teleportation_cost"]);
const SHARD_METRICS = new Set(["total_shards_won", "shards_obtained"]);

export function classifyMetricGroup(category: string): MetricGroupKey {
  const key = category.toLowerCase();
  if (SKILLING_CATEGORIES.has(key) || key.endsWith("-mastery") || key.endsWith("_mastery")) {
    return "skilling";
  }
  if (COMBAT_CATEGORIES.has(key)) return "combat";
  if (ECONOMY_CATEGORIES.has(key)) return "economy";
  if (GUILD_CATEGORIES.has(key)) return "guild";
  return "other";
}

export function getMetricUnit(category: string, metric: string): MetricUnit {
  const m = metric.toLowerCase();
  if (m === "total_time" || m.endsWith("_time_ms")) return "duration";
  if (GOLD_METRICS.has(m) || m.startsWith("gold_")) return "gold";
  if (SHARD_METRICS.has(m) || m.includes("shard")) return "shards";
  if (m.includes("experience") || m.endsWith("_xp")) return "xp";
  void category;
  return "count";
}

export function humanizeMetricCategory(raw: string): string {
  const key = raw.toLowerCase();
  if (CATEGORY_LABELS[key]) return CATEGORY_LABELS[key];
  return raw
    .replace(/[_-]+/g, " ")
    .replace(/\b\w/g, (ch) => ch.toUpperCase());
}

export function humanizeMetricName(raw: string): string {
  const key = raw.toLowerCase();
  if (METRIC_LABELS[key]) return METRIC_LABELS[key];
  return raw
    .replace(/[_-]+/g, " ")
    .replace(/\b\w/g, (ch) => ch.toUpperCase());
}

export function getSkillMetricIcon(category: string): IconConcept {
  return SKILL_CATEGORY_ICONS[category.toLowerCase()] || "barChart";
}

export function formatMetricDuration(ms: number): string {
  if (!Number.isFinite(ms) || ms <= 0) return "0m";
  const totalSeconds = Math.round(ms / 1000);
  if (totalSeconds < 60) return `${totalSeconds}s`;

  const totalMinutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;
  if (totalMinutes < 60) {
    return seconds > 0 ? `${totalMinutes}m ${seconds}s` : `${totalMinutes}m`;
  }

  const totalHours = Math.floor(totalMinutes / 60);
  const minutes = totalMinutes % 60;
  if (totalHours < 48) {
    return minutes > 0 ? `${totalHours}h ${minutes}m` : `${totalHours}h`;
  }

  const days = Math.floor(totalHours / 24);
  const hours = totalHours % 24;
  return hours > 0 ? `${days.toLocaleString()}d ${hours}h` : `${days.toLocaleString()}d`;
}

export function formatCompactMetric(value: number): string {
  const abs = Math.abs(value);
  const sign = value < 0 ? "-" : "";
  if (abs >= 1_000_000_000) return `${sign}${(abs / 1_000_000_000).toFixed(2)}B`;
  if (abs >= 1_000_000) return `${sign}${(abs / 1_000_000).toFixed(abs >= 100_000_000 ? 1 : 2)}M`;
  if (abs >= 100_000) return `${sign}${(abs / 1_000).toFixed(1)}K`;
  return Math.round(value).toLocaleString();
}

export function formatMetricValue(value: number, unit: MetricUnit): string {
  if (unit === "duration") return formatMetricDuration(value);
  return formatCompactMetric(value);
}

export function formatMetricExact(value: number, unit: MetricUnit): string {
  if (unit === "duration") return `${formatMetricDuration(value)} (${Math.round(value).toLocaleString()} ms)`;
  if (unit === "gold") return `${Math.round(value).toLocaleString()} gold`;
  if (unit === "shards") return `${Math.round(value).toLocaleString()} shards`;
  if (unit === "xp") return `${Math.round(value).toLocaleString()} XP`;
  return Math.round(value).toLocaleString();
}

export type SkillingMetricRow = {
  category: string;
  label: string;
  icon: IconConcept;
  items: number;
  itemsDelta: number;
  xp: number;
  xpDelta: number;
  timeMs: number;
  timeDeltaMs: number;
  timeSharePct: number;
  hasDelta: boolean;
  extraMetrics: MetricDeltaEntry[];
};

export type ActivityMetricsSummary = {
  totalTimeMs: number;
  totalTimeDeltaMs: number;
  totalSkillXp: number;
  totalSkillXpDelta: number;
  enemiesKilled: number;
  enemiesKilledDelta: number;
  dungeonsCompleted: number;
  worldBossesJoined: number;
  goldSpent: number;
  goldSpentDelta: number;
  shardsEarned: number;
  shardsEarnedDelta: number;
  changedMetricCount: number;
  skillingRows: SkillingMetricRow[];
  groupedCategories: Record<Exclude<MetricGroupKey, "skilling">, Array<{ category: string; label: string; entries: MetricDeltaEntry[]; hasDelta: boolean }>>;
};

export function summarizeActivityMetrics(
  deltasByCategory: Record<string, Record<string, MetricDeltaEntry>>,
): ActivityMetricsSummary {
  let totalTimeMs = 0;
  let totalTimeDeltaMs = 0;
  let totalSkillXp = 0;
  let totalSkillXpDelta = 0;
  let goldSpent = 0;
  let goldSpentDelta = 0;
  let shardsEarned = 0;
  let shardsEarnedDelta = 0;
  let changedMetricCount = 0;

  const rawSkilling: Array<Omit<SkillingMetricRow, "timeSharePct">> = [];
  const groupedCategories: ActivityMetricsSummary["groupedCategories"] = {
    combat: [],
    economy: [],
    guild: [],
    other: [],
  };

  for (const [category, metricMap] of Object.entries(deltasByCategory)) {
    const entries = Object.values(metricMap);
    if (!entries.length) continue;

    for (const entry of entries) {
      if (entry.delta !== 0) changedMetricCount += 1;
      const unit = getMetricUnit(category, entry.metric);
      if (unit === "gold") {
        goldSpent += entry.value;
        goldSpentDelta += entry.delta;
      }
      if (unit === "shards") {
        shardsEarned += entry.value;
        shardsEarnedDelta += entry.delta;
      }
    }

    const group = classifyMetricGroup(category);
    if (group === "skilling") {
      const itemsEntry = metricMap.items_gathered || metricMap.items_consumed;
      const xpEntry = metricMap.total_experience;
      const timeEntry = metricMap.total_time;
      const timeMs = timeEntry?.value || 0;
      const timeDeltaMs = timeEntry?.delta || 0;
      const xp = xpEntry?.value || 0;
      const xpDelta = xpEntry?.delta || 0;

      totalTimeMs += timeMs;
      totalTimeDeltaMs += timeDeltaMs;
      totalSkillXp += xp;
      totalSkillXpDelta += xpDelta;

      const extraMetrics = entries.filter(
        (e) =>
          e.metric !== "items_gathered" &&
          e.metric !== itemsEntry?.metric &&
          e.metric !== "total_experience" &&
          e.metric !== "total_time",
      );

      rawSkilling.push({
        category,
        label: humanizeMetricCategory(category),
        icon: getSkillMetricIcon(category),
        items: itemsEntry?.value || 0,
        itemsDelta: itemsEntry?.delta || 0,
        xp,
        xpDelta,
        timeMs,
        timeDeltaMs,
        hasDelta: entries.some((e) => e.delta !== 0),
        extraMetrics,
      });
      continue;
    }

    groupedCategories[group].push({
      category,
      label: humanizeMetricCategory(category),
      entries,
      hasDelta: entries.some((e) => e.delta !== 0),
    });
  }

  const skillingRows: SkillingMetricRow[] = rawSkilling
    .sort((a, b) => b.timeMs - a.timeMs || b.xp - a.xp || a.label.localeCompare(b.label))
    .map((row) => ({
      ...row,
      timeSharePct: totalTimeMs > 0 ? Math.max(0, Math.min(100, (row.timeMs / totalTimeMs) * 100)) : 0,
    }));

  const battle = deltasByCategory.battle || deltasByCategory.combat || {};
  const enemiesEntry = battle.enemies_killed || battle.enemies_slain;
  const dungeonsEntry = deltasByCategory.dungeon?.times_completed || battle.dungeons_completed;
  const bossEntry = deltasByCategory.world_boss?.participated;

  return {
    totalTimeMs,
    totalTimeDeltaMs,
    totalSkillXp,
    totalSkillXpDelta,
    enemiesKilled: enemiesEntry?.value || 0,
    enemiesKilledDelta: enemiesEntry?.delta || 0,
    dungeonsCompleted: dungeonsEntry?.value || 0,
    worldBossesJoined: bossEntry?.value || 0,
    goldSpent,
    goldSpentDelta,
    shardsEarned,
    shardsEarnedDelta,
    changedMetricCount,
    skillingRows,
    groupedCategories,
  };
}
