"use client";

import { useDeferredValue, useMemo } from "react";
import { useCatalogData } from "@/context/DataContext";
import { getProfileSkillLevel } from "@/lib/profiles";
import { resolveEffectiveLoadout } from "@/lib/loadout";
import {
  SKILL_TO_HOUSING_ACTIVITY,
  formatHours,
  getHousingActivityLabel,
} from "@/lib/housing";
import {
  SUPPORTED_ESSENCE_SKILLS,
  calculateEssenceSession,
  type EssenceSession,
  type EssenceSkillName,
} from "@/lib/essences";
import {
  DEFAULT_TOOL_SELECTIONS,
  SKILLS,
  SkillName,
  SkillProfitRow,
  SkillProfitSettings,
  calculateSkillProfitRows,
  getBuffTotals,
} from "@/lib/skill-profit";
import {
  SALE_MODE_OPTIONS,
  getRankedProfitPerHour,
  getSortValue,
  isExcludedFromTop,
  isLiquid,
  rowMatchesSearch,
  type SkillProfitRowModel,
  type UseSkillProfitCalculationsReturn,
  type UseSkillProfitStateReturn,
} from "../types";

export function useSkillProfitCalculations(state: UseSkillProfitStateReturn): UseSkillProfitCalculationsReturn {
  const { marketData, allItemsDb, itemRegistry, loading } = useCatalogData();

  const {
    settings,
    whatIfOverrides,
    activeSkill,
    sortKey,
    sortDesc,
    searchTokens,
    minVolume,
    hideAboveLevel,
    liquidOnly,
    profitableOnly,
    compactResults,
    visibleRowLimit,
    currentPage,
    pageSize,
    activeProfile,
    configuredProfile,
    preferences,
    profileLabel,
  } = state;

  const loadout = useMemo(
    () =>
      resolveEffectiveLoadout({
        activeProfile,
        preferences,
        overrides: {
          membership: whatIfOverrides.membership,
          conquestRank: whatIfOverrides.conquestRank,
          barteringBoost:
            whatIfOverrides.barteringLevel !== undefined && whatIfOverrides.barteringLevel !== ""
              ? Math.round(Number(whatIfOverrides.barteringLevel) * 0.2)
              : "",
        },
        unconfiguredBaseHours: 8,
      }),
    [activeProfile, preferences, whatIfOverrides.barteringLevel, whatIfOverrides.conquestRank, whatIfOverrides.membership],
  );
  const { housingSummary, baseIdleHours: baseIdleActionHours } = loadout;

  const housingIdleHoursBySkill = useMemo(() => {
    const entries = SKILLS.map((skill) => {
      const activity = SKILL_TO_HOUSING_ACTIVITY[skill];
      return [skill, activity ? Number(housingSummary.idleHours[activity] || 0) : 0] as const;
    });
    return Object.fromEntries(entries) as Partial<Record<SkillName, number>>;
  }, [housingSummary]);

  const rawHousingIdleHoursBySkill = housingIdleHoursBySkill;

  const hasAnyLocationLimitedHousing = housingSummary.locationLimited
    && Object.values(housingIdleHoursBySkill).some((hours) => Number(hours || 0) > 0);

  const idleActionHoursBySkill = useMemo(() => {
    const entries = SKILLS.map((skill) => [
      skill,
      baseIdleActionHours + Number(housingIdleHoursBySkill[skill] || 0),
    ] as const);
    return Object.fromEntries(entries) as Partial<Record<SkillName, number>>;
  }, [baseIdleActionHours, housingIdleHoursBySkill]);

  const essenceSessionsBySkill = useMemo(() => {
    const entries = SUPPORTED_ESSENCE_SKILLS.map((skill) => [
      skill,
      calculateEssenceSession({
        essenceName: settings.essenceBySkill?.[skill] || "",
        skill,
        items: allItemsDb,
        marketData,
        customPrices: preferences.customPrices,
        actionHours: idleActionHoursBySkill[skill] || baseIdleActionHours,
      }),
    ] as const);
    return Object.fromEntries(entries) as Partial<Record<EssenceSkillName, EssenceSession>>;
  }, [
    allItemsDb,
    baseIdleActionHours,
    idleActionHoursBySkill,
    marketData,
    preferences.customPrices,
    settings.essenceBySkill,
  ]);

  const essenceBuffsBySkill = useMemo(() => {
    const result: SkillProfitSettings["essenceBuffsBySkill"] = {};
    for (const skill of SUPPORTED_ESSENCE_SKILLS) {
      const buff = essenceSessionsBySkill[skill]?.buff;
      if (buff) result[skill] = buff;
    }
    return result;
  }, [essenceSessionsBySkill]);

  const essencePricesBySkill = useMemo(() => {
    const result: SkillProfitSettings["essencePricesBySkill"] = {};
    for (const skill of SUPPORTED_ESSENCE_SKILLS) {
      const price = essenceSessionsBySkill[skill]?.price;
      if (price) result[skill] = price;
    }
    return result;
  }, [essenceSessionsBySkill]);

  const activeEssenceCount = SUPPORTED_ESSENCE_SKILLS.filter((skill) => essenceSessionsBySkill[skill]?.active).length;

  const effectiveSettings = useMemo<SkillProfitSettings>(() => {
    const baseTools = configuredProfile
      ? {
          Woodcutting: configuredProfile.tools?.woodcutting ?? "",
          Mining: configuredProfile.tools?.mining ?? "",
          Fishing: configuredProfile.tools?.fishing ?? "",
        }
      : { ...DEFAULT_TOOL_SELECTIONS, ...preferences.skillTools };
    const tools = {
      ...baseTools,
      ...(whatIfOverrides.tools || {}),
    };

    const classMode = whatIfOverrides.classMode || "profile";
    const resolvedClassBonus =
      classMode === "matching"
        ? true
        : classMode === "none" || classMode === "penalty"
          ? false
          : configuredProfile
            ? false
            : preferences.skillClassBonus;
    const resolvedProfileClassName =
      classMode === "penalty"
        ? "Cursed"
        : classMode === "matching" || classMode === "none"
          ? undefined
          : configuredProfile?.className;

    return {
      membership: loadout.effectiveMembership,
      saleMode: settings.saleMode,
      energizingPoolExp: settings.energizingPoolExp,
      ascensionBuffIds: settings.ascensionBuffIds,
      customPrices: preferences.customPrices,
      essenceBySkill: settings.essenceBySkill,
      essenceBuffsBySkill,
      essencePricesBySkill,
      idleActionHoursBySkill,
      tools,
      classBonus: resolvedClassBonus,
      barteringBoost: loadout.effectiveBarteringBoost,
      assaultRank: loadout.effectiveConquestRank,
      profileClassName: resolvedProfileClassName,
    };
  }, [
    configuredProfile,
    essenceBuffsBySkill,
    essencePricesBySkill,
    idleActionHoursBySkill,
    loadout.effectiveBarteringBoost,
    loadout.effectiveConquestRank,
    loadout.effectiveMembership,
    preferences.customPrices,
    preferences.skillClassBonus,
    preferences.skillTools,
    settings.ascensionBuffIds,
    settings.energizingPoolExp,
    settings.essenceBySkill,
    settings.saleMode,
    whatIfOverrides.classMode,
    whatIfOverrides.tools,
  ]);

  const effectiveToolSelections = effectiveSettings.tools;
  const deferredSettings = useDeferredValue(effectiveSettings);

  const rows = useMemo(
    () => calculateSkillProfitRows(
      marketData,
      allItemsDb,
      { ...deferredSettings, housingIdleHoursBySkill },
      [],
      0,
    ),
    [marketData, allItemsDb, deferredSettings, housingIdleHoursBySkill],
  );

  const rowModel = useMemo<SkillProfitRowModel>(() => {
    const topBySkill = new Map<SkillName, SkillProfitRow>();
    let topOverall: SkillProfitRow | null = null;

    for (const row of rows) {
      if (!isExcludedFromTop(row, minVolume)) {
        if (hideAboveLevel && configuredProfile) {
          const playerLevel = getProfileSkillLevel(configuredProfile, row.skill);
          if (playerLevel !== null && row.level > playerLevel) continue;
        }
        const currentSkillTop = topBySkill.get(row.skill);
        if (!currentSkillTop || getRankedProfitPerHour(row) > getRankedProfitPerHour(currentSkillTop)) {
          topBySkill.set(row.skill, row);
        }
        if (!topOverall || getRankedProfitPerHour(row) > getRankedProfitPerHour(topOverall)) {
          topOverall = row;
        }
      }
    }

    const filtered = rows
      .filter((row) => activeSkill === "All" || row.skill === activeSkill)
      .filter((row) => rowMatchesSearch(row, searchTokens))
      .filter((row) => {
        if (!hideAboveLevel || !configuredProfile) return true;
        const playerLevel = getProfileSkillLevel(configuredProfile, row.skill);
        if (playerLevel === null) return true;
        return row.level <= playerLevel;
      })
      .filter((row) => !liquidOnly || isLiquid(row, minVolume))
      .filter((row) => !profitableOnly || getRankedProfitPerHour(row) > 0)
      .sort((a, b) => {
        const sortResult = getSortValue(a, sortKey) > getSortValue(b, sortKey)
          ? 1
          : getSortValue(a, sortKey) < getSortValue(b, sortKey)
            ? -1
            : a.name.localeCompare(b.name);
        return sortDesc ? -sortResult : sortResult;
      });

    const counts = new Map<SkillName, number>();
    for (const row of rows) counts.set(row.skill, (counts.get(row.skill) || 0) + 1);

    return { filtered, topBySkill, topOverall, counts };
  }, [activeSkill, configuredProfile, hideAboveLevel, liquidOnly, minVolume, profitableOnly, rows, searchTokens, sortDesc, sortKey]);

  const activeTopRoute = useMemo(() => {
    if (activeSkill === "All") return rowModel.topOverall;
    return rowModel.topBySkill.get(activeSkill) || rowModel.filtered[0] || null;
  }, [activeSkill, rowModel]);

  const totalPages = Math.max(1, Math.ceil(rowModel.filtered.length / Math.max(1, pageSize)));
  const safePage = Math.max(1, Math.min(currentPage, totalPages));
  const paginatedRows = useMemo(() => {
    const start = (safePage - 1) * pageSize;
    return rowModel.filtered.slice(start, start + pageSize);
  }, [pageSize, rowModel.filtered, safePage]);

  const visibleRows = compactResults
    ? rowModel.filtered.slice(0, visibleRowLimit)
    : rowModel.filtered;
  const hiddenRowCount = Math.max(0, rowModel.filtered.length - visibleRows.length);

  const liquidRouteCount = useMemo(
    () => rowModel.filtered.filter((row) => isLiquid(row, minVolume)).length,
    [minVolume, rowModel.filtered],
  );

  const needsPriceCount = useMemo(
    () => rowModel.filtered.filter((row) => row.essenceActive && row.essenceNeedsPrice).length,
    [rowModel.filtered],
  );

  const buffTotals = useMemo(
    () => getBuffTotals(effectiveSettings, activeSkill !== "Construction", activeSkill),
    [activeSkill, effectiveSettings],
  );

  const housingWindowHours = activeSkill !== "All" ? Number(housingIdleHoursBySkill[activeSkill] || 0) : 0;
  const rawHousingWindowHours = housingWindowHours;
  const hasLocationLimitedHousing = housingSummary.locationLimited && housingWindowHours > 0;

  const appliedHousingWindows = useMemo(() => (
    SKILLS.map((skill) => {
      const activity = SKILL_TO_HOUSING_ACTIVITY[skill];
      const hours = Number(housingIdleHoursBySkill[skill] || 0);
      return {
        skill,
        label: activity ? getHousingActivityLabel(activity) : skill,
        hours,
      };
    })
      .filter((entry) => entry.hours > 0)
      .sort((a, b) => b.hours - a.hours || a.label.localeCompare(b.label))
  ), [housingIdleHoursBySkill]);

  const rawHousingWindows = appliedHousingWindows;

  const visibleHousingWindows = appliedHousingWindows;
  const housingWindowSummary = visibleHousingWindows
    .slice(0, 3)
    .map((entry) => `${entry.label} +${formatHours(entry.hours)}`)
    .join(", ");
  const housingWindowExtraCount = Math.max(0, visibleHousingWindows.length - 3);

  const housingWindowAllValue = !configuredProfile
    ? "Profile needed"
    : visibleHousingWindows.length === 0
      ? "None"
      : visibleHousingWindows.length === 1
        ? `${visibleHousingWindows[0].label} +${formatHours(visibleHousingWindows[0].hours)}`
        : `${visibleHousingWindows.length} housing buffs`;

  const housingWindowAllScope = visibleHousingWindows.length === 0
    ? ""
    : housingSummary.availableAnywhere
      ? housingSummary.mode === "guest" ? " - guest remote, available anywhere" : " - available anywhere"
      : housingSummary.locationLimited
        ? housingSummary.location
          ? housingSummary.mode === "guest" ? ` - guest at ${housingSummary.location}` : ` - at ${housingSummary.location}`
          : housingSummary.mode === "guest" ? " - guest location-limited" : " - location-limited"
        : "";

  const housingWindowAllSub = !configuredProfile
    ? "load a profile"
    : visibleHousingWindows.length === 0
      ? "no profile bonus"
      : `${housingWindowSummary}${housingWindowExtraCount ? `, +${housingWindowExtraCount} more` : ""}${housingWindowAllScope}`;

  const activeSkillActivity = activeSkill !== "All" ? SKILL_TO_HOUSING_ACTIVITY[activeSkill] : undefined;
  const activeSkillHousingLabel = activeSkillActivity
    ? getHousingActivityLabel(activeSkillActivity)
    : activeSkill !== "All" ? activeSkill : "";
  const activeSkillHousingHours = activeSkill !== "All"
    ? housingWindowHours
    : 0;

  const housingWindowSub = !configuredProfile
    ? "profile needed"
    : housingWindowHours <= 0
      ? "no profile bonus"
      : housingSummary.availableAnywhere
        ? housingSummary.mode === "guest" ? "guest remote, available anywhere" : "available anywhere"
        : housingSummary.mode === "guest"
          ? housingSummary.location ? `guest at ${housingSummary.location}` : "guest location-limited"
          : housingSummary.location ? `at ${housingSummary.location}` : "location-limited";

  const lastUpdated = marketData?._meta?.last_updated;
  const marketAgeMinutes = lastUpdated
    ? Math.max(0, Math.floor((Date.now() - new Date(lastUpdated).getTime()) / 60000))
    : null;

  const saleModeLabel = SALE_MODE_OPTIONS.find((option) => option.value === (settings.saleMode || "best"))?.label || "Auto";
  const scopeLabel = activeSkill === "All" ? "All skills" : activeSkill;

  return {
    isLoading: Boolean(loading && (!marketData || !allItemsDb)),
    rows,
    rowModel,
    activeTopRoute,
    visibleRows,
    paginatedRows,
    totalPages,
    hiddenRowCount,
    liquidRouteCount,
    needsPriceCount,
    effectiveSettings,
    effectiveToolSelections,
    buffTotals,
    marketData,
    allItemsDb,
    itemRegistry,
    marketAgeMinutes,
    profileLabel,
    scopeLabel,
    saleModeLabel,
    housingSummary,
    housingIdleHoursBySkill,
    rawHousingIdleHoursBySkill,
    baseIdleActionHours,
    idleActionHoursBySkill,
    appliedHousingWindows,
    rawHousingWindows,
    visibleHousingWindows,
    activeSkillHousingHours,
    activeSkillHousingLabel,
    housingWindowSub,
    housingWindowAllValue,
    housingWindowAllSub,
    hasAnyLocationLimitedHousing,
    essenceSessionsBySkill,
    activeEssenceCount,
    searchTokens,
  };
}
