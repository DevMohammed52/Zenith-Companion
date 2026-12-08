import { getMerchantBuyPrice } from '@/constants';
import { formatPublicDataAge, parsePublicDataTimestamp } from '@/lib/data-freshness';
import { getRecipeExperienceInfo, getRecipeUses } from '@/lib/logic-core.mjs';
import { formatItemTypeLabel, isForcedUntradableItem } from '@/lib/item-display';
import { getDropSourceLocation, type DropSourceWithLocation } from '@/lib/locations';
import {
  getMarketLiquidity,
  getSafeMarketPrice,
  getSafeMarketValue,
  type MarketLiquidityInfo,
  type MarketPriceDatum,
} from '@/lib/market-pricing';
import { getMarketTaxMultiplier, getMarketTaxRate } from '@/lib/preferences';
import { loadUsageMap } from '@/lib/usage-map';

export interface ItemUsageRelation {
  required_for?: CachedItemRecord[];
  produced_from?: CachedItemRecord | null;
  recipe_yield?: CachedItemRecord | null;
  dropped_by?: unknown[];
  source_bosses?: unknown[];
  source_dungeons?: unknown[];
}

export type UsageMap = Record<string, ItemUsageRelation>;

export const ITEM_ID_PATTERN = /^[A-Za-z0-9_-]{1,160}$/;

export type CachedItemRecord = Record<string, any>;

export type ItemAcquisitionSource = DropSourceWithLocation & {
  type?: string;
  name?: string;
  chance?: number | string;
  source_item_name?: string;
};

export interface FallbackDataSources {
  allItemsDb?: Record<string, CachedItemRecord> | null;
  marketData?: Record<string, MarketPriceDatum> | null;
  usageMap?: UsageMap | null;
}

export interface ItemPricePoint {
  key: '30d' | '14d' | '7d' | 'safe';
  label: string;
  shortLabel: string;
  value: number;
  x: number;
  y: number;
  isAdjusted?: boolean;
}

export interface ItemPriceTrendModel {
  svgW: number;
  svgH: number;
  pathD: string;
  areaD: string;
  points: ItemPricePoint[];
  rawCoord: { x: number; y: number } | null;
  rawValue: number;
  spikeDeltaPct: number;
  trendPct: number;
  adjusted: boolean;
}

export interface ItemTradeRangeModel {
  min: number;
  median: number;
  max: number;
  medianNet: number;
  spreadPct: number | null;
  sampleSize: number;
  markerPct: number;
}

export interface ItemSaleInsight {
  vendorBase: number;
  vendorPrice: number;
  vendorBonusGold: number;
  safeMarket: number;
  netMarket: number;
  memberNet: number;
  standardNet: number;
  memberSavings: number;
  marketTaxRate: number;
  taxPaid: number;
  diff: number;
  recommendMarket: boolean;
  isTradeable: boolean;
}

export interface ItemVelocityModel {
  vol30: number;
  vol7: number;
  vol3: number;
  stableVol3: number;
  dailyMedian30: number;
  dailyTrimmedAvg30: number;
  dailyMax30: number;
  salesOutlierDays30: number;
  salesSpikeRatio: number;
}

export interface ItemMarketSnapshot {
  safePrice: number;
  rawPrice: number;
  adjusted: boolean;
  lastUpdatedLabel: string | null;
  liquidity: MarketLiquidityInfo;
  saleInsight: ItemSaleInsight;
  priceTrend: ItemPriceTrendModel | null;
  tradeRange: ItemTradeRangeModel | null;
  velocity: ItemVelocityModel;
}

export interface RecipeMaterialLine {
  name: string;
  qty: number;
  unitCost: number;
  subtotal: number;
  costSharePct: number;
}

export interface ItemRecipeEconomics {
  materials: RecipeMaterialLine[];
  totalMatCost: number;
  recipePrice: number;
  recipeCostPerCraft: number;
  investment: number;
  marketRevenue: number;
  vendorRevenue: number;
  bestChannel: 'market' | 'vendor';
  bestRevenue: number;
  profit: number;
  roiPct: number;
  isProfitable: boolean;
  uses: number;
  totalProfitAllUses: number | null;
  xpInfo: ReturnType<typeof getRecipeExperienceInfo>;
  skillLabel: string;
  levelRequired: number;
}

