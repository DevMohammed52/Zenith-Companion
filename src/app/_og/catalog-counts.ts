import fs from "node:fs";
import path from "node:path";

export type CatalogCounts = {
  items: number;
  pets: number;
  guilds: number;
  enemies: number;
  dungeons: number;
  worldBosses: number;
};

const FALLBACK_COUNTS: CatalogCounts = {
  items: 1377,
  pets: 47,
  guilds: 1678,
  enemies: 47,
  dungeons: 22,
  worldBosses: 12,
};

let cachedCounts: CatalogCounts | null = null;

function readJsonSafe(relativePath: string): unknown {
  try {
    const filePath = path.join(process.cwd(), "public", relativePath);
    if (!fs.existsSync(filePath)) return null;
    return JSON.parse(fs.readFileSync(filePath, "utf8"));
  } catch {
    return null;
  }
}

export function getCatalogCounts(): CatalogCounts {
  if (cachedCounts) return cachedCounts;

  const itemsData = readJsonSafe("all-items-db.json") as Record<string, unknown> | null;
  const petsData = readJsonSafe("pet-database.json") as { pets?: unknown[]; meta?: { counts?: { pets?: number } } } | null;
  const guildsData = readJsonSafe("guild-database.json") as { guilds?: unknown[]; meta?: { totals?: { guilds?: number } } } | null;
  const staticData = readJsonSafe("static-data.json") as {
    enemies?: unknown[] | Record<string, unknown>;
    dungeons?: unknown[] | Record<string, unknown>;
    world_bosses?: unknown[] | Record<string, unknown>;
  } | null;

  const countEntity = (val: unknown[] | Record<string, unknown> | undefined, fallback: number) => {
    if (Array.isArray(val)) return val.length;
    if (val && typeof val === "object") return Object.keys(val).length;
    return fallback;
  };

  cachedCounts = {
    items: itemsData ? Object.keys(itemsData).length : FALLBACK_COUNTS.items,
    pets: petsData?.meta?.counts?.pets ?? petsData?.pets?.length ?? FALLBACK_COUNTS.pets,
    guilds: guildsData?.meta?.totals?.guilds ?? guildsData?.guilds?.length ?? FALLBACK_COUNTS.guilds,
    enemies: countEntity(staticData?.enemies, FALLBACK_COUNTS.enemies),
    dungeons: countEntity(staticData?.dungeons, FALLBACK_COUNTS.dungeons),
    worldBosses: countEntity(staticData?.world_bosses, FALLBACK_COUNTS.worldBosses),
  };

  return cachedCounts;
}
