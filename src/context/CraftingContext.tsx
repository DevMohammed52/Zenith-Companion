"use client";

import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { usePathname, useRouter } from 'next/navigation';
import {
  CRAFTING_QUEUE_STORAGE_KEY,
  isCraftingQueueRecipe,
  sanitizeCraftingQueue,
  sanitizeQueueQty,
} from '@/lib/crafting-queue';
import {
  getProfileStorageKey,
  shouldUseLegacyProfileStorageFallback,
  useProfiles,
} from '@/lib/profiles';
import { useToast } from '@/components/ui/Toast';

interface CraftingContextType {
  queue: Record<string, number>;
  addToQueue: (name: string, qty?: number) => void;
  removeFromQueue: (name: string) => void;
  setQueueQty: (name: string, qty: number) => void;
  replaceQueue: (nextQueue: Record<string, number>) => void;
  clearQueue: () => void;
}

const CraftingContext = createContext<CraftingContextType | undefined>(undefined);

export function CraftingProvider({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const pathname = usePathname();
  const { toast } = useToast();
  const { activeProfile } = useProfiles();
  const activeProfileId = activeProfile?.id || null;
  const storageKey = useMemo(() => getProfileStorageKey(CRAFTING_QUEUE_STORAGE_KEY, activeProfile?.id), [activeProfile?.id]);
  const [queue, setQueue] = useState<Record<string, number>>({});
  const [isLoaded, setIsLoaded] = useState(false);
  const [loadedStorageKey, setLoadedStorageKey] = useState<string | null>(null);
  const loadedStorageKeyRef = useRef<string | null>(null);
  loadedStorageKeyRef.current = loadedStorageKey;

  useEffect(() => {
    setIsLoaded(false);
    const legacyKey = shouldUseLegacyProfileStorageFallback(activeProfile) ? CRAFTING_QUEUE_STORAGE_KEY : undefined;
    const nextQueue = readStoredQueue(storageKey, legacyKey);
    setQueue(nextQueue);
    setLoadedStorageKey(storageKey);
    loadedStorageKeyRef.current = storageKey;
    setIsLoaded(true);

    const handleStorageUpdate = (event: StorageEvent) => {
      if (event.key === storageKey || (legacyKey && event.key === legacyKey) || event.key === null) {
        setQueue(readStoredQueue(storageKey, legacyKey));
      }
    };

    window.addEventListener("storage", handleStorageUpdate);
    return () => window.removeEventListener("storage", handleStorageUpdate);
  }, [activeProfile, activeProfileId, storageKey]);

  useEffect(() => {
    if (isLoaded && loadedStorageKey === storageKey && loadedStorageKeyRef.current === storageKey) {
      try {
        localStorage.setItem(storageKey, JSON.stringify(sanitizeCraftingQueue(queue)));
      } catch (e) {
        console.error('Failed to save craft queue:', e);
      }
    }
  }, [queue, isLoaded, loadedStorageKey, storageKey]);

  const addToQueue = useCallback((name: string, qty: number = 1) => {
    if (!isCraftingQueueRecipe(name)) return;
    const safeQty = sanitizeQueueQty(qty);
    if (safeQty <= 0) return;
    setQueue(prev => ({
      ...prev,
      [name]: sanitizeQueueQty((prev[name] || 0) + safeQty)
    }));
    toast.success(
      `Added ${safeQty}x ${name} to crafting cart.`,
      pathname === "/crafting"
        ? undefined
        : {
            action: {
              label: "View Cart",
              onClick: () => {
                router.push("/crafting");
              },
            },
          },
    );
  }, [pathname, router, toast]);

  const removeFromQueue = useCallback((name: string) => {
    setQueue(prev => {
      const next = { ...prev };
      delete next[name];
      return next;
    });
  }, []);

  const setQueueQty = useCallback((name: string, qty: number) => {
    if (!isCraftingQueueRecipe(name)) {
      removeFromQueue(name);
      return;
    }
    const safeQty = sanitizeQueueQty(qty);
    if (safeQty <= 0) {
      removeFromQueue(name);
    } else {
      setQueue(prev => ({ ...prev, [name]: safeQty }));
    }
  }, [removeFromQueue]);

  const clearQueue = useCallback(() => {
    setQueue({});
    toast.info("Crafting cart cleared.");
  }, [toast]);

  const replaceQueue = useCallback((nextQueue: Record<string, number>) => {
    setQueue(sanitizeCraftingQueue(nextQueue));
  }, []);

  const value = useMemo(() => ({
    queue,
    addToQueue,
    removeFromQueue,
    setQueueQty,
    replaceQueue,
    clearQueue,
  }), [addToQueue, clearQueue, queue, removeFromQueue, replaceQueue, setQueueQty]);

  return (
    <CraftingContext.Provider value={value}>
      {children}
    </CraftingContext.Provider>
  );
}

function readStoredQueue(storageKey: string, legacyKey?: string) {
  try {
    const saved = localStorage.getItem(storageKey) ?? (legacyKey ? localStorage.getItem(legacyKey) : null);
    return saved ? sanitizeCraftingQueue(JSON.parse(saved)) : {};
  } catch (e) {
    console.error('Failed to parse craft queue:', e);
    return {};
  }
}

export function useCrafting() {
  const context = useContext(CraftingContext);
  if (context === undefined) {
    throw new Error('useCrafting must be used within a CraftingProvider');
  }
  return context;
}
