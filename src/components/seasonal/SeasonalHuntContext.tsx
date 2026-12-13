"use client";

import React, { createContext, useContext, useEffect, useMemo, useState } from "react";
import { ACTIVE_SEASONAL_EVENT, getActiveSeasonalEvent, type SeasonalEventId } from "@/lib/seasonal-theme";
import {
  createEmptyHuntProgress,
  getChroniclesForActiveHunt,
  getCohortPostureForPage,
  getCohortSlotForPage,
  getPagesForActiveHunt,
  getSeasonalHuntStorageKey,
  parseStoredHuntProgress,
  type SeasonalChronicleFragment,
  type SeasonalCommunityStats,
  type SeasonalHuntPage,
  type SeasonalHuntProgress,
  type SeasonalSpotPosture,
  type SeasonalSpotSlot,
} from "@/lib/seasonal-hunt";
import { emitFeedback } from "@/lib/feedback";
import { useProfiles } from "@/lib/profiles";
import { SeasonalArchiveModal } from "./SeasonalArchiveModal";

const VISITOR_KEY = "zenith_usage_visitor_id";
const FALLBACK_SEED_KEY = "zenith_seasonal_visitor_seed_v1";

function readOrCreateVisitorSeed(): string {
  if (typeof window === "undefined") return "guest-wanderer";
  try {
    const existing = window.localStorage.getItem(VISITOR_KEY)?.trim();
    if (existing) return existing;

    const match = document.cookie.match(/(?:^|;\s*)__zvid=([^;]*)/);
    if (match && match[1]?.trim()) return decodeURIComponent(match[1].trim());

    const fallback = window.localStorage.getItem(FALLBACK_SEED_KEY)?.trim();
    if (fallback) return fallback;

    const generated =
      typeof window.crypto?.randomUUID === "function"
        ? `hunt_${window.crypto.randomUUID()}`
        : `hunt_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 10)}`;
    window.localStorage.setItem(FALLBACK_SEED_KEY, generated);
    return generated;
  } catch {
    return "guest-wanderer";
  }
}

interface SeasonalHuntContextValue {
  activeEvent: SeasonalEventId | null;
  enabled: boolean;
  mounted: boolean;
  progress: SeasonalHuntProgress;
  totalTargets: number;
  foundCount: number;
  isComplete: boolean;
  communityStats: SeasonalCommunityStats | null;
  isDiscovered: (page: SeasonalHuntPage) => boolean;
  getAssignedSlot: (page: SeasonalHuntPage) => SeasonalSpotSlot;
  getAssignedPosture: (page: SeasonalHuntPage) => SeasonalSpotPosture;
  discoverPageParcel: (page: SeasonalHuntPage) => void;
  openArchiveModal: () => void;
  closeArchiveModal: () => void;
}

const DEFAULT_POSTURE: SeasonalSpotPosture = {
  slot: "header",
  anchor: "right",
  tiltDeg: -4,
  wrapVariant: 0,
};

const SeasonalHuntContext = createContext<SeasonalHuntContextValue>({
  activeEvent: ACTIVE_SEASONAL_EVENT,
  enabled: Boolean(ACTIVE_SEASONAL_EVENT),
  mounted: false,
  progress: createEmptyHuntProgress("yule"),
  totalTargets: 7,
  foundCount: 0,
  isComplete: false,
  communityStats: null,
  isDiscovered: () => false,
  getAssignedSlot: () => "header",
  getAssignedPosture: () => DEFAULT_POSTURE,
  discoverPageParcel: () => {},
  openArchiveModal: () => {},
  closeArchiveModal: () => {},
});