export interface ContextualToolLink {
  href: string;
  label: string;
}

const TARGET_LABELS: Record<string, string> = {
  hunt: 'Hunt Efficiency',
  dungeon: 'Dungeon Efficiency',
  dungeoneering: 'Dungeoneering Efficiency',
  combat: 'Combat Efficiency',
  battle: 'Battle Efficiency',
  fishing: 'Fishing Efficiency',
  mining: 'Mining Efficiency',
  woodcutting: 'Woodcutting Efficiency',
  smelting: 'Smelting Efficiency',
  cooking: 'Cooking Efficiency',
  alchemy: 'Alchemy Efficiency',
  forge: 'Forge Efficiency',
  'shadow-mastery': 'Shadow Mastery Efficiency',
  'springtide-mastery': 'Springtide Mastery Efficiency',
  'lunar-mastery': 'Lunar Mastery Efficiency',
  'yule-mastery': 'Yule Mastery Efficiency',
  attack_power: 'Attack Power',
  protection: 'Protection',
  strength: 'Strength',
  defence: 'Defence',
  dexterity: 'Dexterity',
  speed: 'Speed',
  primary_skill: 'Primary Skill',
};

const NON_UPGRADEABLE_TYPES = new Set([
  'MATERIAL',
  'ORE',
  'BAR',
  'FISH',
  'LOG',
  'FOOD',
  'POTION',
  'SCROLL',
]);

async function fetchPublicJson<T>(url: string): Promise<T | null> {
  try {
    const response = await fetch(url);
    if (!response.ok) return null;
    return (await response.json()) as T;
  } catch {
    return null;
  }
}

/**
 * Resolves an item fallback payload from in-memory caches first, only downloading
 * public catalogs when missing from DataContext or UsageMap caches.
 */
export async function buildPublicItemFallback(
  id: string,
  cachedSources: FallbackDataSources = {},
): Promise<CachedItemRecord | null> {
  const [allItemsDb, marketData, usageMap] = await Promise.all([
    cachedSources.allItemsDb
      ? Promise.resolve(cachedSources.allItemsDb)
      : fetchPublicJson<Record<string, CachedItemRecord>>('/all-items-db.json'),
    cachedSources.marketData
      ? Promise.resolve(cachedSources.marketData)
      : fetchPublicJson<Record<string, MarketPriceDatum>>('/market-data.json'),
    cachedSources.usageMap ? Promise.resolve(cachedSources.usageMap) : loadUsageMap<UsageMap>(),
  ]);

  const rawItem = allItemsDb?.[id];
  if (!rawItem) return null;

  const item: CachedItemRecord = structuredClone(rawItem);
  const marketItem = item.name ? (marketData?.[item.name] as CachedItemRecord | undefined) : undefined;
  if (marketItem) {
    item.market_price = getSafeMarketValue(marketItem) || marketItem.price || 0;
    item.market_data = marketItem;
    Object.assign(item, marketItem);
  }

  const relations = item.name ? (usageMap?.[item.name] as ItemUsageRelation | undefined) : undefined;
  if (relations) {
    item.required_for = relations.required_for || [];
    item.produced_from = relations.produced_from || null;
    item.recipe_yield = relations.recipe_yield || null;
    item.dropped_by = relations.dropped_by || [];
    item.source_bosses = relations.source_bosses || [];
    item.source_dungeons = relations.source_dungeons || [];
  }

  return item;
}

/**
 * Loads an item record from `/api/items/[id]`, falling back to cached public catalogs
 * strictly on 5xx or network errors while preserving 400/404 not-found results.
 */
export async function loadResolvedItem(
  id: string,
  cachedSources: FallbackDataSources = {},
): Promise<CachedItemRecord | null> {
  try {
    const res = await fetch(`/api/items/${encodeURIComponent(id)}`);
    if (res.ok) {
      return (await res.json()) as CachedItemRecord;
    }

    if (res.status >= 500) {
      const fallback = await buildPublicItemFallback(id, cachedSources);
      if (fallback) return fallback;
    }

    throw new Error('Item not found');
  } catch (err) {
    if (err instanceof Error && err.message === 'Item not found') {
      throw err;
    }
    const fallback = await buildPublicItemFallback(id, cachedSources);
    if (fallback) return fallback;
    throw err;
  }
}

