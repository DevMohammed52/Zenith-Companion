import { ACTIVE_SEASONAL_EVENT, type SeasonalEventId } from "./seasonal-theme";

export type SeasonalHuntPage =
  | "/map"
  | "/museum"
  | "/forge/lessons"
  | "/pets/compare"
  | "/housing"
  | "/lore"
  | "/weather";

export type SeasonalSpotSlot = "header" | "middle" | "footer";
export type SeasonalSpotAnchor = "left" | "center" | "right";

export interface SeasonalSpotPosture {
  slot: SeasonalSpotSlot;
  anchor: SeasonalSpotAnchor;
  tiltDeg: number;
  wrapVariant: 0 | 1 | 2;
}

export interface SeasonalChronicleFragment {
  chapterIndex: number;
  romanNumeral: string;
  relicName: string;
  relicImageUrl: string;
  inscription: string;
}

export interface SeasonalPageTarget {
  page: SeasonalHuntPage;
  clueText: string;
}

export interface SeasonalHuntProgress {
  eventId: SeasonalEventId;
  discoveredPages: SeasonalHuntPage[];
  collectorNumber: number | null;
  claimedAt: string | null;
}

export interface SeasonalCommunityStats {
  totalUnwraps: number;
  totalFinishers: number;
  offline?: boolean;
}

export const SEASONAL_HUNT_SPOTS: readonly SeasonalSpotSlot[] = ["header", "middle", "footer"];
export const SEASONAL_HUNT_ANCHORS: readonly SeasonalSpotAnchor[] = ["left", "center", "right"];
const PARCEL_TILT_ANGLES = [-7, -4, 4, 7] as const;

export const YULE_2026_PAGES: readonly SeasonalPageTarget[] = [
  { page: "/map", clueText: "Where caravans weigh gold and leagues across Solaris Isle" },
  { page: "/museum", clueText: "Beneath the vault where every collected relic is tallied" },
  { page: "/forge/lessons", clueText: "Near anvils that weigh steel lessons against what sits in your bank" },
  { page: "/pets/compare", clueText: "Where two companions stand scaled side by side" },
  { page: "/housing", clueText: "Among foundation ledgers, timber, and room upkeep" },
  { page: "/lore", clueText: "Tucked inside forgotten timelines and tangled ink" },
  { page: "/weather", clueText: "Where shifting skies decide the odds of every hunt" },
] as const;

export const YULE_2026_CHRONICLES: readonly SeasonalChronicleFragment[] = [
  {
    chapterIndex: 1,
    romanNumeral: "I",
    relicName: "Yule Token",
    relicImageUrl:
      "https://cdn.idle-mmo.com/uploaded/skins/hPa1wnQpYQugP1ETOgUr4Hu7AgqW5S-metaeXVsZS10b2tlbi5wbmc=-.png",
    inscription:
      "Every winter before Yulewood Glades closes behind the frost line, its lantern-keepers seal seven tokens along Solaris Isle's ledgers so the glades remember the road back.",
  },
  {
    chapterIndex: 2,
    romanNumeral: "II",
    relicName: "Pile of Snow",
    relicImageUrl:
      "https://cdn.idle-mmo.com/uploaded/skins/AkLWcAP2BYEL1kBLEItOB6UVon0jCs-metac25vd3BpbGUxLnBuZw==-.png",
    inscription:
      "Salt-heavy ash was packed inside this drift long before the thaw. Even ember braziers in Bluebell Hollow hesitate to melt it cleanly.",
  },
  {
    chapterIndex: 3,
    romanNumeral: "III",
    relicName: "Snowball",
    relicImageUrl:
      "https://cdn.idle-mmo.com/uploaded/skins/W6BTJ1BN9lfRCcDXZAlLsZ06ENTeGe-metac25vd2JhbGwucG5n-.png",
    inscription:
      "Along Shiverpeak's northern pass, travellers noticed wind rolling fresh snow uphill toward the pines, as though something below were gathering them.",
  },
  {
    chapterIndex: 4,
    romanNumeral: "IV",
    relicName: "Yule Effigy",
    relicImageUrl:
      "https://cdn.idle-mmo.com/uploaded/skins/OXBGDWcgUce8zFwEUocxz59E6uABq9-metac25vd21hbi5wbmc=-.png",
    inscription:
      "Out past Jinglebeard's camp, lookouts left frost-woven totems facing the ridge, hoping the cold would mistake hollow twigs for armed guards.",
  },
  {
    chapterIndex: 5,
    romanNumeral: "V",
    relicName: "Voloris's Seal",
    relicImageUrl:
      "https://cdn.idle-mmo.com/uploaded/skins/xIcBS0kz0Ndi6Ulj6TOV8GYkQqutBd-metaZWxmbWFuLnBuZw==-.png",
    inscription:
      "Voloris does not pace the outer trails for treasure. Every three and a half hours the spirit circles the glades to check whether the seventh bell is still silent.",
  },
  {
    chapterIndex: 6,
    romanNumeral: "VI",
    relicName: "Winter Wonderland Key",
    relicImageUrl:
      "https://cdn.idle-mmo.com/uploaded/skins/01HHHDEH0TTK99MS78M475YMEC.png",
    inscription:
      "Deep inside Winter Wonderland, the mithril hearths still smell of clove and frost-ash. Only explorers carrying warmth toward Snowbound Forest hear what answers below.",
  },
  {
    chapterIndex: 7,
    romanNumeral: "VII",
    relicName: "Crown of Glacivor",
    relicImageUrl:
      "https://cdn.idle-mmo.com/uploaded/skins/01JF7QA20GAVM4PVEVHCA2DZ3Z.png",
    inscription:
      "Glacivor stirs beneath the oldest pines of Snowbound Forest when all seven seals chime together. The Archive of Yulewood Glades is whole, and winter remembers your name.",
  },
] as const;

