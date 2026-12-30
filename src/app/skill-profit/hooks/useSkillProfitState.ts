"use client";

import { useCallback, useDeferredValue, useEffect, useMemo, useRef, useState } from "react";
import { PREFERENCE_STORAGE_KEY, usePreferences } from "@/lib/preferences";
import { resolveEffectiveLoadout } from "@/lib/loadout";
import {
  getProfileSkillLevel,
  getProfileStorageKey,
  readProfileScopedStorage,
  shouldUseLegacyProfileStorageFallback,
  useProfiles,
} from "@/lib/profiles";
import {
  DEFAULT_PAGE_SIZE,
  DEFAULT_SETTINGS,
  DEFAULT_STATE,
  DEFAULT_TOOL_SELECTIONS,
  MOBILE_RESULT_BATCH_SIZE,
  STORAGE_KEY,
  getSearchTokens,
  type DropdownLayer,
  type PersistedState,
  type RateMode,
  type SkillProfitClassOverride,
  type SkillProfitWhatIfOverrides,
  type UseSkillProfitStateReturn,
  type ViewMode,
} from "../types";
import {
  SKILLS,
  type AssaultRank,
  type SaleMode,
  type SkillName,
  type SkillProfitRow,
  type SkillProfitSettings,
  type SkillProfitSortKey,
  type ToolSkill,
} from "@/lib/skill-profit";
import type { EssenceSkillName } from "@/lib/essences";

