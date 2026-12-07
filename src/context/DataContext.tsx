"use client";

import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import {
  buildCatalogIndexes,
  EMPTY_CATALOG_INDEXES,
  type CatalogIndexes,
  type CatalogItemLookup,
  type CatalogItemRecord,
} from "@/lib/catalog-indexes";
import type { WorldLocation } from "@/lib/locations";

type MarketData = Record<string, any>;
type StaticData = Record<string, any>;
type ItemRecord = CatalogItemRecord;
type ItemLookup = CatalogItemLookup;
type ScraperStatus = {
  timestamp?: string | number;
  last_updated?: string | number;
  currentItem?: string;
  currentIndex?: string | number;
  totalItems?: string | number;
} & Record<string, unknown>;

export type CatalogDataSlice = {
  marketData: MarketData | null;
  allItemsDb: ItemLookup | null;
  itemRegistry: ItemLookup | null;
  catalogIndexes: CatalogIndexes;
  loading: boolean;
  ensureCatalogLoaded: () => Promise<void>;
  ensureMarketLoaded: () => Promise<void>;
  ensureItemsLoaded: () => Promise<void>;
  ensureLoaded: () => Promise<void>;
  refresh: () => Promise<void>;
};

export type WorldDataSlice = {
  staticData: StaticData | null;
  worldLocations: WorldLocation[] | null;
  loading: boolean;
  ensureStaticLoaded: () => Promise<void>;
  ensureLocationsLoaded: () => Promise<void>;
  ensureWorldLoaded: () => Promise<void>;
};

export type DataActions = {
  refresh: () => Promise<void>;
  ensureLoaded: () => Promise<void>;
  ensureCatalogLoaded: () => Promise<void>;
  ensureMarketLoaded: () => Promise<void>;
  ensureItemsLoaded: () => Promise<void>;
  ensureStaticLoaded: () => Promise<void>;
  ensureLocationsLoaded: () => Promise<void>;
  ensureWorldLoaded: () => Promise<void>;
  refreshScraperStatus: () => Promise<ScraperStatus | null>;
};

export type DataContextType = CatalogDataSlice & WorldDataSlice & {
  scraperStatus: ScraperStatus | null;
};

type CatalogStateValue = {
  marketData: MarketData | null;
  allItemsDb: ItemLookup | null;
  itemRegistry: ItemLookup | null;
  catalogIndexes: CatalogIndexes;
};

type WorldStateValue = {
  staticData: StaticData | null;
  worldLocations: WorldLocation[] | null;
};

const ScraperStatusContext = createContext<ScraperStatus | null | undefined>(undefined);
const CatalogDataContext = createContext<CatalogStateValue | undefined>(undefined);
const WorldDataContext = createContext<WorldStateValue | undefined>(undefined);
const DataLoadingContext = createContext<boolean | undefined>(undefined);
const DataActionsContext = createContext<DataActions | undefined>(undefined);

