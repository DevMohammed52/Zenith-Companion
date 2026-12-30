import type { ProfileOwnedPet, ProfileSkillSnapshot } from "../../src/lib/profiles";

export declare const API_STAT_TO_PROFILE_STAT: Record<string, string>;
export declare const API_CLASS_TO_PROFILE_CLASS: Record<string, string>;
export declare const LEVEL_100_EXPERIENCE: number;
export declare const ASCENSION_EXPERIENCE_STEP: number;
export declare const ASCENSION_SKILL_KEYS: Set<string>;

export declare function sha256Hex(ascii: string): string;

export interface WorkerNormalizedProfileInput {
  hash?: string;
  characterHashDigest?: string;
  information?: unknown;
  metrics?: unknown;
  pets?: unknown;
  museum?: unknown;
  importedAt?: string;
}

export declare function normalizeApiClassName(value: unknown): string;

export declare function normalizeIdleMmoProfileImport(
  input: WorkerNormalizedProfileInput,
): {
  name: string;
  className: string;
  imageUrl: string;
  backgroundUrl: string;
  currentStatus: string;
  location?: { id?: number; name: string };
  guild?: { id?: number; tag: string; level?: number | ""; position: string };
  levels: {
    totalLevel: number | "";
    combat: number | "";
    strength: number | "";
    defence: number | "";
    speed: number | "";
    dexterity: number | "";
    huntingMastery: number | "";
    dungeoneering: number | "";
    petMastery: number | "";
  };
  boosts?: { barteringLevel: number };
  skills: Record<string, ProfileSkillSnapshot>;
  pet?: {
    species: string;
    quality: string;
    level: number | "";
    evolution: number | "";
    stats: Record<
      | "agility"
      | "accuracy"
      | "protection"
      | "attackPower"
      | "movementSpeed"
      | "maxHealth"
      | "maxStamina"
      | "criticalDamage"
      | "criticalChance",
      number | ""
    >;
    notes: string;
  };
  ownedPets: ProfileOwnedPet[];
  museum?: unknown;
  metricsSnapshot?: {
    importedAt: string;
    endpointUpdatedAt?: string;
    sourceCharacterId?: number;
    sourceHashTail?: string;
    sourceHashDigest?: string;
    categories: Record<string, Record<string, number>>;
  };
  importSource: {
    mode: "imported";
    characterId?: number;
    characterCreatedAt?: string;
    characterHashTail?: string;
    characterHashDigest?: string;
    importedAt: string;
    refreshedAt: string;
    importedSections: string[];
    missingOrPrivate: string[];
    notes: string;
  };
};