export function useSkillProfitState(): UseSkillProfitStateReturn {
  const { preferences } = usePreferences();
  const { activeProfile, loaded: profilesLoaded } = useProfiles();
  const baseLoadout = useMemo(
    () => resolveEffectiveLoadout({ activeProfile, preferences, unconfiguredBaseHours: 8 }),
    [activeProfile, preferences],
  );
  const configuredProfile = baseLoadout.configuredProfile;

  const [settings, setSettings] = useState<SkillProfitSettings>(DEFAULT_STATE.settings);
  const [whatIfOverrides, setWhatIfOverrides] = useState<SkillProfitWhatIfOverrides>({});
  const [activeSkill, setActiveSkill] = useState<SkillName | "All">(DEFAULT_STATE.activeSkill);
  const [sortKey, setSortKey] = useState<SkillProfitSortKey>(DEFAULT_STATE.sortKey);
  const [sortDesc, setSortDesc] = useState(DEFAULT_STATE.sortDesc);
  const [searchTerm, setSearchTerm] = useState(DEFAULT_STATE.searchTerm);
  const [minVolume, setMinVolume] = useState(DEFAULT_STATE.minVolume);
  const [poolExpDraft, setPoolExpDraft] = useState(String(DEFAULT_SETTINGS.energizingPoolExp));
  const [minVolumeDraft, setMinVolumeDraft] = useState(String(DEFAULT_STATE.minVolume));
  const [ascensionOpen, setAscensionOpen] = useState(DEFAULT_STATE.ascensionOpen);
  const [essenceOpen, setEssenceOpen] = useState(DEFAULT_STATE.essenceOpen);
  const [mobileSetupOpen, setMobileSetupOpen] = useState(false);
  const [compactResults, setCompactResults] = useState(false);
  const [visibleRowLimit, setVisibleRowLimit] = useState(MOBILE_RESULT_BATCH_SIZE);
  const [hideAboveLevel, setHideAboveLevel] = useState(DEFAULT_STATE.hideAboveLevel);
  const [liquidOnly, setLiquidOnly] = useState(false);
  const [profitableOnly, setProfitableOnly] = useState(false);
  const [rateMode, setRateMode] = useState<RateMode>("hourly");
  const [viewMode, setViewMode] = useState<ViewMode>("table");
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [currentPage, setCurrentPage] = useState(1);
  const [pageSize, setPageSize] = useState(DEFAULT_PAGE_SIZE);
  const [loadedStoredState, setLoadedStoredState] = useState(false);
  const [storageReloadTick, setStorageReloadTick] = useState(0);
  const [selectedRow, setSelectedRow] = useState<SkillProfitRow | null>(null);
  const [activeDropdownLayer, setActiveDropdownLayer] = useState<DropdownLayer | null>(null);
  const loadedStorageKeyRef = useRef<string | null>(null);

  const storageScopeId = activeProfile?.id || null;
  const activeProfileId = storageScopeId;
  const storageKey = useMemo(
    () => getProfileStorageKey(STORAGE_KEY, storageScopeId),
    [storageScopeId],
  );

  const deferredSearchTerm = useDeferredValue(searchTerm);
  const searchTokens = useMemo(
    () => getSearchTokens(deferredSearchTerm.trim().toLowerCase()),
    [deferredSearchTerm],
  );

  const profileBarteringLevel = configuredProfile
    ? Number(configuredProfile.boosts?.barteringLevel === "" ? 0 : (configuredProfile.boosts?.barteringLevel ?? 0))
    : Math.min(100, Math.max(0, Math.round(Number(preferences.barteringBoost || 0) / 0.2)));
  const targetBarteringLevel =
    whatIfOverrides.barteringLevel !== undefined && whatIfOverrides.barteringLevel !== ""
      ? Number(whatIfOverrides.barteringLevel)
      : profileBarteringLevel;
  const profileIdForBarterRef = useRef<string | null>(null);
  const [barteringLevelDraft, setBarteringLevelDraft] = useState(() => String(targetBarteringLevel));

  const setDropdownLayerOpen = useCallback((layer: DropdownLayer, open: boolean) => {
    setActiveDropdownLayer((current) => {
      if (open) return layer;
      return current === layer ? null : current;
    });
  }, []);

  const handleToolPickerOpenChange = useCallback((open: boolean) => {
    setDropdownLayerOpen("tools", open);
  }, [setDropdownLayerOpen]);

  const handleEssencePickerOpenChange = useCallback((open: boolean) => {
    setDropdownLayerOpen("essences", open);
  }, [setDropdownLayerOpen]);

  const handleCommandPickerOpenChange = useCallback((open: boolean) => {
    setDropdownLayerOpen("command", open);
  }, [setDropdownLayerOpen]);

  // Sync draft inputs when switching profiles or restoring stored values
  useEffect(() => {
    if (profileIdForBarterRef.current !== activeProfileId) {
      profileIdForBarterRef.current = activeProfileId;
      setBarteringLevelDraft(String(targetBarteringLevel));
    } else if (configuredProfile) {
      setBarteringLevelDraft(String(targetBarteringLevel));
    }
  }, [activeProfileId, configuredProfile, targetBarteringLevel]);

  useEffect(() => {
    setPoolExpDraft(String(settings.energizingPoolExp));
  }, [settings.energizingPoolExp]);

  useEffect(() => {
    setMinVolumeDraft(String(minVolume));
  }, [minVolume]);

  // Responsive media query for compact results
  useEffect(() => {
    const media = window.matchMedia("(max-width: 860px)");
    const syncCompactResults = () => setCompactResults(media.matches);
    syncCompactResults();
    media.addEventListener("change", syncCompactResults);
    return () => media.removeEventListener("change", syncCompactResults);
  }, []);

  // Multi-tab storage event synchronization
  useEffect(() => {
    const legacyFallback = shouldUseLegacyProfileStorageFallback(configuredProfile);
    const handleStorage = (event: StorageEvent) => {
      if (
        event.key === null ||
        event.key === storageKey ||
        (legacyFallback && event.key === STORAGE_KEY) ||
        event.key === PREFERENCE_STORAGE_KEY
      ) {
        setStorageReloadTick((tick) => tick + 1);
      }
    };
    window.addEventListener("storage", handleStorage);
    return () => window.removeEventListener("storage", handleStorage);
  }, [configuredProfile, storageKey]);

  // Hydration from Local Storage
  useEffect(() => {
    if (!profilesLoaded) return;
    loadedStorageKeyRef.current = null;
    setLoadedStoredState(false);

    let nextSettings = DEFAULT_STATE.settings;
    let nextWhatIfOverrides: SkillProfitWhatIfOverrides = {};
    let nextActiveSkill = DEFAULT_STATE.activeSkill;
    let nextSortKey = DEFAULT_STATE.sortKey;
    let nextSortDesc = DEFAULT_STATE.sortDesc;
    let nextSearchTerm = DEFAULT_STATE.searchTerm;
    let nextMinVolume = DEFAULT_STATE.minVolume;
    let nextAscensionOpen = DEFAULT_STATE.ascensionOpen;
    let nextEssenceOpen = DEFAULT_STATE.essenceOpen;
    let nextHideAboveLevel = DEFAULT_STATE.hideAboveLevel;
    let nextLiquidOnly = Boolean(DEFAULT_STATE.liquidOnly);
    let nextProfitableOnly = Boolean(DEFAULT_STATE.profitableOnly);
    let nextRateMode: RateMode = DEFAULT_STATE.rateMode || "hourly";
    let nextViewMode: ViewMode = DEFAULT_STATE.viewMode || "table";
    let nextPageSize = DEFAULT_STATE.pageSize || DEFAULT_PAGE_SIZE;

    try {
      const stored = readProfileScopedStorage(STORAGE_KEY, configuredProfile);
      if (stored) {
        const parsed = JSON.parse(stored);
        if (typeof parsed === "object" && parsed !== null && !Array.isArray(parsed)) {
          if (parsed.settings && typeof parsed.settings === "object" && !Array.isArray(parsed.settings)) {
            nextSettings = {
              ...DEFAULT_SETTINGS,
              ...parsed.settings,
              tools: { ...DEFAULT_TOOL_SELECTIONS, ...parsed.settings.tools },
              essenceBySkill: { ...DEFAULT_SETTINGS.essenceBySkill, ...parsed.settings.essenceBySkill },
              customPrices: DEFAULT_SETTINGS.customPrices,
            };
          }
          if (parsed.whatIfOverrides && typeof parsed.whatIfOverrides === "object" && !Array.isArray(parsed.whatIfOverrides)) {
            nextWhatIfOverrides = parsed.whatIfOverrides;
          }
          if (parsed.activeSkill) nextActiveSkill = parsed.activeSkill;
          if (parsed.sortKey) nextSortKey = parsed.sortKey === "roi" ? "profitEach" : parsed.sortKey;
          if (typeof parsed.sortDesc === "boolean") nextSortDesc = parsed.sortDesc;
          if (typeof parsed.searchTerm === "string") nextSearchTerm = parsed.searchTerm;
          if (typeof parsed.minVolume === "number" && Number.isFinite(parsed.minVolume)) {
            nextMinVolume = parsed.minVolume;
          }
          if (typeof parsed.ascensionOpen === "boolean") nextAscensionOpen = parsed.ascensionOpen;
          if (typeof parsed.essenceOpen === "boolean") nextEssenceOpen = parsed.essenceOpen;
          if (typeof parsed.hideAboveLevel === "boolean") nextHideAboveLevel = parsed.hideAboveLevel;
          if (typeof parsed.liquidOnly === "boolean") nextLiquidOnly = parsed.liquidOnly;
          if (typeof parsed.profitableOnly === "boolean") nextProfitableOnly = parsed.profitableOnly;
          if (parsed.rateMode === "hourly" || parsed.rateMode === "session") nextRateMode = parsed.rateMode;
          if (parsed.viewMode === "table" || parsed.viewMode === "cards") nextViewMode = parsed.viewMode;
          if (typeof parsed.pageSize === "number" && [15, 25, 50].includes(parsed.pageSize)) {
            nextPageSize = parsed.pageSize;
          }
        }
      }
    } catch {
      // Ignore parse or storage errors
    }

    if (typeof window !== "undefined") {
      const params = new URLSearchParams(window.location.search);
      const urlSkill = params.get("skill");
      if (urlSkill && (urlSkill === "All" || (SKILLS as readonly string[]).includes(urlSkill))) {
        nextActiveSkill = urlSkill as SkillName | "All";
      }
      const urlSearch = params.get("search") || params.get("q");
      if (urlSearch !== null) nextSearchTerm = urlSearch;
      const urlSell = params.get("sell");
      if (urlSell === "best" || urlSell === "market" || urlSell === "vendor") {
        nextSettings = { ...nextSettings, saleMode: urlSell as SaleMode };
      }
      const urlRate = params.get("rate");
      if (urlRate === "hourly" || urlRate === "session") nextRateMode = urlRate;
      if (params.get("liquid") === "1") nextLiquidOnly = true;
      if (params.get("profitable") === "1") nextProfitableOnly = true;
    }

    setSettings(nextSettings);
    setWhatIfOverrides(nextWhatIfOverrides);
    setActiveSkill(nextActiveSkill);
    setSortKey(nextSortKey);
    setSortDesc(nextSortDesc);
    setSearchTerm(nextSearchTerm);
    setMinVolume(nextMinVolume);
    setAscensionOpen(nextAscensionOpen);
    setEssenceOpen(nextEssenceOpen);
    setHideAboveLevel(nextHideAboveLevel);
    setLiquidOnly(nextLiquidOnly);
    setProfitableOnly(nextProfitableOnly);
    setRateMode(nextRateMode);
    setViewMode(nextViewMode);
    setPageSize(nextPageSize);
    setCurrentPage(1);

    const timer = setTimeout(() => {
      loadedStorageKeyRef.current = storageKey;
      setLoadedStoredState(true);
    }, 0);

    return () => clearTimeout(timer);
  }, [activeProfileId, profilesLoaded, storageKey, storageReloadTick]);

  // Debounced Local Storage Persistence
  useEffect(() => {
    if (!profilesLoaded || !loadedStoredState) return;
    if (loadedStorageKeyRef.current !== storageKey) return;
    const payload: PersistedState = {
      settings,
      whatIfOverrides,
      activeSkill,
      sortKey,
      sortDesc,
      searchTerm,
      minVolume,
      ascensionOpen,
      essenceOpen,
      hideAboveLevel,
      liquidOnly,
      profitableOnly,
      rateMode,
      viewMode,
      pageSize,
    };
    const timeout = window.setTimeout(() => {
      try {
        localStorage.setItem(storageKey, JSON.stringify(payload));
      } catch {
        // Ignore storage errors (Safari Private Browsing or quota exceeded)
      }
    }, 200);
    return () => window.clearTimeout(timeout);
  }, [activeSkill, ascensionOpen, essenceOpen, hideAboveLevel, liquidOnly, loadedStoredState, minVolume, pageSize, profitableOnly, profilesLoaded, rateMode, searchTerm, settings, sortDesc, sortKey, storageKey, viewMode, whatIfOverrides]);

  // Shareable URL filter sync via replaceState (no browser history spam)
  useEffect(() => {
    if (!loadedStoredState || typeof window === "undefined") return;
    const params = new URLSearchParams(window.location.search);
    if (activeSkill !== "All") params.set("skill", activeSkill);
    else params.delete("skill");
    if (deferredSearchTerm.trim()) params.set("q", deferredSearchTerm.trim());
    else params.delete("q");
    if ((settings.saleMode || "best") !== "best") params.set("sell", settings.saleMode || "best");
    else params.delete("sell");
    if (rateMode !== "hourly") params.set("rate", rateMode);
    else params.delete("rate");
    if (liquidOnly) params.set("liquid", "1");
    else params.delete("liquid");
    if (profitableOnly) params.set("profitable", "1");
    else params.delete("profitable");

    const nextQuery = params.toString();
    const nextUrl = `${window.location.pathname}${nextQuery ? `?${nextQuery}` : ""}`;
    const currentUrl = `${window.location.pathname}${window.location.search}`;
    if (nextUrl !== currentUrl) {
      window.history.replaceState(null, "", nextUrl);
    }
  }, [activeSkill, deferredSearchTerm, liquidOnly, loadedStoredState, profitableOnly, rateMode, settings.saleMode]);

  // Batch & page limit reset on filter mutation
  useEffect(() => {
    setVisibleRowLimit(MOBILE_RESULT_BATCH_SIZE);
    setCurrentPage(1);
  }, [activeSkill, configuredProfile, deferredSearchTerm, hideAboveLevel, liquidOnly, minVolume, pageSize, profitableOnly, settings.saleMode, sortDesc, sortKey]);

  // Modal ESC key listener
  useEffect(() => {
    if (!selectedRow) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") setSelectedRow(null);
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [selectedRow]);

  // Mutator Handlers (temporary What-If loadout edits never mutate saved profiles or global settings)
  const patchSettings = useCallback((patch: Partial<SkillProfitSettings>) => {
    setSettings((current) => ({
      ...current,
      ...patch,
      tools: { ...current.tools, ...patch.tools },
      essenceBySkill: { ...current.essenceBySkill, ...patch.essenceBySkill },
    }));
  }, []);

  const setMembershipOverride = useCallback(
    (membership: boolean) => {
      setWhatIfOverrides((current) => ({
        ...current,
        membership: membership === preferences.membership ? null : membership,
      }));
    },
    [preferences.membership],
  );

  const setConquestOverride = useCallback(
    (rank: AssaultRank) => {
      setWhatIfOverrides((current) => ({
        ...current,
        conquestRank: rank === baseLoadout.profileConquestRank ? "profile" : rank,
      }));
    },
    [baseLoadout.profileConquestRank],
  );

  const setClassModeOverride = useCallback((mode: SkillProfitClassOverride) => {
    setWhatIfOverrides((current) => ({
      ...current,
      classMode: mode,
    }));
  }, []);

  const commitBarteringLevel = useCallback(
    (raw: string) => {
      const parsed = raw === "" ? 0 : Number(raw);
      const level = Number.isFinite(parsed) ? Math.min(100, Math.max(0, Math.round(parsed))) : 0;
      setBarteringLevelDraft(String(level));
      setWhatIfOverrides((current) => ({
        ...current,
        barteringLevel: level === profileBarteringLevel ? "" : level,
      }));
    },
    [profileBarteringLevel],
  );

  // Debounced bartering level commit (400ms) for typed input without mutating saved profile
  useEffect(() => {
    const timer = setTimeout(() => {
      const parsed = barteringLevelDraft === "" ? 0 : Number(barteringLevelDraft);
      if (!Number.isFinite(parsed)) return;
      const level = Math.min(100, Math.max(0, Math.round(parsed)));
      if (level !== targetBarteringLevel) {
        setWhatIfOverrides((current) => ({
          ...current,
          barteringLevel: level === profileBarteringLevel ? "" : level,
        }));
      }
    }, 400);
    return () => clearTimeout(timer);
  }, [barteringLevelDraft, profileBarteringLevel, targetBarteringLevel]);

  const patchTool = useCallback(
    (skill: ToolSkill, toolName: string) => {
      const baseTool = configuredProfile
        ? configuredProfile.tools?.[
            skill === "Woodcutting" ? "woodcutting" : skill === "Mining" ? "mining" : "fishing"
          ] ?? ""
        : preferences.skillTools?.[skill] ?? DEFAULT_TOOL_SELECTIONS[skill];
      setWhatIfOverrides((current) => {
        const nextTools = { ...(current.tools || {}) };
        if (toolName === baseTool) {
          delete nextTools[skill];
        } else {
          nextTools[skill] = toolName;
        }
        return { ...current, tools: nextTools };
      });
    },
    [configuredProfile, preferences.skillTools],
  );

  const hasWhatIfOverrides = Boolean(
    (whatIfOverrides.membership !== null && whatIfOverrides.membership !== undefined) ||
      (whatIfOverrides.conquestRank && whatIfOverrides.conquestRank !== "profile") ||
      (whatIfOverrides.barteringLevel !== undefined && whatIfOverrides.barteringLevel !== "") ||
      (whatIfOverrides.classMode && whatIfOverrides.classMode !== "profile") ||
      Object.keys(whatIfOverrides.tools || {}).length > 0 ||
      settings.energizingPoolExp > 0 ||
      settings.ascensionBuffIds.length > 0,
  );

  const resetLoadoutToProfile = useCallback(() => {
    setWhatIfOverrides({});
    setBarteringLevelDraft(String(profileBarteringLevel));
    setPoolExpDraft("0");
    setSettings((current) => ({
      ...current,
      energizingPoolExp: 0,
      ascensionBuffIds: [],
    }));
  }, [profileBarteringLevel]);

  const patchEssence = useCallback((skill: EssenceSkillName, essenceName: string) => {
    patchSettings({ essenceBySkill: { [skill]: essenceName } });
  }, [patchSettings]);

  const resetRouteFilters = useCallback(() => {
    setSearchTerm("");
    setActiveSkill(DEFAULT_STATE.activeSkill);
    setMinVolume(DEFAULT_STATE.minVolume);
    setMinVolumeDraft(String(DEFAULT_STATE.minVolume));
    setSortKey(DEFAULT_STATE.sortKey);
    setSortDesc(DEFAULT_STATE.sortDesc);
    setHideAboveLevel(false);
    setLiquidOnly(false);
    setProfitableOnly(false);
    setCurrentPage(1);
    patchSettings({ saleMode: DEFAULT_SETTINGS.saleMode });
  }, [patchSettings]);

  const toggleAscension = useCallback((id: string) => {
    setSettings((current) => {
      const isSelected = current.ascensionBuffIds.includes(id);
      if (isSelected) {
        return { ...current, ascensionBuffIds: current.ascensionBuffIds.filter((buffId) => buffId !== id) };
      }
      if (current.ascensionBuffIds.length >= 5) return current;
      return { ...current, ascensionBuffIds: [...current.ascensionBuffIds, id] };
    });
  }, []);

  const handleSort = useCallback((key: SkillProfitSortKey) => {
    if (sortKey === key) {
      setSortDesc((current) => !current);
      return;
    }
    setSortKey(key);
    setSortDesc(key !== "name" && key !== "skill" && key !== "level" && key !== "finalDuration" && key !== "inputCost");
  }, [sortKey]);

  const hasProfileSkills = Boolean(configuredProfile && Object.keys(configuredProfile.skills || {}).length > 0);
  const activeSkillLevel = configuredProfile && activeSkill !== "All"
    ? getProfileSkillLevel(configuredProfile, activeSkill)
    : null;
  const profileLabel = configuredProfile ? `${configuredProfile.name || "Active profile"} synced` : "Global fallback";

  return {
    settings,
    activeSkill,
    sortKey,
    sortDesc,
    searchTerm,
    deferredSearchTerm,
    searchTokens,
    minVolume,
    hideAboveLevel,
    liquidOnly,
    profitableOnly,
    rateMode,
    viewMode,
    drawerOpen,
    currentPage,
    pageSize,
    ascensionOpen,
    essenceOpen,
    mobileSetupOpen,
    compactResults,
    visibleRowLimit,
    selectedRow,
    activeDropdownLayer,
    poolExpDraft,
    minVolumeDraft,
    barteringLevelDraft,
    storageKey,
    loadedStoredState,
    activeProfile,
    configuredProfile,
    activeProfileId,
    hasProfileSkills,
    activeSkillLevel,
    profileLabel,
    targetBarteringLevel,
    profileBarteringLevel,
    whatIfOverrides,
    hasWhatIfOverrides,
    preferences,
    setSettings,
    setActiveSkill,
    setSortKey,
    setSortDesc,
    setSearchTerm,
    setMinVolume,
    setMinVolumeDraft,
    setPoolExpDraft,
    setBarteringLevelDraft,
    setAscensionOpen,
    setEssenceOpen,
    setMobileSetupOpen,
    setHideAboveLevel,
    setLiquidOnly,
    setProfitableOnly,
    setRateMode,
    setViewMode,
    setDrawerOpen,
    setCurrentPage,
    setPageSize,
    setVisibleRowLimit,
    setSelectedRow,
    patchSettings,
    patchTool,
    patchEssence,
    setMembershipOverride,
    setConquestOverride,
    setClassModeOverride,
    resetLoadoutToProfile,
    toggleAscension,
    handleSort,
    resetRouteFilters,
    commitBarteringLevel,
    setDropdownLayerOpen,
    handleToolPickerOpenChange,
    handleEssencePickerOpenChange,
    handleCommandPickerOpenChange,
  };
}
