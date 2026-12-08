import { readFileSync } from 'node:fs';
import path from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  buildItemMarketSnapshot,
  buildItemRecipeEconomics,
  buildPublicItemFallback,
  buildRecipeData,
  buildReverseRecipes,
  loadResolvedItem,
} from '@/lib/item-detail';
import { findSearchIndexItem } from '@/context/ItemModalContext';

const ROOT = process.cwd();

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('ItemModal architecture contracts (cycle-free & slim)', () => {
  it('breaks the ItemModalContext <-> ItemModal import cycle and removes dead Queue Craft coupling', () => {
    const contextSrc = readFileSync(path.join(ROOT, 'src', 'context', 'ItemModalContext.tsx'), 'utf8');
    const modalSrc = readFileSync(path.join(ROOT, 'src', 'components', 'ItemModal.tsx'), 'utf8');
    const hostSrc = readFileSync(path.join(ROOT, 'src', 'components', 'ItemModalHost.tsx'), 'utf8');
    const marketTabSrc = readFileSync(
      path.join(ROOT, 'src', 'components', 'item-modal', 'ItemMarketTab.tsx'),
      'utf8',
    );
    const overviewTabSrc = readFileSync(
      path.join(ROOT, 'src', 'components', 'item-modal', 'ItemOverviewTab.tsx'),
      'utf8',
    );
    const sourcesTabSrc = readFileSync(
      path.join(ROOT, 'src', 'components', 'item-modal', 'ItemSourcesTab.tsx'),
      'utf8',
    );
    const cssSrc = readFileSync(path.join(ROOT, 'src', 'components', 'ItemModal.module.css'), 'utf8');

    expect(contextSrc).not.toMatch(/components\/ItemModal/);
    expect(contextSrc).not.toMatch(/<ItemModal[\s/>]/);
    expect(contextSrc).toContain('useRef<Map<string, CachedItemRecord>>');
    expect(contextSrc).not.toContain('useState<Map');

    expect(hostSrc).toContain("dynamic(() => import('@/components/ItemModal')");

    expect(modalSrc).not.toContain('useCrafting');
    expect(modalSrc).not.toContain('isCraftingQueueRecipe');
    expect(modalSrc).not.toContain('Queue Craft');
    expect(modalSrc).not.toContain('getItemTrueValue');
    expect(modalSrc).toContain('resolveEffectiveLoadout');

    // Keep all split ItemModal files comfortably under 1,000 lines and avoid raw border-left > 1px
    for (const src of [modalSrc, marketTabSrc, overviewTabSrc, sourcesTabSrc, contextSrc]) {
      expect(src.split('\n').length).toBeLessThan(600);
    }
    expect(cssSrc).not.toContain('border-left: 2px');
  });
});

describe('findSearchIndexItem', () => {
  const index = [
    { id: '1', name: 'Coal Ore' },
    { id: '2', name: 'Aqua Reaper Recipe' },
    { id: '3', name: 'Recipe: Oak Plank' },
    { id: '4', name: 'Spirit Crystal (Untradable)' },
  ];

  it('matches case-insensitive exact names and standard recipe variants', () => {
    expect(findSearchIndexItem(index, 'coal ore')?.id).toBe('1');
    expect(findSearchIndexItem(index, 'Recipe: Aqua Reaper')?.id).toBe('2');
    expect(findSearchIndexItem(index, 'Oak Plank Recipe')?.id).toBe('3');
    expect(findSearchIndexItem(index, 'Recipe: Spirit')?.id).toBe('4');
    expect(findSearchIndexItem(index, 'Nonexistent Item')).toBeUndefined();
  });
});

describe('ItemDetailResolver loading and fallback seams', () => {
  it('reuses provided in-memory caches during fallback instead of downloading large public JSONs', async () => {
    const fetchSpy = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({}),
    });
    vi.stubGlobal('fetch', fetchSpy);

    const resolved = await buildPublicItemFallback('101', {
      allItemsDb: {
        '101': { hashed_id: '101', name: 'Iron Ore', vendor_price: 5 },
      },
      marketData: {
        'Iron Ore': { avg_3: 22, avg_7: 21, avg_14: 20, avg_30: 20, vol_3: 500 },
      },
      usageMap: {
        'Iron Ore': {
          required_for: [{ name: 'Iron Bar', type: 'SMELTING', amount: 2 }],
          dropped_by: [{ name: 'Cave Bat', chance: 15 }],
        },
      },
    });

    expect(fetchSpy).not.toHaveBeenCalled();
    expect(resolved?.market_price).toBe(22);
    expect(resolved?.required_for).toHaveLength(1);
    expect(buildReverseRecipes('Iron Ore', null, resolved)).toEqual([
      { name: 'Iron Bar', type: 'SMELTING', amount: 2 },
    ]);
  });

  it('throws on 404 without downloading fallback catalogs, and falls back cleanly on 500', async () => {
    const fetch404 = vi.fn().mockResolvedValue({ ok: false, status: 404 });
    vi.stubGlobal('fetch', fetch404);

    await expect(loadResolvedItem('missing-id')).rejects.toThrow('Item not found');
    expect(fetch404).toHaveBeenCalledTimes(1);

    const fetch500 = vi.fn().mockResolvedValue({ ok: false, status: 500 });
    vi.stubGlobal('fetch', fetch500);

    const fallbackItem = await loadResolvedItem('101', {
      allItemsDb: { '101': { hashed_id: '101', name: 'Copper Ore', vendor_price: 2 } },
      marketData: { 'Copper Ore': { avg_3: 10, vol_3: 200 } },
      usageMap: {},
    });

    expect(fallbackItem?.name).toBe('Copper Ore');
    expect(fallbackItem?.market_price).toBe(10);
  });
});

