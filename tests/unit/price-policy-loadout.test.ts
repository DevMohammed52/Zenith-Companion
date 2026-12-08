import { describe, expect, it } from "vitest";
import { ALCHEMY_ITEMS, getMerchantBuyPrice, VIAL_COSTS } from "@/constants";
import {
  applyBarteringBoost,
  getMarketTaxMultiplier,
  getMarketTaxRate,
  resolveUnitPrice,
} from "@/lib/market-pricing";
import { resolveActivitySessionHours, resolveEffectiveLoadout } from "@/lib/loadout";
import { createDefaultProfile } from "@/lib/profiles";
import { getItemTrueValueBreakdown } from "@/lib/ev-logic";
import { calculateCraftingQueuePlan } from "@/lib/crafting-queue";
import { calculateAlchemyBuffTotals, calculateAlchemyRow, getAlchemyItemPrice } from "@/lib/alchemy-profit";
import { calculateMythicCatalogRows, getMythicMarketAverage, resolveMythicPrice, type MythicRecipe } from "@/lib/mythic-alchemy";
import { calculateSkillProfitRow, getPrice, SKILL_RECIPES } from "@/lib/skill-profit";
import { calculateForgePlanner, getForgeAcquisitionPrice, type ForgeRecipeOption } from "@/lib/forge-planner";
import {
  calculateLessonMaterialEfficiency,
  calculateProjectedLevel,
  calculateSessionBatchCapacity,
  detectProfileForgeAscension,
  detectProfileForgeLevel,
  detectProfileForgeXp,
  getDefaultForgeSessionDuration,
} from "@/app/forge/hooks/useForgeLessons";