export function resolveItemEntry(
  name: string | undefined,
  allItemsDb: Record<string, CachedItemRecord> | null | undefined,
): CachedItemRecord | undefined {
  if (!name || !allItemsDb) return undefined;
  const direct = allItemsDb[name];
  if (direct) return direct;
  const lower = name.toLowerCase();
  return Object.values(allItemsDb).find(
    (cand) => typeof cand?.name === 'string' && cand.name.toLowerCase() === lower,
  );
}

export function isItemTradeable(item: CachedItemRecord | null | undefined): boolean {
  if (!item) return false;
  return !isForcedUntradableItem(String(item.name || '')) && item.is_tradeable !== false;
}

export function isEquipmentUpgradeable(item: CachedItemRecord | null | undefined): boolean {
  if (!item) return false;
  const maxTier = Number(item.max_tier) || 0;
  if (maxTier <= 1) return false;
  if (NON_UPGRADEABLE_TYPES.has(String(item.type || '').toUpperCase())) return false;
  return Boolean(
    item.tier_modifiers ||
    (Array.isArray(item.upgrade_requirements) && item.upgrade_requirements.length > 0),
  );
}

export function formatRecipeSkillLabel(skill?: string): string {
  const clean = String(skill || '').trim();
  if (!clean) return 'Crafting';
  return clean
    .replace(/[_-]+/g, ' ')
    .toLowerCase()
    .replace(/\b\w/g, (char) => char.toUpperCase());
}

export function formatSourceTypeLabel(type?: string): string {
  return (type || '').trim().toUpperCase().replace(/\s+/g, '_').replace(/_/g, ' ') || 'SOURCE';
}

export function formatEffectTitle(eff: Record<string, unknown>): string {
  const value = Number(eff.value) || 0;
  const target = String(eff.target || '').toLowerCase();
  const attr = String(eff.attribute || '').toLowerCase();
  const valType = String(eff.value_type || '').toLowerCase();

  if (attr === 'wait_length' || valType === 'efficiency' || attr === 'speed' || target === 'speed') {
    const rawSkill = TARGET_LABELS[target] || `${target.replace(/[-_]/g, ' ')} Efficiency`;
    return `+${value}% ${rawSkill.charAt(0).toUpperCase() + rawSkill.slice(1)}`;
  }

  if (attr === 'experience' || target.includes('experience')) {
    const cleanSkill = target.replace(/[-_]/g, ' ');
    return `+${value}% ${cleanSkill.charAt(0).toUpperCase() + cleanSkill.slice(1)} XP`;
  }

  if (attr === 'magic_find') {
    const cleanTarget = target.replace(/[-_]/g, ' ');
    return `+${value}% ${cleanTarget.charAt(0).toUpperCase() + cleanTarget.slice(1)} Magic Find`;
  }

  if (attr === 'final_value') {
    const cleanTarget = target.replace(/[-_]/g, ' ');
    return `+${value}% ${cleanTarget.charAt(0).toUpperCase() + cleanTarget.slice(1)}`;
  }

  const sign = value > 0 ? `+${value}` : String(value);
  const suffix = valType === 'percentage' ? '%' : '';
  const cleanTarget = target.replace(/_/g, ' ').replace(/-/g, ' ');
  const cleanAttr = attr.replace(/_/g, ' ');
  return `${sign}${suffix} ${cleanTarget} ${cleanAttr}`.trim();
}

export function formatLoreTitle(rawTitle?: string, entryId?: string): string {
  if (rawTitle && !rawTitle.includes('-')) return rawTitle;
  const source = rawTitle || entryId || '';
  if (!source) return 'Lore Record';
  const clean = source
    .replace(/^(world|faction|character|era|pantheon|location|beast|item|event)-/, '')
    .replace(/-/g, ' ');
  return clean
    .split(' ')
    .map((word, idx) => {
      const lower = word.toLowerCase();
      if (idx > 0 && ['of', 'the', 'in', 'and', 'for', 'to', 'a', 'an'].includes(lower)) {
        return lower;
      }
      return lower.charAt(0).toUpperCase() + lower.slice(1);
    })
    .join(' ');
}