export function SeasonalHuntProvider({ children }: { children: React.ReactNode }) {
  const [activeEvent, setActiveEvent] = useState<SeasonalEventId | null>(() => ACTIVE_SEASONAL_EVENT);
  const { activeProfile } = useProfiles();
  const [mounted, setMounted] = useState(false);
  const [visitorSeed, setVisitorSeed] = useState("guest-wanderer");
  const [progress, setProgress] = useState<SeasonalHuntProgress>(() =>
    createEmptyHuntProgress(ACTIVE_SEASONAL_EVENT ?? "yule"),
  );
  const [communityStats, setCommunityStats] = useState<SeasonalCommunityStats | null>(null);
  const [modalOpen, setModalOpen] = useState(false);
  const [latestChapter, setLatestChapter] = useState<SeasonalChronicleFragment | null>(null);

  const pages = useMemo(() => getPagesForActiveHunt(activeEvent), [activeEvent]);
  const chronicles = useMemo(() => getChroniclesForActiveHunt(activeEvent), [activeEvent]);

  useEffect(() => {
    const resolvedEvent = getActiveSeasonalEvent();
    setActiveEvent(resolvedEvent);
    if (resolvedEvent) {
      document.documentElement.dataset.season = resolvedEvent;
    } else {
      delete document.documentElement.dataset.season;
    }
    if (!resolvedEvent) {
      setMounted(true);
      return;
    }

    const seed = readOrCreateVisitorSeed();
    setVisitorSeed(seed);

    try {
      const stored = window.localStorage.getItem(getSeasonalHuntStorageKey(resolvedEvent));
      setProgress(parseStoredHuntProgress(stored, resolvedEvent));
    } catch {
      setProgress(createEmptyHuntProgress(resolvedEvent));
    }

    setMounted(true);
  }, []);

  const fetchStats = async (eventId: string) => {
    try {
      const res = await fetch(`/api/seasonal/${encodeURIComponent(eventId)}/stats`, {
        method: "GET",
      });
      if (!res.ok) return;
      const data = (await res.json()) as Partial<SeasonalCommunityStats> & { ok?: boolean };
      if (data.ok) {
        setCommunityStats({
          totalUnwraps: Number(data.totalUnwraps ?? 0),
          totalFinishers: Number(data.totalFinishers ?? 0),
        });
      }
    } catch {
      // Offline/local dev ignores gracefully.
    }
  };

  const syncClaimToWorker = async (
    eventId: string,
    action: "unwrap" | "finish",
    characterLabel?: string,
  ) => {
    try {
      const res = await fetch(`/api/seasonal/${encodeURIComponent(eventId)}/claim`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          visitorId: visitorSeed,
          action,
          ...(characterLabel ? { characterLabel } : {}),
        }),
      });
      if (!res.ok) return;
      const data = (await res.json()) as {
        ok?: boolean;
        collectorNumber?: number | null;
        totalUnwraps?: number;
        totalFinishers?: number;
      };
      if (data.ok) {
        setCommunityStats({
          totalUnwraps: Number(data.totalUnwraps ?? 0),
          totalFinishers: Number(data.totalFinishers ?? 0),
        });
        if (typeof data.collectorNumber === "number" && data.collectorNumber > 0) {
          setProgress((prev) => {
            const updated: SeasonalHuntProgress = {
              ...prev,
              collectorNumber: data.collectorNumber ?? prev.collectorNumber,
            };
            try {
              window.localStorage.setItem(
                getSeasonalHuntStorageKey(updated.eventId),
                JSON.stringify(updated),
              );
            } catch {}
            return updated;
          });
        }
      }
    } catch {
      // Keep local progress intact when offline.
    }
  };

  const discoverPageParcel = (page: SeasonalHuntPage) => {
    if (!activeEvent) return;
    if (progress.discoveredPages.includes(page)) {
      setLatestChapter(null);
      setModalOpen(true);
      return;
    }

    const nextPages = [...progress.discoveredPages, page];
    const isNowComplete = pages.length > 0 && nextPages.length >= pages.length;
    const nextProgress: SeasonalHuntProgress = {
      ...progress,
      discoveredPages: nextPages,
      claimedAt: isNowComplete ? progress.claimedAt || new Date().toISOString() : progress.claimedAt,
    };

    setProgress(nextProgress);
    try {
      window.localStorage.setItem(
        getSeasonalHuntStorageKey(activeEvent),
        JSON.stringify(nextProgress),
      );
    } catch {}

    const chapterIndex = Math.min(nextPages.length - 1, Math.max(0, chronicles.length - 1));
    setLatestChapter(chronicles[chapterIndex] ?? null);
    setModalOpen(true);
    emitFeedback("complete");

    const charLabel =
      activeProfile?.name && activeProfile.name !== "Main Character"
        ? activeProfile.name.slice(0, 40)
        : undefined;
    void syncClaimToWorker(activeEvent, isNowComplete ? "finish" : "unwrap", charLabel);
  };

  const openArchiveModal = () => {
    setLatestChapter(null);
    setModalOpen(true);
    if (activeEvent) {
      void fetchStats(activeEvent);
    }
  };

  const closeArchiveModal = () => {
    setModalOpen(false);
    setLatestChapter(null);
  };

  const discoveredSet = useMemo(
    () => new Set(progress.discoveredPages),
    [progress.discoveredPages],
  );

  const value: SeasonalHuntContextValue = {
    activeEvent,
    enabled: Boolean(activeEvent),
    mounted,
    progress,
    totalTargets: pages.length,
    foundCount: progress.discoveredPages.length,
    isComplete: pages.length > 0 && progress.discoveredPages.length >= pages.length,
    communityStats,
    isDiscovered: (page) => discoveredSet.has(page),
    getAssignedSlot: (page) => getCohortSlotForPage(visitorSeed, page),
    getAssignedPosture: (page) => getCohortPostureForPage(visitorSeed, page),
    discoverPageParcel,
    openArchiveModal,
    closeArchiveModal,
  };

  return (
    <SeasonalHuntContext.Provider value={value}>
      {children}
      {activeEvent && mounted && (
        <SeasonalArchiveModal
          isOpen={modalOpen}
          onClose={closeArchiveModal}
          progress={progress}
          chronicles={chronicles}
          pages={pages}
          latestChapter={latestChapter}
          communityStats={communityStats}
          profileName={activeProfile?.name}
        />
      )}
    </SeasonalHuntContext.Provider>
  );
}

export function useSeasonalHunt() {
  return useContext(SeasonalHuntContext);
}

export function useActiveSeasonalEvent(): SeasonalEventId | null {
  return useContext(SeasonalHuntContext).activeEvent;
}