describe("Candidate 3 Golden Math & Policy Invariance", () => {
  it("ev-logic preserves exact direct sell, chest EV, and recipe craft valuation", () => {
    const marketData = {
      "Sunstone Dust": { price: 1000, vendor_price: 50 },
      "Moonlight Dust": { avg_3: 5000, avg_7: 200, avg_14: 200, avg_30: 200 }, // spike guarded to ~200
      "Guild Box": { price: 100, vendor_price: 20 },
      "Sword Blueprint": { price: 150, vendor_price: 10 },
      "Iron Sword": { price: 1000, vendor_price: 120 },
    };
    const db = {
      "Sunstone Dust": { name: "Sunstone Dust", vendor_price: 50, is_tradeable: true },
      "Moonlight Dust": { name: "Moonlight Dust", vendor_price: 25, is_tradeable: true },
      "Guild Box": {
        name: "Guild Box",
        vendor_price: 20,
        is_tradeable: true,
        loot_table: [
          { name: "Sunstone Dust", chance: 50, quantity: 2 },
          { name: "Moonlight Dust", chance: 25, quantity: 1 },
        ],
      },
      "Iron Sword": { name: "Iron Sword", vendor_price: 120, is_tradeable: true },
      "Sword Blueprint": {
        name: "Sword Blueprint",
        type: "RECIPE",
        vendor_price: 10,
        is_tradeable: true,
        recipe: {
          max_uses: 5,
          result: { item_name: "Iron Sword" },
          ingredients: [{ name: "Sunstone Dust", quantity: 1 }],
        },
      },
      "Soulbound Relic": { name: "Soulbound Relic", vendor_price: 400, is_tradeable: false },
    };

    const opts = {
      customPrices: { "Sunstone Dust": 800 },
      marketTaxMultiplier: 0.88,
      barteringBoost: 10,
    };

    const direct = getItemTrueValueBreakdown("Sunstone Dust", marketData, db, 0, opts);
    expect(direct.chosenPath).toBe("market");
    expect(direct.marketNet).toBeCloseTo(800 * 0.88, 6);
    expect(direct.vendorNet).toBeCloseTo(50 * 1.1, 6);
    expect(direct.value).toBeCloseTo(800 * 0.88, 6);

    const chest = getItemTrueValueBreakdown("Guild Box", marketData, db, 0, opts);
    expect(chest.chosenPath).toBe("chest_ev");
    const expectedMoonlight = 200 * 0.88;
    const expectedChestEv = 0.5 * 2 * (800 * 0.88) + 0.25 * 1 * expectedMoonlight;
    expect(chest.value).toBeCloseTo(expectedChestEv, 6);

    const recipe = getItemTrueValueBreakdown("Sword Blueprint", marketData, db, 0, opts);
    expect(recipe.chosenPath).toBe("recipe_craft");
    const expectedCraft = Math.max(0, 1000 * 0.88 - 800) * 5;
    expect(recipe.value).toBeCloseTo(expectedCraft, 6);

    const soulbound = getItemTrueValueBreakdown("Soulbound Relic", marketData, db, 0, opts);
    expect(soulbound.chosenPath).toBe("vendor");
    expect(soulbound.value).toBeCloseTo(440, 6);
  });

  it("crafting-queue preserves exact acquisition & sale precedence and totals", () => {
    const [recipeName, recipe] = Object.entries(ALCHEMY_ITEMS)[0];
    const firstMaterial = Object.keys(recipe.materials)[0];
    const vialCost = getMerchantBuyPrice(recipe.vial) || VIAL_COSTS[recipe.vial] || 10;

    const marketData = {
      [recipeName]: { price: 5000, vendor_price: 200 },
      [firstMaterial]: { price: 300 },
      [recipe.vial]: { price: 999 }, // merchant price wins over market for acquisition
    };
    const items = {
      [recipeName]: { name: recipeName, vendor_price: 200, is_tradeable: true },
      [firstMaterial]: { name: firstMaterial, is_tradeable: true },
    };

    const plan = calculateCraftingQueuePlan(
      { [recipeName]: 2 },
      marketData,
      items,
      { membership: true, barteringBoost: 10, customPrices: { [firstMaterial]: 250 } },
    );

    expect(plan.totalCrafts).toBe(2);
    expect(plan.entries[0]?.vialCostEach).toBe(vialCost);
    expect(plan.entries[0]?.bestSaleSource).toBe("market");
    expect(plan.entries[0]?.netRevenueEach).toBeCloseTo(5000 * 0.88, 6);
    expect(plan.shoppingList.find((r) => r.name === firstMaterial)?.unitPrice).toBe(250);
  });

  it("alchemy-profit preserves custom/market/vial fallback, tax, bartering, and class penalties", () => {
    const [vialName, vialPrice] = Object.entries(VIAL_COSTS)[0];
    const marketData = {
      "Crimson Leaf": { price: 100 },
      "Azure Potion": { price: 1000, vendor_price: 400 },
    };
    const itemDatabase = {
      "Crimson Leaf": { name: "Crimson Leaf", vendor_price: 10 },
      "Azure Potion": { name: "Azure Potion", vendor_price: 400 },
    };

    expect(getAlchemyItemPrice("Crimson Leaf", marketData, { "Crimson Leaf": 120 })).toEqual({
      price: 120,
      source: "custom",
    });
    expect(getAlchemyItemPrice("Crimson Leaf", marketData, {})).toEqual({
      price: 100,
      source: "market",
    });
    expect(getAlchemyItemPrice(vialName, marketData, {})).toEqual({
      price: vialPrice,
      source: "vendor",
    });
    expect(getAlchemyItemPrice("Nonexistent Herb", marketData, {})).toEqual({
      price: 0,
      source: "missing",
    });

    const buffs = calculateAlchemyBuffTotals({
      membership: true,
      alchemistClass: true,
      penaltyClass: false,
      assaultRank: "second",
      ascensionBuffIds: [],
      energizingPoolExp: 5,
    });
    expect(buffs.marketTaxRate).toBe(0.12);
    expect(buffs.marketTaxMultiplier).toBe(0.88);
    expect(buffs.efficiencyBonus).toBeGreaterThan(0);

    const row = calculateAlchemyRow({
      name: "Azure Potion",
      recipe: { materials: { "Crimson Leaf": 2 }, vial: vialName, level: 10, time: 60 },
      marketData,
      itemDatabase,
      customPrices: {},
      ownedMaterials: {},
      ownedCostMode: false,
      buffTotals: buffs,
      barteringBoost: 15,
      sessionHours: 8,
    });

    expect(row.marketNet).toBeCloseTo(1000 * 0.88, 6);
    expect(row.vendorNet).toBeCloseTo(400 * 1.15, 6);
    expect(row.craftRevenue).toBeCloseTo(880, 6);
    expect(row.cost).toBeCloseTo(200 + vialPrice, 6);
    expect(row.profit).toBeCloseTo(880 - (200 + vialPrice), 6);
  });

  it("mythic-alchemy preserves 3d/7d/14d/30d/guarded/merchant/vendor precedence and batch EV", () => {
    const marketData = {
      "Guarded Item": { avg_3: 9000, avg_7: 200, avg_14: 200, avg_30: 200 },
      "Three Day Item": { price: 320, avg_7: 300 },
      "Fourteen Day Item": { avg_14: 140, avg_30: 120 },
      "Thirty Day Item": { avg_30: 95 },
      "Test Mythic Elixir": { price: 10000, vendor_price: 3000 },
    };
    const itemsByName = {
      "Test Mythic Elixir": { name: "Test Mythic Elixir", vendor_price: 3000, is_tradeable: true },
      "Rare Herb": { name: "Rare Herb", vendor_price: 45 },
    };

    expect(getMythicMarketAverage("Guarded Item", marketData).source).toBe("guarded");
    expect(getMythicMarketAverage("Three Day Item", marketData)).toEqual({ price: 320, source: "3d" });
    expect(getMythicMarketAverage("Fourteen Day Item", marketData)).toEqual({ price: 140, source: "14d" });
    expect(getMythicMarketAverage("Thirty Day Item", marketData)).toEqual({ price: 95, source: "30d" });

    expect(
      resolveMythicPrice({
        itemName: "Rare Herb",
        localOverride: 77,
        allowVendorFallback: true,
        settingsPrices: { "Rare Herb": 88 },
        marketData,
        itemsByName,
      }),
    ).toEqual({ price: 77, source: "custom", settingsPrice: 0 });

    expect(
      resolveMythicPrice({
        itemName: "Rare Herb",
        localOverride: null,
        allowVendorFallback: true,
        settingsPrices: { "Rare Herb": 88 },
        marketData,
        itemsByName,
      }),
    ).toEqual({ price: 88, source: "settings", settingsPrice: 88 });

    expect(
      resolveMythicPrice({
        itemName: "Rare Herb",
        localOverride: null,
        allowVendorFallback: true,
        settingsPrices: {},
        marketData,
        itemsByName,
      }),
    ).toEqual({ price: 45, source: "vendor", settingsPrice: 0 });

    const recipe: MythicRecipe = {
      resultName: "Test Mythic Elixir",
      recipeName: "Recipe: Test Mythic Elixir",
      searchText: "test mythic elixir",
      level: 90,
      maxUses: 30,
      experience: 500,
      speedExp: 50,
      category: "potion",
      recipeQuality: "MYTHIC",
      resultQuality: "MYTHIC",
      recipeTradeable: true,
      materials: [{ name: "Rare Herb", qty: 4 }],
    };

    const [catalogRow] = calculateMythicCatalogRows({
      mythicRecipes: [recipe],
      activeRecipeNames: [],
      settingsPrices: { "Recipe: Test Mythic Elixir": 3000 },
      marketData,
      itemsByName,
      buffTotals: calculateAlchemyBuffTotals({
        membership: true,
        alchemistClass: false,
        penaltyClass: false,
        assaultRank: "none",
        ascensionBuffIds: [],
        energizingPoolExp: 0,
      }),
      barteringBoost: 20,
      includeRecipeCost: true,
    });

    expect(catalogRow.recipeCostPerCraft).toBeCloseTo(100, 6);
    expect(catalogRow.materialCost).toBeCloseTo(180, 6);
    expect(catalogRow.revenue).toBeCloseTo(8800, 6);
    expect(catalogRow.vendorRevenue).toBeCloseTo(3600, 6);
    expect(catalogRow.bestPath).toBe("MARKET");
    expect(catalogRow.profit).toBeCloseTo(8800 - 280, 6);
  });

  it("skill-profit preserves scenario -> custom -> market -> merchant -> vendor precedence and profit/hr", () => {
    const sampleRecipe = SKILL_RECIPES[0];
    const marketData = {
      [sampleRecipe.name]: { price: 500, vendor_price: 100, vol_3: 200 },
    };
    const items = {
      [sampleRecipe.name]: { name: sampleRecipe.name, vendor_price: 100 },
    };

    expect(
      getPrice(sampleRecipe.name, marketData, items, { [sampleRecipe.name]: 600 }, { [sampleRecipe.name]: 700 }),
    ).toEqual({ value: 700, source: "scenario", adjusted: false });
    expect(getPrice(sampleRecipe.name, marketData, items, { [sampleRecipe.name]: 600 }, {})).toEqual({
      value: 600,
      source: "custom",
      adjusted: false,
    });
    expect(getPrice(sampleRecipe.name, marketData, items, {}, {})).toEqual({
      value: 500,
      source: "market",
      adjusted: false,
    });

    const row = calculateSkillProfitRow(sampleRecipe, marketData, items, {
      membership: true,
      classBonus: false,
      assaultRank: "none",
      barteringBoost: 10,
      energizingPoolExp: 0,
      tools: { Woodcutting: "None", Mining: "None", Fishing: "None" },
      ascensionBuffIds: [],
      customPrices: {},
      saleMode: "best",
    });

    expect(row.marketRevenue).toBeCloseTo(500 * 0.88, 6);
    expect(row.vendorRevenue).toBeCloseTo(100 * 1.1, 6);
    expect(row.netRevenue).toBeCloseTo(440, 6);
  });

  it("forge-planner preserves custom/market/vendor price order and output valuation", () => {
    const recipeOption: ForgeRecipeOption = {
      recipeName: "Recipe: Mythril Blade",
      resultName: "Mythril Blade",
      resultType: "WEAPON",
      quality: "LEGENDARY",
      imageUrl: "",
      resultImageUrl: "",
      description: "",
      levelRequired: 50,
      maxUses: 10,
      isTradeable: true,
      forgeExpEach: 250,
      strengthExpEach: 12,
      sourceSummary: "",
      materials: [{ name: "Mythril Bar", quantity: 3, imageUrl: "", quality: "REFINED", sourceSummary: "" }],
      searchText: "mythril blade",
    };
    const marketData = {
      "Recipe: Mythril Blade": { price: 1000 },
      "Mythril Bar": { price: 200 },
      "Mythril Blade": { price: 2000, vendor_price: 500 },
    };
    const items = {
      "Mythril Blade": { name: "Mythril Blade", vendor_price: 500, is_tradeable: true },
    };

    expect(getForgeAcquisitionPrice("Mythril Bar", marketData, items, { "Mythril Bar": 150 })).toEqual({
      value: 150,
      source: "custom",
    });

    const summary = calculateForgePlanner(
      [{ recipeName: "Recipe: Mythril Blade", quantity: 10, ownedRecipes: 0 }],
      { "Mythril Bar": 5 },
      [recipeOption],
      marketData,
      items,
      { membership: true, barteringBoost: 20, customPrices: {} },
    );

    expect(summary.totalCrafts).toBe(10);
    expect(summary.totalMissingCost).toBeCloseTo((30 - 5) * 200 + 1000, 6);
    expect(summary.totalOutputValue).toBeCloseTo(10 * 2000 * 0.88, 6);
    expect(summary.projectedNet).toBeCloseTo(summary.totalOutputValue - summary.totalMissingCost, 6);
  });

  it("forge-lessons preserves idle hours caps, profile detection, and EXP projection math", () => {
    expect(getDefaultForgeSessionDuration({ kind: "alt" }, true)).toEqual({ hours: 6, minutes: 0 });
    expect(getDefaultForgeSessionDuration({ kind: "alt" }, false)).toEqual({ hours: 4, minutes: 0 });
    expect(getDefaultForgeSessionDuration({ kind: "main" }, true)).toEqual({ hours: 8, minutes: 0 });
    expect(getDefaultForgeSessionDuration({ kind: "main" }, false)).toEqual({ hours: 6, minutes: 0 });
    expect(getDefaultForgeSessionDuration({ kind: "alt", className: "Banished" }, false)).toEqual({
      hours: 6,
      minutes: 0,
    });
    expect(getDefaultForgeSessionDuration({ kind: "alt", className: "Banished" }, true)).toEqual({
      hours: 8,
      minutes: 0,
    });
    expect(getDefaultForgeSessionDuration(null, false)).toEqual({ hours: 6, minutes: 0 });

    const profile = { skills: { forge: { level: 74, ascension: 2, experience: 12345 } } };
    expect(detectProfileForgeLevel(profile)).toBe(74);
    expect(detectProfileForgeAscension(profile)).toBe(2);
    expect(detectProfileForgeXp(profile)).toBe(12345);

    const eff = calculateLessonMaterialEfficiency(
      {
        id: "test-ingot",
        name: "Test Ingot",
        category: "BARS",
        quality: "STANDARD",
        reqLvl: 70,
        baseExp: 100,
        marketPrice: 400,
        timeSeconds: 10,
      },
      74,
      1.25,
    );
    expect(eff.effectiveExp).toBeGreaterThan(0);
    expect(calculateSessionBatchCapacity(3600, eff.timeSeconds)).toBeGreaterThan(0);
    expect(calculateProjectedLevel(74, 0, 50000).projectedLevel).toBeGreaterThanOrEqual(74);
  });

  it("PricePolicy and Loadout resolve taxes, starter fallback bartering, and temporary What-If overrides", () => {
    expect(getMarketTaxRate(true)).toBe(0.12);
    expect(getMarketTaxRate(false)).toBe(0.15);
    expect(getMarketTaxMultiplier(true)).toBe(0.88);
    expect(getMarketTaxMultiplier(false)).toBe(0.85);
    expect(applyBarteringBoost(100, 15)).toBeCloseTo(115, 6);

    const directUnit = resolveUnitPrice({
      itemName: "Iron Ore",
      order: ["scenario", "custom", "market", "vendor"],
      customPrices: { "Iron Ore": 42 },
      marketData: { "Iron Ore": { price: 99 } },
    });
    expect(directUnit).toEqual({
      value: 42,
      source: "custom",
      adjusted: false,
      marketDetail: "none",
    });

    const starter = createDefaultProfile("Main Character");
    const starterLoadout = resolveEffectiveLoadout({
      activeProfile: starter,
      preferences: { membership: false, barteringBoost: 12, assaultRank: "third" },
    });
    expect(starterLoadout.hasConfiguredProfile).toBe(false);
    expect(starterLoadout.effectiveBarteringBoost).toBe(12);
    expect(starterLoadout.effectiveConquestRank).toBe("third");
    expect(starterLoadout.taxMultiplier).toBe(0.85);

    const configured = {
      ...starter,
      name: "D3xvGh0st",
      className: "Alchemist",
      boosts: { ...starter.boosts, barteringLevel: 50, conquestRank: "first" as const },
    };
    const whatIfLoadout = resolveEffectiveLoadout({
      activeProfile: configured,
      preferences: { membership: false, barteringBoost: 0, assaultRank: "none" },
      overrides: { membership: true, barteringBoost: 18, conquestRank: "second" },
    });
    expect(whatIfLoadout.hasConfiguredProfile).toBe(true);
    expect(whatIfLoadout.effectiveMembership).toBe(true);
    expect(whatIfLoadout.hasMembershipOverride).toBe(true);
    expect(whatIfLoadout.taxMultiplier).toBe(0.88);
    expect(whatIfLoadout.effectiveBarteringBoost).toBe(18);
    expect(whatIfLoadout.profileBarteringBoost).toBe(10);
    expect(whatIfLoadout.effectiveConquestRank).toBe("second");

    const session = resolveActivitySessionHours({
      loadout: whatIfLoadout,
      activity: "alchemy",
      rigLabel: "Distillation Rig",
    });
    expect(session.defaultSessionHours).toBe(8);
  });
});
