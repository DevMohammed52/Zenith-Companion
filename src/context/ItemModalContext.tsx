'use client';

import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { ITEM_ID_PATTERN, loadResolvedItem, type CachedItemRecord } from '@/lib/item-detail';

export interface SearchIndexItem {
  id: string;
  name: string;
}

interface ItemModalContextType {
  activeId: string | null;
  openItem: (id: string) => void;
  openItemByName: (name: string) => void;
  prefetchItem: (idOrName: string) => void;
  closeItem: () => void;
  getCachedItem: (id: string) => CachedItemRecord | undefined;
  setCachedItem: (id: string, data: CachedItemRecord) => void;
}

const ItemModalContext = createContext<ItemModalContextType | undefined>(undefined);

/**
 * Matches an item name against the search index, falling back across common
 * IdleMMO recipe and untradable naming conventions.
 */
export function findSearchIndexItem(searchIndex: SearchIndexItem[], name: string): SearchIndexItem | undefined {
  const lowerTarget = name.toLowerCase();
  const exact = searchIndex.find((entry) => entry.name.toLowerCase() === lowerTarget);
  if (exact) return exact;

  const variants: string[] = [];
  if (name.startsWith('Recipe: ')) {
    const base = name.replace('Recipe: ', '');
    variants.push(
      `${base} Recipe`,
      `${base} Recipe (Untradable)`,
      `${base} (Untradable)`,
    );
    if (!base.toLowerCase().includes('crystal')) {
      variants.push(`${base} Crystal (Untradable)`, `${base} Crystal Recipe`);
    }
  } else if (name.endsWith(' Recipe')) {
    const base = name.replace(' Recipe', '');
    variants.push(`Recipe: ${base}`, `${base} (Untradable)`);
  }

  for (const variant of variants) {
    const variantLower = variant.toLowerCase();
    const matched = searchIndex.find((entry) => entry.name.toLowerCase() === variantLower);
    if (matched) return matched;
  }

  return undefined;
}

/**
 * Provides global item inspector state, search-index resolution, and item prefetching
 * without importing the ItemModal UI component directly.
 */
export function ItemModalProvider({ children }: { children: ReactNode }) {
  const [activeId, setActiveId] = useState<string | null>(null);
  const [searchIndex, setSearchIndex] = useState<SearchIndexItem[] | null>(null);
  const [pendingItemName, setPendingItemName] = useState<string | null>(null);
  const itemCacheRef = useRef<Map<string, CachedItemRecord>>(new Map());
  const searchIndexPromiseRef = useRef<Promise<SearchIndexItem[]> | null>(null);

  const loadSearchIndex = useCallback(() => {
    if (searchIndex) return Promise.resolve(searchIndex);
    if (!searchIndexPromiseRef.current) {
      searchIndexPromiseRef.current = fetch('/search-index.json')
        .then((res) => (res.ok ? res.json() : []))
        .then((payload) => {
          const rows = Array.isArray(payload) ? (payload as SearchIndexItem[]) : [];
          setSearchIndex(rows);
          return rows;
        })
        .catch(() => {
          setSearchIndex([]);
          return [] as SearchIndexItem[];
        })
        .finally(() => {
          searchIndexPromiseRef.current = null;
        });
    }
    return searchIndexPromiseRef.current;
  }, [searchIndex]);

  useEffect(() => {
    if (!pendingItemName) return;
    if (!searchIndex) {
      void loadSearchIndex();
      return;
    }

    const found = searchIndex.length > 0 ? findSearchIndexItem(searchIndex, pendingItemName) : undefined;
    if (found) {
      setActiveId(found.id);
    }
    setPendingItemName(null);
  }, [loadSearchIndex, pendingItemName, searchIndex]);

  const getCachedItem = useCallback((id: string) => itemCacheRef.current.get(id), []);
  const setCachedItem = useCallback((id: string, data: CachedItemRecord) => {
    itemCacheRef.current.set(id, data);
  }, []);

  const prefetchItem = useCallback(async (idOrName: string) => {
    let id = idOrName;
    if (!idOrName.includes('-') && idOrName.length < 50) {
      const index = await loadSearchIndex();
      const found = findSearchIndexItem(index, idOrName);
      if (found) id = found.id;
    }

    if (!ITEM_ID_PATTERN.test(id) || itemCacheRef.current.has(id)) return;

    try {
      const resolved = await loadResolvedItem(id);
      if (resolved) {
        itemCacheRef.current.set(id, resolved);
      }
    } catch {
      // Prefetch errors remain silent until user opens the modal explicitly.
    }
  }, [loadSearchIndex]);

  const openItem = useCallback((id: string) => {
    setPendingItemName(null);
    setActiveId(id);
  }, []);

  const openItemByName = useCallback((name: string) => {
    if (!searchIndex) {
      setPendingItemName(name);
      void loadSearchIndex();
      return;
    }

    const found = findSearchIndexItem(searchIndex, name);
    if (found) {
      setActiveId(found.id);
    }
    setPendingItemName(null);
  }, [loadSearchIndex, searchIndex]);

  const closeItem = useCallback(() => {
    setPendingItemName(null);
    setActiveId(null);
  }, []);

  const value = useMemo(
    () => ({
      activeId,
      openItem,
      openItemByName,
      prefetchItem,
      closeItem,
      getCachedItem,
      setCachedItem,
    }),
    [activeId, openItem, openItemByName, prefetchItem, closeItem, getCachedItem, setCachedItem],
  );

  return (
    <ItemModalContext.Provider value={value}>
      {children}
    </ItemModalContext.Provider>
  );
}

/**
 * Accesses the global item modal controller from any client component inside RootLayout.
 */
export function useItemModal() {
  const context = useContext(ItemModalContext);
  if (context === undefined) {
    throw new Error('useItemModal must be used within an ItemModalProvider');
  }
  return context;
}
