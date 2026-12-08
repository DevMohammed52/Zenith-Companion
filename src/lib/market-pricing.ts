export type MarketPriceDatum = {
  hashed_id?: string;
  image_url?: string;
  avg_3?: number;
  avg_7?: number;
  avg_14?: number;
  avg_30?: number;
  price?: number;
  safe_price?: number;
  raw_price?: number;
  raw_avg_3?: number;
  raw_avg_7?: number;
  raw_avg_14?: number;
  raw_avg_30?: number;
  price_adjusted?: boolean;
  price_warning?: string;
  vendor_price?: number;
  vol_3?: number;
  vol_7?: number;
  vol_30?: number;
  stable_vol_3?: number;
  daily_sales_trimmed_avg_30?: number;
  daily_sales_median_30?: number;
  daily_sales_max_30?: number;
  sales_outlier_days_30?: number;
  sales_spike_ratio?: number;
  liquidity_warning?: string;
  latest_sale_median?: number;
  latest_sale_min?: number;
  latest_sale_max?: number;
  latest_sale_spread_ratio?: number;
  latest_sale_sample_size?: number;
  last_updated?: string;
  is_tradeable?: boolean;
};

export type SafeMarketPrice = {
  value: number;
  rawValue: number;
  adjusted: boolean;
  reason: "none" | "cache_guard" | "three_day_spike" | "missing";
  anchor?: number;
};

const SPIKE_MULTIPLIER = 3;
const MIN_SPIKE_DELTA = 25;
const MIN_SPIKE_DELTA_RATIO = 1.5;

function asPositiveNumber(value: unknown) {
  const parsed = Number(value || 0);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : 0;
}

function asNonNegativeNumber(value: unknown) {
  const parsed = Number(value ?? 0);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : 0;
}

function median(values: number[]) {
  if (values.length === 0) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 0 ? (sorted[mid - 1] + sorted[mid]) / 2 : sorted[mid];
}

function spikeThreshold(anchor: number) {
  return Math.max(
    anchor * SPIKE_MULTIPLIER,
    anchor + Math.max(MIN_SPIKE_DELTA, anchor * MIN_SPIKE_DELTA_RATIO),
  );
}

export function getSafeMarketPrice(item?: MarketPriceDatum | null): SafeMarketPrice {
  const cachedSafe = asPositiveNumber(item?.safe_price) || asPositiveNumber(item?.price);
  const cachedRaw = asPositiveNumber(item?.raw_price) || asPositiveNumber(item?.raw_avg_3);
  if (cachedSafe > 0 && item?.price_adjusted) {
    return {
      value: cachedSafe,
      rawValue: cachedRaw || cachedSafe,
      adjusted: true,
      reason: "cache_guard",
      anchor: cachedSafe,
    };
  }

  const avg3 = asPositiveNumber(item?.avg_3);
  const fallback = cachedSafe
    || asPositiveNumber(item?.avg_7)
    || asPositiveNumber(item?.avg_14)
    || asPositiveNumber(item?.avg_30);
  const rawValue = avg3 || fallback;

  if (!rawValue) {
    return { value: 0, rawValue: 0, adjusted: false, reason: "missing" };
  }

  const anchor = median([
    cachedSafe,
    asPositiveNumber(item?.avg_7),
    asPositiveNumber(item?.avg_14),
    asPositiveNumber(item?.avg_30),
    asPositiveNumber(item?.raw_avg_7),
    asPositiveNumber(item?.raw_avg_14),
    asPositiveNumber(item?.raw_avg_30),
  ].filter((value) => value > 0));

  if (
    avg3 > 0
    && anchor > 0
    && avg3 >= spikeThreshold(anchor)
  ) {
    return {
      value: anchor,
      rawValue,
      adjusted: true,
      reason: "three_day_spike",
      anchor,
    };
  }

  return { value: rawValue, rawValue, adjusted: false, reason: "none", anchor: anchor || undefined };
}

export function getSafeMarketValue(item?: MarketPriceDatum | null) {
  return getSafeMarketPrice(item).value;
}

export const MARKET_TAX_MEMBER_RATE = 0.12;
export const MARKET_TAX_STANDARD_RATE = 0.15;

export function getMarketTaxRate(membership: boolean) {
  return membership ? MARKET_TAX_MEMBER_RATE : MARKET_TAX_STANDARD_RATE;
}

export function getMarketTaxMultiplier(membership: boolean) {
  return 1 - getMarketTaxRate(membership);
}