export function buildItemDescriptionSubtitle(
  item: CachedItemRecord | null | undefined,
  recipeEconomics: ItemRecipeEconomics | null,
): string | undefined {
  if (!item) return undefined;
  return [
    formatItemTypeLabel(item.type),
    item.requirements?.combat
      ? `Lv. ${item.requirements.combat} Combat`
      : item.requirements?.level
        ? `Lv. ${item.requirements.level}`
        : recipeEconomics?.levelRequired
          ? `Lv. ${recipeEconomics.levelRequired} ${recipeEconomics.skillLabel}`
          : null,
  ]
    .filter(Boolean)
    .join(' | ');
}

export function buildRecipeData(item: CachedItemRecord | null | undefined): CachedItemRecord | null {
  if (!item) return null;
  if (item.recipe && Array.isArray(item.recipe.materials) && item.recipe.materials.length > 0) {
    return item.recipe;
  }
  const mats = item.produced_from?.materials || item.produced_from?.mats;
  if (item.produced_from && Array.isArray(mats) && mats.length > 0) {
    return {
      ...item.produced_from,
      materials: mats.map((mat: CachedItemRecord) => ({
        ...mat,
        name: mat.name || mat.item_name,
        item_name: mat.item_name || mat.name,
        amount: mat.amount || mat.quantity || 1,
      })),
    };
  }
  return null;
}

export function buildContextualToolLink(
  item: CachedItemRecord | null | undefined,
  recipeData: CachedItemRecord | null,
): ContextualToolLink | null {
  if (!item) return null;
  const skillLower = String(recipeData?.skill || item.recipe?.skill || '').toLowerCase();
  if (skillLower === 'forge') return { href: '/forge', label: 'Forge Planner' };
  if (skillLower === 'alchemy' || item.type === 'POTION') return { href: '/alchemy', label: 'Alchemy' };
  if (['cooking', 'smelting', 'construction'].includes(skillLower)) {
    return { href: `/skill-profit?q=${encodeURIComponent(item.name)}`, label: 'Skill Profit' };
  }
  if (['ORE', 'LOG', 'FISH', 'METAL_BAR', 'FOOD', 'CONSTRUCTION_MATERIAL'].includes(String(item.type).toUpperCase())) {
    return { href: `/skill-profit?q=${encodeURIComponent(item.name)}`, label: 'Skill Profit' };
  }
  return null;
}

export function buildAcquisitionSources(item: CachedItemRecord | null | undefined): {
  all: ItemAcquisitionSource[];
  dungeon: ItemAcquisitionSource[];
  boss: ItemAcquisitionSource[];
  enemy: ItemAcquisitionSource[];
} {
  if (!item) return { all: [], dungeon: [], boss: [], enemy: [] };
  const all: ItemAcquisitionSource[] = [];
  const seen = new Set<string>();

  const addGroup = (entries: unknown, defaultType: 'ENEMY' | 'BOSS' | 'DUNGEON') => {
    if (!Array.isArray(entries)) return;
    for (const raw of entries) {
      let candidate: ItemAcquisitionSource | null = null;
      if (typeof raw === 'string') {
        candidate = { name: raw, type: defaultType };
      } else if (raw && typeof raw === 'object') {
        const entry = raw as ItemAcquisitionSource;
        candidate = {
          ...entry,
          type: entry.type || defaultType,
          location: getDropSourceLocation(entry as DropSourceWithLocation).name || entry.location || '',
        };
      }
      if (!candidate) continue;
      const key = `${candidate.type || 'SOURCE'}:${candidate.name || ''}:${candidate.location || ''}:${candidate.chance || ''}`;
      if (seen.has(key)) continue;
      seen.add(key);
      all.push(candidate);
    }
  };

  addGroup(item.dropped_by, 'ENEMY');
  addGroup(item.source_bosses, 'BOSS');
  addGroup(item.source_dungeons, 'DUNGEON');

  const dungeon = all.filter(
    (s) => s.type === 'DUNGEON' || s.type === 'DUNGEON_CHEST' || s.type === 'CHEST',
  );
  const boss = all.filter((s) => s.type === 'BOSS');
  const enemy = all.filter(
    (s) =>
      s.type === 'ENEMY' ||
      (Boolean(s.type) && !['DUNGEON', 'DUNGEON_CHEST', 'BOSS', 'CHEST'].includes(s.type || '')),
  );

  return { all, dungeon, boss, enemy };
}

