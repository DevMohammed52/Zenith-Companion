import type { AssaultRank } from "@/lib/skill-profit";
import type { ProfileHousing } from "@/lib/housing";
import type { ProfileMuseumSnapshot } from "@/lib/museum";

export type ProfileKind = "main" | "alt";
export type CombatStyle = "swordShield" | "dualDaggers" | "bow";
export type ProfileImportSourceMode = "manual" | "imported" | "mixed";

export type ProfileImportSource = {
  mode: ProfileImportSourceMode;
  characterId?: number;
  characterCreatedAt?: string;
  characterHash?: string;
  characterHashTail?: string;
  characterHashDigest?: string;
  importedAt?: string;
  refreshedAt?: string;
  importedSections: string[];
  missingOrPrivate: string[];
  notes: string;
};

export type ProfileOverrideEntry = {
  value: unknown;
  updatedAt: string;
};

export type ProfileSyncedSnapshot = {
  syncedAt?: string;
  characterHash?: string;
  characterHashTail?: string;
  characterHashDigest?: string;
  values: Record<string, unknown>;
  metricsSnapshot?: ProfileMetricsSnapshot;
  previousMetricsSnapshot?: ProfileMetricsSnapshot;
};

export type ProfileFieldSourceKind = "manual" | "imported" | "calculated";

export type ProfileFieldSource = {
  source: ProfileFieldSourceKind;
  updatedAt: string;
  importedAt?: string;
};

export type ProfileSkillSnapshot = {
  level: number | "";
  experience: number | "";
};

export type ProfileLocationSnapshot = {
  id?: number;
  name: string;
  locked?: boolean;
};

export type ProfileGuildSummary = {
  id?: number;
  tag: string;
  level?: number | "";
  position?: string;
};

export type ProfileMetricsSnapshot = {
  importedAt?: string;
  endpointUpdatedAt?: string;
  sourceCharacterId?: number;
  sourceHashTail?: string;
  sourceHashDigest?: string;
  categories: Record<string, Record<string, number>>;
};

export type ProfilePetStats = {
  agility: number | "";
  accuracy: number | "";
  protection: number | "";
  attackPower: number | "";
  movementSpeed: number | "";
  maxHealth: number | "";
  maxStamina: number | "";
  criticalDamage: number | "";
  criticalChance: number | "";
};

export type ProfileOwnedPet = {
  id: string;
  apiId?: number;
  petId?: number;
  species: string;
  nickname: string;
  imageUrl?: string;
  quality: string;
  level: number | "";
  experience: number | "";
  totalExperience: number | "";
  evolution: number | "";
  evolutionMax?: number | "";
  evolutionBonusPerStage?: number | "";
  evolutionCurrentBonus?: number | "";
  evolutionNextBonus?: number | "";
  evolutionCanEvolve?: boolean;
  evolutionTargets: Array<{ key: string; label: string }>;
  active: boolean;
  equipped: boolean;
  source: ProfileFieldSourceKind;
  importedAt?: string;
  hashTail?: string;
  stats: ProfilePetStats;
  health?: {
    current?: number | "";
    maximum?: number | "";
    percentage?: number | "";
  };
  battle?: {
    startedAt?: string;
    endsAt?: string;
  };
  location?: ProfileLocationSnapshot;
  createdAt?: string;
  notes: string;
};

export type CharacterProfile = {
  schemaVersion: 1 | 2;
  id: string;
  name: string;
  kind: ProfileKind;
  className: string;
  imageUrl: string;
  backgroundUrl: string;
  currentStatus: string;
  location?: ProfileLocationSnapshot;
  guild?: ProfileGuildSummary;
  combatStyle: CombatStyle;
  notes: string;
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
  secondaryStats: {
    attackPower: number | "";
    protection: number | "";
    agility: number | "";
    accuracy: number | "";
    criticalChance: number | "";
    criticalDamage: number | "";
    movementSpeed: number | "";
    damage: number | "";
  };
  magicFind: {
    combat: number | "";
    dungeon: number | "";
    worldBoss: number | "";
    dailyStreak: number | "";
    dailyStreakLastAutoDate?: string;
  };
  efficiency: {
    hunting: number | "";
    dungeon: number | "";
  };
  boosts: {
    conquestRank: AssaultRank;
    barteringLevel: number | "";
  };
  timers: {
    activeHours: number | "";
    idleTimerHours: number | "";
  };
  pet: {
    species: string;
    quality: string;
    level: number | "";
    evolution: number | "";
    stats: ProfilePetStats;
    notes: string;
  };
  ownedPets: ProfileOwnedPet[];
  skills: Record<string, ProfileSkillSnapshot>;
  metricsSnapshot?: ProfileMetricsSnapshot;
  gear: Record<string, string>;
  gearTiers: Record<string, number | "">;
  tools: Record<string, string>;
  housing: ProfileHousing;
  importSource: ProfileImportSource;
  fieldSources: Record<string, ProfileFieldSource>;
  synced?: ProfileSyncedSnapshot;
  overrides?: Record<string, ProfileOverrideEntry>;
  museum?: ProfileMuseumSnapshot;
  createdAt: string;
  updatedAt: string;
};

export type ProfilesState = {
  schemaVersion: 1 | 2;
  activeProfileId: string | null;
  profiles: CharacterProfile[];
};

export type ProfileUpdateOptions = {
  source?: ProfileFieldSourceKind;
  fieldPaths?: string[];
  calculatedFieldPaths?: string[];
  markFields?: boolean;
};

export interface MuseumIsolationSubject {
  museum?: ProfileMuseumSnapshot;
  importSource?: Partial<ProfileImportSource>;
}