export function getBarteringMultiplier(barteringBoost?: number | "" | null) {
  const boost = Number(barteringBoost);
  return 1 + ((Number.isFinite(boost) ? boost : 0) / 100);
}

export function applyBarteringBoost(baseVendorPrice: unknown, barteringBoost?: number | "" | null) {
  const base = asPositiveNumber(baseVendorPrice);
  return base > 0 ? base * getBarteringMultiplier(barteringBoost) : 0;
}

export function getPositiveCustomPrice(
  customPrices: Record<string, number> | null | undefined,
  itemName: string,
) {
  const raw = customPrices?.[itemName];
  const parsed = Number(raw);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : 0;
}

export function resolveItemVendorPrice(
  marketItem?: { vendor_price?: unknown } | null,
  dbItem?: { vendor_price?: unknown } | null,
  order: "item_first" | "market_first" = "item_first",
) {
  const primary = order === "market_first" ? marketItem?.vendor_price : dbItem?.vendor_price;
  const secondary = order === "market_first" ? dbItem?.vendor_price : marketItem?.vendor_price;
  return asPositiveNumber(primary) || asPositiveNumber(secondary);
}

export type DetailedMarketSource = "guarded" | "3d" | "7d" | "14d" | "30d" | "none";

export function getDetailedMarketPrice(item?: MarketPriceDatum | null): {
  value: number;
  source: DetailedMarketSource;
  adjusted: boolean;
} {
  if (!item) return { value: 0, source: "none", adjusted: false };
  const guarded = getSafeMarketPrice(item);
  if (guarded.value > 0 && guarded.adjusted) {
    return { value: guarded.value, source: "guarded", adjusted: true };
  }
  if (guarded.value > 0 && asPositiveNumber(item.price) > 0) {
    return { value: guarded.value, source: "3d", adjusted: false };
  }
  const avg3 = asPositiveNumber(item.avg_3);
  if (avg3 > 0) return { value: avg3, source: "3d", adjusted: false };
  const avg7 = asPositiveNumber(item.avg_7);
  if (avg7 > 0) return { value: avg7, source: "7d", adjusted: false };
  const avg14 = asPositiveNumber(item.avg_14);
  if (avg14 > 0) return { value: avg14, source: "14d", adjusted: false };
  const avg30 = asPositiveNumber(item.avg_30);
  if (avg30 > 0) return { value: avg30, source: "30d", adjusted: false };
  return { value: 0, source: "none", adjusted: false };
}

export type PriceSourceStep =
  | "scenario"
  | "local"
  | "custom"
  | "market"
  | "merchant"
  | "vial"
  | "vendor";

export type ResolvedUnitPrice = {
  value: number;
  source: PriceSourceStep | "missing";
  adjusted: boolean;
  marketDetail: DetailedMarketSource;
};

/** Resolves an item's unit gold price along a caller-specified precedence chain. */
export function resolveUnitPrice({
  itemName,
  order,
  marketData,
  items,
  customPrices,
  scenarioPrices,
  localOverride = null,
  merchantBuyPrice = 0,
  vialCosts,
  marketMode = "safe",
  vendorOrder = "item_first",
}: {
  itemName: string;
  order: readonly PriceSourceStep[];
  marketData?: Record<string, MarketPriceDatum> | null;
  items?: Record<string, { vendor_price?: unknown } | undefined> | null;
  customPrices?: Record<string, number> | null;
  scenarioPrices?: Record<string, number> | null;
  localOverride?: number | null;
  merchantBuyPrice?: number;
  vialCosts?: Record<string, number> | null;
  marketMode?: "safe" | "detailed";
  vendorOrder?: "item_first" | "market_first";
}): ResolvedUnitPrice {
  const marketItem = marketData?.[itemName];
  const dbItem = items?.[itemName];

  for (const step of order) {
    if (step === "scenario") {
      const value = getPositiveCustomPrice(scenarioPrices, itemName);
      if (value > 0) return { value, source: "scenario", adjusted: false, marketDetail: "none" };
    } else if (step === "local") {
      if (localOverride !== null && localOverride !== undefined) {
        return { value: localOverride, source: "local", adjusted: false, marketDetail: "none" };
      }
    } else if (step === "custom") {
      const value = getPositiveCustomPrice(customPrices, itemName);
      if (value > 0) return { value, source: "custom", adjusted: false, marketDetail: "none" };
    } else if (step === "market") {
      if (marketMode === "detailed") {
        const detailed = getDetailedMarketPrice(marketItem);
        if (detailed.value > 0) {
          return {
            value: detailed.value,
            source: "market",
            adjusted: detailed.adjusted,
            marketDetail: detailed.source,
          };
        }
      } else {
        const safe = getSafeMarketPrice(marketItem);
        if (safe.value > 0) {
          return {
            value: safe.value,
            source: "market",
            adjusted: safe.adjusted,
            marketDetail: safe.adjusted ? "guarded" : "3d",
          };
        }
      }
    } else if (step === "merchant") {
      const value = asPositiveNumber(merchantBuyPrice);
      if (value > 0) return { value, source: "merchant", adjusted: false, marketDetail: "none" };
    } else if (step === "vial") {
      const value = asPositiveNumber(vialCosts?.[itemName]);
      if (value > 0) return { value, source: "vial", adjusted: false, marketDetail: "none" };
    } else if (step === "vendor") {
      const value = resolveItemVendorPrice(marketItem, dbItem, vendorOrder);
      if (value > 0) return { value, source: "vendor", adjusted: false, marketDetail: "none" };
    }
  }

  return { value: 0, source: "missing", adjusted: false, marketDetail: "none" };
}