export function buildReverseRecipes(
  itemName: string | undefined,
  usageMap: UsageMap | null,
  item: CachedItemRecord | null | undefined,
): Array<{ name: string; type: string; amount: number }> {
  if (!itemName) return [];
  const usage = usageMap?.[itemName];
  const reqList = usage?.required_for || item?.required_for || item?.used_in || [];
  if (!Array.isArray(reqList)) return [];
  return reqList.map((entry: CachedItemRecord) => ({
    name: entry.name || entry.item_name || 'Unknown Recipe',
    type: entry.type || 'FORGE',
    amount: Number(entry.amount || entry.quantity || 1),
  }));
}

function buildPriceTrendModel(
  item: CachedItemRecord,
  safePrice: number,
  rawPrice: number,
  adjusted: boolean,
): ItemPriceTrendModel | null {
  if (safePrice <= 0) return null;

  const p30 = Number(item.avg_30) || Number(item.raw_avg_30) || safePrice;
  const p14 = Number(item.avg_14) || Number(item.raw_avg_14) || p30;
  const p7 = Number(item.avg_7) || Number(item.raw_avg_7) || p14;
  const pRaw = Number(item.raw_avg_3 || item.raw_price || rawPrice || safePrice);

  const values = [p30, p14, p7, safePrice];
  const allValues = [...values, ...(adjusted && pRaw > 0 ? [pRaw] : [])];
  const minVal = Math.min(...allValues);
  const maxVal = Math.max(...allValues);
  const diff = maxVal - minVal;
  const padding = diff === 0 ? Math.max(1, minVal * 0.1) : diff * 0.15;
  const plotMin = Math.max(0, minVal - padding);
  const plotRange = Math.max(1, maxVal + padding - plotMin);

  const svgW = 320;
  const svgH = 84;
  const padX = 22;
  const padY = 14;
  const innerW = svgW - padX * 2;
  const innerH = svgH - padY * 2;

  const toCoord = (val: number, index: number) => ({
    x: padX + (index / 3) * innerW,
    y: padY + innerH - ((val - plotMin) / plotRange) * innerH,
  });

  const meta: Array<{ key: ItemPricePoint['key']; label: string; shortLabel: string }> = [
    { key: '30d', label: '30d Avg', shortLabel: '30d' },
    { key: '14d', label: '14d Avg', shortLabel: '14d' },
    { key: '7d', label: '7d Avg', shortLabel: '7d' },
    { key: 'safe', label: adjusted ? '3d Guarded' : '3d Avg', shortLabel: adjusted ? 'Safe' : '3d' },
  ];

  const points: ItemPricePoint[] = values.map((value, idx) => {
    const coord = toCoord(value, idx);
    return {
      ...meta[idx],
      value,
      x: coord.x,
      y: coord.y,
      isAdjusted: idx === 3 && adjusted,
    };
  });

  const pathD = points
    .map((pt, idx) => `${idx === 0 ? 'M' : 'L'} ${pt.x.toFixed(1)} ${pt.y.toFixed(1)}`)
    .join(' ');
  const areaD = `${pathD} L ${points[3].x.toFixed(1)} ${(svgH - 2).toFixed(1)} L ${points[0].x.toFixed(1)} ${(svgH - 2).toFixed(1)} Z`;
  const rawCoord = adjusted && pRaw > 0 ? toCoord(pRaw, 3) : null;
  const spikeDeltaPct = adjusted && safePrice > 0 && pRaw > safePrice ? ((pRaw - safePrice) / safePrice) * 100 : 0;
  const trendPct = p30 > 0 ? ((safePrice - p30) / p30) * 100 : 0;

  return {
    svgW,
    svgH,
    pathD,
    areaD,
    points,
    rawCoord,
    rawValue: pRaw,
    spikeDeltaPct,
    trendPct,
    adjusted,
  };
}