export function DataProvider({ children }: { children: React.ReactNode }) {
  const [marketData, setMarketData] = useState<MarketData | null>(null);
  const [staticData, setStaticData] = useState<StaticData | null>(null);
  const [allItemsDb, setAllItemsDb] = useState<ItemLookup | null>(null);
  const [itemRegistry, setItemRegistry] = useState<ItemLookup | null>(null);
  const [catalogIndexes, setCatalogIndexes] = useState<CatalogIndexes>(EMPTY_CATALOG_INDEXES);
  const [worldLocations, setWorldLocations] = useState<WorldLocation[] | null>(null);
  const [scraperStatus, setScraperStatus] = useState<ScraperStatus | null>(null);
  const [loading, setLoading] = useState(true);

  const loadPromiseRef = useRef<Promise<void> | null>(null);
  const loadedRef = useRef(false);

  const marketDataRef = useRef<MarketData | null>(null);
  const marketLoadPromiseRef = useRef<Promise<MarketData | null> | null>(null);

  const itemsDataRef = useRef<ItemLookup | null>(null);
  const itemsLoadPromiseRef = useRef<Promise<ItemLookup | null> | null>(null);

  const staticDataRef = useRef<StaticData | null>(null);
  const staticLoadPromiseRef = useRef<Promise<StaticData | null> | null>(null);

  const worldLocationsRef = useRef<WorldLocation[] | null>(null);
  const locationsLoadPromiseRef = useRef<Promise<WorldLocation[] | null> | null>(null);
  const scraperStatusRef = useRef<ScraperStatus | null>(null);
  const statusLoadPromiseRef = useRef<Promise<ScraperStatus | null> | null>(null);

  const fetchJson = useCallback(async <T,>(url: string, init?: RequestInit): Promise<T | null> => {
    try {
      const response = await fetch(url, init);
      if (!response.ok) return null;
      return (await response.json()) as T;
    } catch (error) {
      console.warn(`Failed to sync ${url}:`, error);
      return null;
    }
  }, []);

  const loadMarketData = useCallback(
    (force = false): Promise<MarketData | null> => {
      if (!force && marketDataRef.current) {
        return Promise.resolve(marketDataRef.current);
      }
      if (!force && marketLoadPromiseRef.current) {
        return marketLoadPromiseRef.current;
      }
      const request = fetchJson<MarketData>("/market-data.json", { cache: "no-cache" })
        .then((market) => {
          if (market) {
            marketDataRef.current = market;
            setMarketData(market);
          }
          return market;
        })
        .finally(() => {
          if (marketLoadPromiseRef.current === request) {
            marketLoadPromiseRef.current = null;
          }
        });
      marketLoadPromiseRef.current = request;
      return request;
    },
    [fetchJson],
  );

  const loadItemsData = useCallback(
    (force = false): Promise<ItemLookup | null> => {
      if (!force && itemsDataRef.current) {
        return Promise.resolve(itemsDataRef.current);
      }
      if (!force && itemsLoadPromiseRef.current) {
        return itemsLoadPromiseRef.current;
      }
      const request = fetchJson<ItemLookup>("/all-items-db.json", { cache: "no-cache" })
        .then((items) => {
          if (items) {
            setItemRegistry(items);
            const byName: ItemLookup = {};
            Object.values(items).forEach((item) => {
              if (item.name) byName[item.name] = item;
            });
            itemsDataRef.current = byName;
            setAllItemsDb(byName);
            setCatalogIndexes(buildCatalogIndexes(byName));
            return byName;
          }
          return null;
        })
        .finally(() => {
          if (itemsLoadPromiseRef.current === request) {
            itemsLoadPromiseRef.current = null;
          }
        });
      itemsLoadPromiseRef.current = request;
      return request;
    },
    [fetchJson],
  );

  const loadStaticData = useCallback(
    (force = false): Promise<StaticData | null> => {
      if (!force && staticDataRef.current) {
        return Promise.resolve(staticDataRef.current);
      }
      if (!force && staticLoadPromiseRef.current) {
        return staticLoadPromiseRef.current;
      }
      const request = fetchJson<StaticData>("/static-data.json", { cache: "no-cache" })
        .then((payload) => {
          if (payload) {
            staticDataRef.current = payload;
            setStaticData(payload);
          }
          return payload;
        })
        .finally(() => {
          if (staticLoadPromiseRef.current === request) {
            staticLoadPromiseRef.current = null;
          }
        });
      staticLoadPromiseRef.current = request;
      return request;
    },
    [fetchJson],
  );

  const loadLocationsData = useCallback(
    (force = false): Promise<WorldLocation[] | null> => {
      if (!force && worldLocationsRef.current) {
        return Promise.resolve(worldLocationsRef.current);
      }
      if (!force && locationsLoadPromiseRef.current) {
        return locationsLoadPromiseRef.current;
      }
      const request = fetchJson<{ locations?: WorldLocation[] }>("/world-locations.json", {
        cache: "no-cache",
      })
        .then((payload) => {
          if (payload) {
            const list = Array.isArray(payload.locations) ? payload.locations : [];
            worldLocationsRef.current = list;
            setWorldLocations(list);
            return list;
          }
          return null;
        })
        .finally(() => {
          if (locationsLoadPromiseRef.current === request) {
            locationsLoadPromiseRef.current = null;
          }
        });
      locationsLoadPromiseRef.current = request;
      return request;
    },
    [fetchJson],
  );

  const refreshScraperStatus = useCallback(async (): Promise<ScraperStatus | null> => {
    if (statusLoadPromiseRef.current) {
      return statusLoadPromiseRef.current;
    }
    const request = fetchJson<ScraperStatus>(`/scraper-status.json?t=${Date.now()}`, {
      cache: "no-store",
    })
      .then((status) => {
        if (status) {
          scraperStatusRef.current = status;
          setScraperStatus(status);
        }
        return status;
      })
      .finally(() => {
        if (statusLoadPromiseRef.current === request) {
          statusLoadPromiseRef.current = null;
        }
      });
    statusLoadPromiseRef.current = request;
    return request;
  }, [fetchJson]);

  const ensureMarketLoaded = useCallback(() => {
    return loadMarketData(false).then(() => undefined);
  }, [loadMarketData]);

  const ensureItemsLoaded = useCallback(() => {
    return loadItemsData(false).then(() => undefined);
  }, [loadItemsData]);

  const ensureStaticLoaded = useCallback(() => {
    return loadStaticData(false).then(() => undefined);
  }, [loadStaticData]);

  const ensureLocationsLoaded = useCallback(() => {
    return loadLocationsData(false).then(() => undefined);
  }, [loadLocationsData]);

  const ensureCatalogLoaded = useCallback(async () => {
    if (marketDataRef.current && itemsDataRef.current) {
      setLoading(false);
      return;
    }
    setLoading(true);
    await Promise.all([loadMarketData(false), loadItemsData(false)]);
    setLoading(false);
  }, [loadItemsData, loadMarketData]);

  const ensureWorldLoaded = useCallback(async () => {
    if (staticDataRef.current && worldLocationsRef.current) {
      setLoading(false);
      return;
    }
    await Promise.all([loadStaticData(false), loadLocationsData(false)]);
    setLoading(false);
  }, [loadLocationsData, loadStaticData]);

  const fetchAllData = useCallback(
    async (options?: { forceMarket?: boolean }) => {
      setLoading(true);
      const force = Boolean(options?.forceMarket);
      await Promise.all([
        loadMarketData(force),
        loadStaticData(force),
        refreshScraperStatus(),
        loadItemsData(force),
        loadLocationsData(force),
      ]);
      loadedRef.current = true;
      setLoading(false);
    },
    [loadItemsData, loadLocationsData, loadMarketData, loadStaticData, refreshScraperStatus],
  );

  const refresh = useCallback(() => {
    return fetchAllData({ forceMarket: true });
  }, [fetchAllData]);

  const ensureLoaded = useCallback(() => {
    if (loadedRef.current) return Promise.resolve();
    if (!loadPromiseRef.current) {
      loadPromiseRef.current = fetchAllData({ forceMarket: false }).finally(() => {
        loadPromiseRef.current = null;
      });
    }
    return loadPromiseRef.current;
  }, [fetchAllData]);

  useEffect(() => {
    // Poll only the tiny scraper status (once on mount, then every 5m while visible)
    // so heavy public JSON catalogs remain CDN/browser-cacheable.
    if (!scraperStatusRef.current) {
      void refreshScraperStatus();
    }
    const interval = setInterval(() => {
      if (document.visibilityState === "visible") {
        void refreshScraperStatus();
      }
    }, 300000);

    return () => clearInterval(interval);
  }, [refreshScraperStatus]);

  const catalogValue = useMemo<CatalogStateValue>(
    () => ({
      marketData,
      allItemsDb,
      itemRegistry,
      catalogIndexes,
    }),
    [allItemsDb, catalogIndexes, itemRegistry, marketData],
  );

  const worldValue = useMemo<WorldStateValue>(
    () => ({
      staticData,
      worldLocations,
    }),
    [staticData, worldLocations],
  );

  const actionsValue = useMemo<DataActions>(
    () => ({
      refresh,
      ensureLoaded,
      ensureCatalogLoaded,
      ensureMarketLoaded,
      ensureItemsLoaded,
      ensureStaticLoaded,
      ensureLocationsLoaded,
      ensureWorldLoaded,
      refreshScraperStatus,
    }),
    [
      ensureCatalogLoaded,
      ensureItemsLoaded,
      ensureLoaded,
      ensureLocationsLoaded,
      ensureMarketLoaded,
      ensureStaticLoaded,
      ensureWorldLoaded,
      refresh,
      refreshScraperStatus,
    ],
  );

  return (
    <DataActionsContext.Provider value={actionsValue}>
      <DataLoadingContext.Provider value={loading}>
        <ScraperStatusContext.Provider value={scraperStatus}>
          <CatalogDataContext.Provider value={catalogValue}>
            <WorldDataContext.Provider value={worldValue}>{children}</WorldDataContext.Provider>
          </CatalogDataContext.Provider>
        </ScraperStatusContext.Provider>
      </DataLoadingContext.Provider>
    </DataActionsContext.Provider>
  );
}