describe('Market tab snapshot & recipe economics', () => {
  it('computes real liquidity cautions, 12% vs 15% tax comparison, spread net, and spike protection', () => {
    const now = Date.parse('2026-12-07T12:00:00.000Z');
    const spikedItem = {
      name: 'Mythic Vial',
      vendor_price: 50,
      avg_3: 100,
      safe_price: 100,
      raw_price: 400,
      raw_avg_3: 400,
      avg_7: 100,
      avg_14: 95,
      avg_30: 80,
      price_adjusted: true,
      price_outlier_rows: 2,
      vol_3: 240,
      vol_7: 600,
      vol_30: 2500,
      stable_vol_3: 180,
      daily_sales_trimmed_avg_30: 78,
      daily_sales_median_30: 70,
      daily_sales_max_30: 320,
      sales_outlier_days_30: 2,
      sales_spike_ratio: 4.1,
      latest_sale_min: 90,
      latest_sale_median: 100,
      latest_sale_max: 210,
      latest_sale_sample_size: 7,
      last_updated: '2026-12-07T10:30:00.000Z',
    };

    const snapshot = buildItemMarketSnapshot(
      spikedItem,
      { barteringPercent: 10, membership: false, isTradeable: true },
      now,
    );

    expect(snapshot).not.toBeNull();
    expect(snapshot!.adjusted).toBe(true);
    expect(snapshot!.lastUpdatedLabel).toBe('1h ago');
    expect(snapshot!.liquidity.label).toBe('Spike risk');
    expect(snapshot!.liquidity.hasVolumeSwings).toBe(true);
    expect(snapshot!.liquidity.hasPriceSwings).toBe(true);
    expect(snapshot!.saleInsight.netMarket).toBeCloseTo(85);
    expect(snapshot!.saleInsight.memberNet).toBeCloseTo(88);
    expect(snapshot!.saleInsight.memberSavings).toBeCloseTo(3);
    expect(snapshot!.saleInsight.vendorPrice).toBeCloseTo(55);
    expect(snapshot!.saleInsight.recommendMarket).toBe(true);

    expect(snapshot!.tradeRange?.sampleSize).toBe(7);
    expect(snapshot!.tradeRange?.medianNet).toBeCloseTo(85);
    expect(snapshot!.tradeRange?.spreadPct).toBeCloseTo(((210 - 90) / 90) * 100);

    expect(snapshot!.priceTrend?.points.map((p) => p.key)).toEqual(['30d', '14d', '7d', 'safe']);
    expect(snapshot!.priceTrend?.spikeDeltaPct).toBeCloseTo(300);
    expect(snapshot!.priceTrend?.trendPct).toBeCloseTo(25);
  });

  it('omits chart and trade range cleanly for untradable items while keeping vendor/bartering math', () => {
    const snapshot = buildItemMarketSnapshot(
      { name: 'Ascendent Cache', vendor_price: 1000 },
      { barteringPercent: 20, membership: true, isTradeable: false },
    );

    expect(snapshot?.saleInsight.isTradeable).toBe(false);
    expect(snapshot?.saleInsight.vendorPrice).toBe(1200);
    expect(snapshot?.saleInsight.vendorBonusGold).toBe(200);
    expect(snapshot?.saleInsight.recommendMarket).toBe(false);
    expect(snapshot?.priceTrend).toBeNull();
    expect(snapshot?.tradeRange).toBeNull();
  });

  it('computes ROI %, cost shares, and full multi-use profit for limited-use recipes', () => {
    const recipeItem = {
      name: 'Wraithbane Recipe',
      type: 'RECIPE',
      recipe: {
        skill: 'alchemy',
        level_required: 90,
        max_uses: 30,
        experience: 1200,
        materials: [
          { item_name: 'Coal Ore', amount: 10 },
          { item_name: 'Shadow Essence', amount: 2 },
        ],
        result: { item_name: 'Wraithbane Potion' },
      },
      recipe_yield: {
        item_name: 'Wraithbane Potion',
        market_price: 1000,
        vendor_price: 50,
      },
    };

    const recipeData = buildRecipeData(recipeItem);
    const econ = buildItemRecipeEconomics(recipeItem, recipeData, {
      allItemsDb: {},
      marketData: {
        'Coal Ore': { avg_3: 20 },
        'Shadow Essence': { avg_3: 150 },
      },
      safePrice: 3000, // 3000 / 30 = 100 per craft
      membership: true, // 1000 * 0.88 = 880 revenue
      barteringPercent: 0,
    });

    expect(econ).not.toBeNull();
    expect(econ!.totalMatCost).toBe(500);
    expect(econ!.recipeCostPerCraft).toBe(100);
    expect(econ!.investment).toBe(600);
    expect(econ!.bestChannel).toBe('market');
    expect(econ!.profit).toBeCloseTo(280);
    expect(econ!.roiPct).toBeCloseTo((280 / 600) * 100);
    expect(econ!.totalProfitAllUses).toBeCloseTo(280 * 30);
    expect(econ!.materials[0].costSharePct).toBeCloseTo((200 / 600) * 100);
    expect(econ!.materials[1].costSharePct).toBeCloseTo((300 / 600) * 100);
  });
});