function buildTradeRangeModel(item: CachedItemRecord, taxMultiplier: number): ItemTradeRangeModel | null {
  const min = Number(item.latest_sale_min || 0);
  const median = Number(item.latest_sale_median || 0);
  const max = Number(item.latest_sale_max || 0);
  if (!min && !median && !max) return null;

  const spreadRatio = Number(item.latest_sale_spread_ratio || 0);
  const spreadPct =
    spreadRatio > 0
      ? (spreadRatio - 1) * 100
      : min > 0 && max > min
        ? ((max - min) / min) * 100
        : null;

  const markerPct =
    max > min && min > 0
      ? Math.min(88, Math.max(12, (((median || min) - min) / (max - min)) * 100))
      : 50;

  return {
    min,
    median,
    max,
    medianNet: median * taxMultiplier,
    spreadPct,
    sampleSize: Math.round(Number(item.latest_sale_sample_size || 0)),
    markerPct,
  };
}

/**
 * Computes the complete Market tab intelligence snapshot from an item record using
 * canonical spike protection and liquidity classification from `market-pricing.ts`.
 */
export function buildItemMarketSnapshot(
  item: CachedItemRecord | null | undefined,
  options: { barteringPercent: number; membership: boolean; isTradeable: boolean },
  now = Date.now(),
): ItemMarketSnapshot | null {
  if (!item) return null;

  const safeResult = getSafeMarketPrice(item);
  const safePrice = safeResult.value || Number(item.market_price || item.safe_price || item.price || 0);
  const rawPrice = safeResult.rawValue || Number(item.raw_price || item.raw_avg_3 || safePrice);
  const adjusted = Boolean(safeResult.adjusted || item.price_adjusted);

  const vendorBase = Number(item.vendor_price || 0);
  const vendorPrice = vendorBase * (1 + Number(options.barteringPercent || 0) / 100);
  const vendorBonusGold = Math.max(0, vendorPrice - vendorBase);

  const memberNet = safePrice * getMarketTaxMultiplier(true);
  const standardNet = safePrice * getMarketTaxMultiplier(false);
  const marketTaxRate = getMarketTaxRate(options.membership);
  const netMarket = options.membership ? memberNet : standardNet;
  const taxPaid = Math.max(0, safePrice - netMarket);
  const memberSavings = Math.max(0, memberNet - standardNet);
  const diff = netMarket - vendorPrice;
  const recommendMarket = options.isTradeable && netMarket > vendorPrice && safePrice > 0;

  const liquidity = getMarketLiquidity({
    ...item,
    is_tradeable: options.isTradeable,
    safe_price: safePrice || undefined,
    price: safePrice || undefined,
    price_adjusted: adjusted,
  });

  const parsedTs = parsePublicDataTimestamp({ last_updated: item.last_updated });
  const lastUpdatedLabel = parsedTs ? formatPublicDataAge(parsedTs, now) : null;

  return {
    safePrice,
    rawPrice,
    adjusted,
    lastUpdatedLabel,
    liquidity,
    saleInsight: {
      vendorBase,
      vendorPrice,
      vendorBonusGold,
      safeMarket: safePrice,
      netMarket,
      memberNet,
      standardNet,
      memberSavings,
      marketTaxRate,
      taxPaid,
      diff,
      recommendMarket,
      isTradeable: options.isTradeable,
    },
    priceTrend: options.isTradeable ? buildPriceTrendModel(item, safePrice, rawPrice, adjusted) : null,
    tradeRange: options.isTradeable
      ? buildTradeRangeModel(item, getMarketTaxMultiplier(options.membership))
      : null,
    velocity: {
      vol30: Number(item.vol_30 || 0),
      vol7: Number(item.vol_7 || 0),
      vol3: Number(item.vol_3 || 0),
      stableVol3: liquidity.stableVolume3d || Number(item.stable_vol_3 || 0),
      dailyMedian30: liquidity.dailyMedian30 || Number(item.daily_sales_median_30 || 0),
      dailyTrimmedAvg30: liquidity.dailyTrimmedAverage30 || Number(item.daily_sales_trimmed_avg_30 || 0),
      dailyMax30: Number(item.daily_sales_max_30 || 0),
      salesOutlierDays30: liquidity.salesOutlierDays30,
      salesSpikeRatio: liquidity.salesSpikeRatio,
    },
  };
}

/**
 * Computes material cost breakdown, recipe amortization, ROI %, and total multi-use
 * return for craftable items and recipes.
 */