export type MarketLiquidityTone = "none" | "thin" | "steady" | "active" | "risk";

export type MarketLiquidityInfo = {
  label: "No market" | "No sales" | "Thin market" | "Steady market" | "Active market" | "Volume swings" | "Spike risk";
  tone: MarketLiquidityTone;
  note: string;
  rawVolume3d: number;
  stableVolume3d: number;
  dailyTrimmedAverage30: number;
  dailyMedian30: number;
  salesSpikeRatio: number;
  salesOutlierDays30: number;
  isSpikeRisk: boolean;
  hasVolumeSwings: boolean;
  hasPriceSwings: boolean;
  latestSaleMin: number;
  latestSaleMax: number;
  latestSaleSpreadRatio: number;
  latestSaleSampleSize: number;
  hasStableData: boolean;
};

const PRICE_SWING_RATIO = 2;
const PRICE_SWING_MIN_DELTA = 10;
const PRICE_SWING_MIN_SALES = 4;

function getMarketCautionNote(liquidityNote: string, hasVolumeSwings: boolean, hasPriceSwings: boolean) {
  const notes = [liquidityNote];
  if (hasVolumeSwings && !liquidityNote.includes("bulk-sale")) {
    notes.push("Sold volume has unusual bulk-sale days.");
  }
  if (hasPriceSwings) {
    notes.push("Recent sold prices have a wide spread. Check recent trades/listings before bulk buying or crafting.");
  }
  return notes.join(" ");
}