function assertProvider<T>(value: T | undefined, hookName: string): T {
  if (value === undefined) {
    throw new Error(`${hookName} must be used within a DataProvider`);
  }
  return value;
}

export function useDataActions(): DataActions {
  return assertProvider(useContext(DataActionsContext), "useDataActions");
}

export function useScraperStatus(): ScraperStatus | null {
  const status = useContext(ScraperStatusContext);
  if (status === undefined) {
    throw new Error("useScraperStatus must be used within a DataProvider");
  }
  return status;
}

export function useCatalogData(options?: { autoLoad?: boolean }): CatalogDataSlice {
  const catalog = assertProvider(useContext(CatalogDataContext), "useCatalogData");
  const loading = assertProvider(useContext(DataLoadingContext), "useCatalogData");
  const actions = useDataActions();
  const autoLoad = options?.autoLoad !== false;

  useEffect(() => {
    if (!autoLoad) return;
    void actions.ensureCatalogLoaded();
  }, [actions, autoLoad]);

  return useMemo(
    () => ({
      ...catalog,
      loading,
      ensureCatalogLoaded: actions.ensureCatalogLoaded,
      ensureMarketLoaded: actions.ensureMarketLoaded,
      ensureItemsLoaded: actions.ensureItemsLoaded,
      ensureLoaded: actions.ensureLoaded,
      refresh: actions.refresh,
    }),
    [actions, catalog, loading],
  );
}