export function buildItemRecipeEconomics(
  item: CachedItemRecord | null | undefined,
  recipeData: CachedItemRecord | null,
  options: {
    allItemsDb: Record<string, CachedItemRecord> | null | undefined;
    marketData: Record<string, MarketPriceDatum> | null | undefined;
    safePrice: number;
    membership: boolean;
    barteringPercent: number;
  },
): ItemRecipeEconomics | null {
  if (!item || !recipeData) return null;
  const recipeMats = Array.isArray(recipeData.materials) ? recipeData.materials : [];

  const resolveMatUnitCost = (mat: CachedItemRecord) => {
    const mName = mat.name || mat.item_name;
    const merchantBuyPrice = getMerchantBuyPrice(mName);
    if (merchantBuyPrice > 0) return merchantBuyPrice;
    const injectedPrice = Number(mat.price || 0);
    if (injectedPrice > 0) return injectedPrice;
    const marketEntry = mName ? options.marketData?.[mName] : undefined;
    const marketVal = marketEntry ? getSafeMarketValue(marketEntry) || Number(marketEntry.price || 0) : 0;
    if (marketVal > 0) return marketVal;
    const fallbackItem = resolveItemEntry(mName, options.allItemsDb);
    return Number(fallbackItem?.vendor_price || 0);
  };

  const rawRows = recipeMats.map((mat: CachedItemRecord) => {
    const name = String(mat.name || mat.item_name || 'Unknown Material');
    const qty = Number(mat.amount || mat.quantity || 1);
    const unitCost = resolveMatUnitCost(mat);
    return { name, qty, unitCost, subtotal: unitCost * qty };
  });

  const totalMatCost = rawRows.reduce((acc, row) => acc + row.subtotal, 0);
  const rawUses = getRecipeUses(item);
  const uses = rawUses === 'Infinite' ? Infinity : Number(rawUses) || 1;
  const recipePrice =
    item.type === 'RECIPE'
      ? options.safePrice
      : Number(item.produced_from?.recipe_price || 0);

  const yieldName = recipeData.result?.item_name || item.recipe_yield?.item_name;
  const yieldEntry = yieldName ? resolveItemEntry(yieldName, options.allItemsDb) : undefined;
  const yieldMarketEntry = yieldName ? options.marketData?.[yieldName] : undefined;
  const resultPrice =
    item.type === 'RECIPE'
      ? Number(item.recipe_yield?.market_price || 0) ||
        (yieldMarketEntry ? getSafeMarketValue(yieldMarketEntry) || Number(yieldMarketEntry.price || 0) : 0)
      : options.safePrice;

  const recipeCostPerCraft = uses === Infinity ? 0 : recipePrice / uses;
  const investment = totalMatCost + recipeCostPerCraft;

  const marketRevenue = resultPrice * getMarketTaxMultiplier(options.membership);
  const vendorBase =
    item.type === 'RECIPE'
      ? Number(item.recipe_yield?.vendor_price || 0) || Number(yieldEntry?.vendor_price || 0)
      : Number(item.vendor_price || 0);
  const vendorRevenue = vendorBase * (1 + (Number(options.barteringPercent) || 0) / 100);

  const bestChannel = marketRevenue >= vendorRevenue && marketRevenue > 0 ? 'market' : 'vendor';
  const bestRevenue = Math.max(marketRevenue, vendorRevenue);
  const profit = bestRevenue - investment;
  const roiPct = investment > 0 ? (profit / investment) * 100 : 0;
  const totalProfitAllUses = uses !== Infinity && Number.isFinite(uses) ? profit * uses : null;

  const materials: RecipeMaterialLine[] = rawRows.map((row) => ({
    ...row,
    costSharePct: investment > 0 ? (row.subtotal / investment) * 100 : 0,
  }));

  return {
    materials,
    totalMatCost,
    recipePrice,
    recipeCostPerCraft,
    investment,
    marketRevenue,
    vendorRevenue,
    bestChannel,
    bestRevenue,
    profit,
    roiPct,
    isProfitable: profit > 0,
    uses,
    totalProfitAllUses,
    xpInfo: getRecipeExperienceInfo(recipeData.experience, recipeData.skill),
    skillLabel: formatRecipeSkillLabel(recipeData.skill),
    levelRequired: Number(recipeData.level_required || recipeData.level || 0),
  };
}