export function getMarketLiquidity(item?: MarketPriceDatum | null): MarketLiquidityInfo {
  const marketValue = getSafeMarketValue(item);
  const rawVolume3d = Math.round(asNonNegativeNumber(item?.vol_3));
  const trimmedDaily = asNonNegativeNumber(item?.daily_sales_trimmed_avg_30);
  const medianDaily = asNonNegativeNumber(item?.daily_sales_median_30);
  const fallbackDaily = rawVolume3d > 0 ? rawVolume3d / 3 : 0;
  const stableDaily = trimmedDaily || medianDaily || fallbackDaily;
  const stableVolume3d = Math.round(asNonNegativeNumber(item?.stable_vol_3) || stableDaily * 3);
  const maxDaily = asNonNegativeNumber(item?.daily_sales_max_30);
  const salesSpikeRatio = asNonNegativeNumber(item?.sales_spike_ratio) || (stableDaily > 0 && maxDaily > 0 ? maxDaily / stableDaily : 0);
  const salesOutlierDays30 = Math.round(asNonNegativeNumber(item?.sales_outlier_days_30));
  const hasStableData = trimmedDaily > 0 || medianDaily > 0 || item?.stable_vol_3 !== undefined;
  const latestSaleMin = asNonNegativeNumber(item?.latest_sale_min);
  const latestSaleMax = asNonNegativeNumber(item?.latest_sale_max);
  const latestSaleSpreadRatio = asNonNegativeNumber(item?.latest_sale_spread_ratio)
    || (latestSaleMin > 0 && latestSaleMax > 0 ? latestSaleMax / latestSaleMin : 0);
  const latestSaleSampleSize = Math.round(asNonNegativeNumber(item?.latest_sale_sample_size));
  const hasPriceSwings = marketValue > 0
    && latestSaleSampleSize >= PRICE_SWING_MIN_SALES
    && latestSaleSpreadRatio >= PRICE_SWING_RATIO
    && latestSaleMax - latestSaleMin >= PRICE_SWING_MIN_DELTA;
  const hasVolumeSwings = marketValue > 0
    && hasStableData
    && stableVolume3d > 0
    && salesOutlierDays30 > 0
    && salesSpikeRatio >= 3;
  const isSpikeRisk = marketValue > 0 && Boolean(item?.price_adjusted);
  const shared = {
    latestSaleMin,
    latestSaleMax,
    latestSaleSpreadRatio,
    latestSaleSampleSize,
    hasPriceSwings,
  };

  if (marketValue <= 0) {
    const isKnownTradeable = item?.is_tradeable === true;
    return {
      label: isKnownTradeable ? "No sales" : "No market",
      tone: "none",
      note: isKnownTradeable
        ? "No public sale history was found in the cached market data."
        : "No recent trade history.",
      rawVolume3d,
      stableVolume3d: 0,
      dailyTrimmedAverage30: trimmedDaily,
      dailyMedian30: medianDaily,
      salesSpikeRatio,
      salesOutlierDays30,
      isSpikeRisk: false,
      hasVolumeSwings: false,
      ...shared,
      hasStableData,
    };
  }

  if (rawVolume3d <= 0 && stableVolume3d <= 0) {
    return {
      label: "No sales",
      tone: "none",
      note: "A market price exists, but no recent sold volume was found.",
      rawVolume3d,
      stableVolume3d,
      dailyTrimmedAverage30: trimmedDaily,
      dailyMedian30: medianDaily,
      salesSpikeRatio,
      salesOutlierDays30,
      isSpikeRisk: false,
      hasVolumeSwings: false,
      ...shared,
      hasStableData,
    };
  }

  if (isSpikeRisk) {
    return {
      label: "Spike risk",
      tone: "risk",
      note: getMarketCautionNote(
        "Recent trade history had a market-price spike, so the guarded price is being used instead of the raw average.",
        hasVolumeSwings,
        hasPriceSwings,
      ),
      rawVolume3d,
      stableVolume3d,
      dailyTrimmedAverage30: trimmedDaily,
      dailyMedian30: medianDaily,
      salesSpikeRatio,
      salesOutlierDays30,
      isSpikeRisk,
      hasVolumeSwings,
      ...shared,
      hasStableData,
    };
  }

  if (stableVolume3d >= 150) {
    const note = hasVolumeSwings
      ? "Stable sales pace is high, but sold volume has unusual bulk-sale days. Check the official graph before mass crafting or assuming fast sales."
      : hasStableData ? "Stable sales pace stays high after trimming unusual daily spikes." : "At least 150 units moved in the last 3 days.";
    return {
      label: "Active market",
      tone: "active",
      note: getMarketCautionNote(note, hasVolumeSwings, hasPriceSwings),
      rawVolume3d,
      stableVolume3d,
      dailyTrimmedAverage30: trimmedDaily,
      dailyMedian30: medianDaily,
      salesSpikeRatio,
      salesOutlierDays30,
      isSpikeRisk,
      hasVolumeSwings,
      ...shared,
      hasStableData,
    };
  }

  if (stableVolume3d >= 40) {
    const note = hasVolumeSwings
      ? "Stable sales pace is moderate, but sold volume has unusual bulk-sale days. Check the official graph before mass crafting or assuming fast sales."
      : hasStableData ? "Stable sales pace is moderate after trimming unusual daily spikes." : "Recent volume is moderate.";
    return {
      label: "Steady market",
      tone: "steady",
      note: getMarketCautionNote(note, hasVolumeSwings, hasPriceSwings),
      rawVolume3d,
      stableVolume3d,
      dailyTrimmedAverage30: trimmedDaily,
      dailyMedian30: medianDaily,
      salesSpikeRatio,
      salesOutlierDays30,
      isSpikeRisk,
      hasVolumeSwings,
      ...shared,
      hasStableData,
    };
  }

  const thinNote = hasVolumeSwings
    ? "Market price exists, but stable recent volume is low and sold volume has unusual bulk-sale days."
    : "Market price exists, but stable recent volume is low.";
  return {
    label: "Thin market",
    tone: "thin",
    note: getMarketCautionNote(thinNote, hasVolumeSwings, hasPriceSwings),
    rawVolume3d,
    stableVolume3d,
    dailyTrimmedAverage30: trimmedDaily,
    dailyMedian30: medianDaily,
    salesSpikeRatio,
    salesOutlierDays30,
    isSpikeRisk,
    hasVolumeSwings,
    ...shared,
    hasStableData,
  };
}