export function useMarketData(options?: { autoLoad?: boolean }) {
  const catalog = assertProvider(useContext(CatalogDataContext), "useMarketData");
  const loading = assertProvider(useContext(DataLoadingContext), "useMarketData");
  const actions = useDataActions();
  const autoLoad = options?.autoLoad !== false;

  useEffect(() => {
    if (!autoLoad) return;
    void actions.ensureMarketLoaded();
  }, [actions, autoLoad]);

  return useMemo(
    () => ({
      marketData: catalog.marketData,
      loading: loading && !catalog.marketData,
      ensureMarketLoaded: actions.ensureMarketLoaded,
    }),
    [actions.ensureMarketLoaded, catalog.marketData, loading],
  );
}

export function useWorldData(options?: { autoLoad?: boolean }): WorldDataSlice {
  const world = assertProvider(useContext(WorldDataContext), "useWorldData");
  const loading = assertProvider(useContext(DataLoadingContext), "useWorldData");
  const actions = useDataActions();
  const autoLoad = options?.autoLoad !== false;

  useEffect(() => {
    if (!autoLoad) return;
    void actions.ensureWorldLoaded();
  }, [actions, autoLoad]);

  return useMemo(
    () => ({
      ...world,
      loading,
      ensureStaticLoaded: actions.ensureStaticLoaded,
      ensureLocationsLoaded: actions.ensureLocationsLoaded,
      ensureWorldLoaded: actions.ensureWorldLoaded,
    }),
    [actions.ensureLocationsLoaded, actions.ensureStaticLoaded, actions.ensureWorldLoaded, loading, world],
  );
}

export function useData(options?: { autoLoad?: boolean }): DataContextType {
  const catalog = assertProvider(useContext(CatalogDataContext), "useData");
  const world = assertProvider(useContext(WorldDataContext), "useData");
  const scraperStatus = useScraperStatus();
  const loading = assertProvider(useContext(DataLoadingContext), "useData");
  const actions = useDataActions();
  const autoLoad = options?.autoLoad !== false;

  useEffect(() => {
    if (!autoLoad) return;
    void actions.ensureLoaded();
  }, [actions, autoLoad]);

  return useMemo(
    () => ({
      ...catalog,
      ...world,
      scraperStatus,
      loading,
      refresh: actions.refresh,
      ensureLoaded: actions.ensureLoaded,
      ensureCatalogLoaded: actions.ensureCatalogLoaded,
      ensureMarketLoaded: actions.ensureMarketLoaded,
      ensureItemsLoaded: actions.ensureItemsLoaded,
      ensureStaticLoaded: actions.ensureStaticLoaded,
      ensureLocationsLoaded: actions.ensureLocationsLoaded,
      ensureWorldLoaded: actions.ensureWorldLoaded,
    }),
    [actions, catalog, loading, scraperStatus, world],
  );
}