export function getSeasonalHuntStorageKey(eventId: SeasonalEventId): string {
  return `zenith_seasonal_hunt_${eventId}_2026_v1`;
}

/**
 * Deterministic FNV-1a 32-bit hash ensuring each visitor sees a fixed curated hiding spot per
 * discovery page, preventing copy-paste coordinate spoilers in Discord while letting friends discuss pages.
 */
function fnv1aHash(input: string): number {
  let hash = 0x811c9dc5;
  for (let i = 0; i < input.length; i++) {
    hash ^= input.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  return hash >>> 0;
}

export function getCohortSlotForPage(
  visitorSeed: string,
  page: SeasonalHuntPage,
): SeasonalSpotSlot {
  const normalizedSeed = visitorSeed.trim() || "guest-wanderer";
  const idx = fnv1aHash(`${normalizedSeed}::${page}`) % SEASONAL_HUNT_SPOTS.length;
  return SEASONAL_HUNT_SPOTS[idx];
}

export function getCohortPostureForPage(
  visitorSeed: string,
  page: SeasonalHuntPage,
): SeasonalSpotPosture {
  const normalizedSeed = visitorSeed.trim() || "guest-wanderer";
  const slot = getCohortSlotForPage(normalizedSeed, page);
  const anchorHash = fnv1aHash(`${normalizedSeed}::${page}::anchor`);
  const tiltHash = fnv1aHash(`${normalizedSeed}::${page}::tilt`);
  const wrapHash = fnv1aHash(`${normalizedSeed}::${page}::wrap`);

  return {
    slot,
    anchor: SEASONAL_HUNT_ANCHORS[anchorHash % SEASONAL_HUNT_ANCHORS.length],
    tiltDeg: PARCEL_TILT_ANGLES[tiltHash % PARCEL_TILT_ANGLES.length],
    wrapVariant: (wrapHash % 3) as 0 | 1 | 2,
  };
}

export function getPagesForActiveHunt(eventId: SeasonalEventId | null = ACTIVE_SEASONAL_EVENT): readonly SeasonalPageTarget[] {
  if (eventId === "yule") return YULE_2026_PAGES;
  return [];
}

export function getChroniclesForActiveHunt(eventId: SeasonalEventId | null = ACTIVE_SEASONAL_EVENT): readonly SeasonalChronicleFragment[] {
  if (eventId === "yule") return YULE_2026_CHRONICLES;
  return [];
}

export function createEmptyHuntProgress(eventId: SeasonalEventId): SeasonalHuntProgress {
  return {
    eventId,
    discoveredPages: [],
    collectorNumber: null,
    claimedAt: null,
  };
}

export function parseStoredHuntProgress(
  raw: string | null,
  eventId: SeasonalEventId,
): SeasonalHuntProgress {
  const validPages = new Set(getPagesForActiveHunt(eventId).map((p) => p.page));
  if (!raw) return createEmptyHuntProgress(eventId);
  try {
    const parsed = JSON.parse(raw) as Partial<SeasonalHuntProgress>;
    const pages = Array.isArray(parsed.discoveredPages)
      ? Array.from(
          new Set(
            parsed.discoveredPages.filter(
              (p): p is SeasonalHuntPage => typeof p === "string" && validPages.has(p as SeasonalHuntPage),
            ),
          ),
        )
      : [];
    const collectorNumber =
      typeof parsed.collectorNumber === "number" && Number.isInteger(parsed.collectorNumber) && parsed.collectorNumber > 0
        ? parsed.collectorNumber
        : null;
    const claimedAt = typeof parsed.claimedAt === "string" ? parsed.claimedAt : null;
    return {
      eventId,
      discoveredPages: pages,
      collectorNumber,
      claimedAt,
    };
  } catch {
    return createEmptyHuntProgress(eventId);
  }
}

export function buildDiscordShareText(
  progress: SeasonalHuntProgress,
  profileName?: string | null,
): string {
  const label = progress.collectorNumber
    ? `Solstice Seeker #${progress.collectorNumber.toLocaleString()}`
    : "Solstice Seeker";
  const prefix = profileName && profileName !== "Main Character" ? `${profileName} (${label})` : label;
  const total = getPagesForActiveHunt(progress.eventId).length || 7;
  return `${prefix} unsealed all ${total} Yulewood Glades Relics on Zenith Companion.`;
}
