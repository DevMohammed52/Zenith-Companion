"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  collectProfileFieldPaths,
  createDefaultProfile,
  currentUtcResetDate,
  daysBetweenUtcDates,
  findProfileSkillEntry,
  getProfileSkillInputLevel,
  MAX_PROFILES,
  updateMagicFindFromStreak,
  useProfiles,
  type CharacterProfile,
  type CombatStyle,
  type ProfileFieldSource,
  type ProfileOwnedPet,
  type ProfileSkillSnapshot,
  type ProfileUpdateOptions,
  type ProfilesState,
} from "@/lib/profiles";
import {
  getProfileFieldSyncedValue,
  isProfileFieldOverridden,
} from "@/lib/profile-sync-model";
import { useCatalogData } from "@/context/DataContext";
import { useToast } from "@/components/ui/Toast";
import {
  calculatePetStats,
  calculateProfileSecondaryStats,
  barteringBuffPercent,
  dailyStreakMagicFind,
  deriveProfileWritePatch,
  getClassInfo,
  getPetMasteryStatBonus,
  PROFILE_PET_STAT_FIELDS,
  sortProfileItems,
  type ClassInfo,
  type PetDatabaseRecord,
  type PetMasteryLevelRecord,
  type ProfileItemRecord,
} from "@/lib/profile-calculations";
import {
  calculateHousingBuffs,
  canUseHousingGuestAccess,
  type HousingBuffSummary,
} from "@/lib/housing";
import {
  getLastProfileBackupAt,
  markProfileBackupCopied,
  PROFILE_BACKUP_DUE_MS,
} from "@/lib/local-backup";
import { useModalA11y } from "@/lib/use-modal-a11y";
import { PROFILE_BACKUP_HASH, PROFILE_SECTION_IDS, type ProfileSectionId } from "../types";
import type { PetPickerValue } from "../components/ProfilePetSection";
import { extractCharacterHashInput } from "@/lib/live-import-storage";

export { currentUtcResetDate, daysBetweenUtcDates, updateMagicFindFromStreak };

export function profilePetSnapshotKey(pet: Pick<CharacterProfile["pet"], "species" | "level" | "evolution">): string {
  return `${pet.species.toLowerCase()}::${pet.level || ""}::${pet.evolution || ""}`;
}

export interface UseProfileStateReturn {
  // Profiles context
  state: ProfilesState;
  profile: CharacterProfile | null;
  loaded: boolean;
  addProfile: (name?: string) => CharacterProfile | null;
  duplicateProfile: (profileId: string) => CharacterProfile | null;
  deleteProfile: (profileId: string) => void;
  setActiveProfile: (profileId: string) => void;
  updateProfile: (profileId: string, patch: Partial<CharacterProfile>, options?: ProfileUpdateOptions) => void;
  replaceState: (state: ProfilesState) => void;
  exportProfiles: () => string;
  importProfiles: (payload: string) => { ok: boolean; error?: string };

  // Section Navigation
  activeProfileSection: ProfileSectionId;
  setActiveProfileSection: (section: ProfileSectionId) => void;
  openProfileSection: (section: ProfileSectionId) => void;

  // UI State & Feedback
  setToast: (toast: string) => void;
  openPicker: string | null;
  setOpenPicker: (id: string | null) => void;
  confirmAction: "restore" | "delete" | null;
  setConfirmAction: (action: "restore" | "delete" | null) => void;
  confirmDetails: {
    title: string;
    body: string;
    action: string;
    onConfirm: () => void;
  } | null;
  confirmDialogRef: React.RefObject<HTMLDivElement | null>;
  confirmCancelRef: React.RefObject<HTMLButtonElement | null>;

  // Backup & Storage
  transferText: string;
  setTransferText: (text: string) => void;
  lastBackupAt: number;
  backupDue: boolean;
  handleExport: () => Promise<void>;
  handleCopyValue: (label: string, value: string) => Promise<void>;
  handleImport: () => void;
  confirmImportProfiles: () => void;
  handleDeleteProfile: () => void;
  confirmDeleteProfile: () => void;

  // External Databases & Derived Computations
  petDb: { pets: PetDatabaseRecord[]; mastery?: { levels?: PetMasteryLevelRecord[] } } | null;
  allItemsDb: Record<string, ProfileItemRecord> | null;
  itemByName: Record<string, ProfileItemRecord>;
  itemOptionsByType: Record<string, ProfileItemRecord[]>;
  pets: PetDatabaseRecord[];
  selectedPet: PetDatabaseRecord | undefined;
  petByName: Map<string, PetDatabaseRecord>;
  selectedOwnedPet: ProfileOwnedPet | null;
  classInfo: ClassInfo;
  dailyBonus: number;
  barteringPercent: number;
  petMasteryBonus: number;
  calculatedSecondary: Record<string, number> | null;
  combatStatTotal: number;
  housingSummary: HousingBuffSummary;
  canUseGuestHousing: boolean;

  // Mutation Handlers
  patchActive: (patch: Partial<CharacterProfile>, options?: ProfileUpdateOptions) => void;
  fieldSource: (path: string) => ProfileFieldSource | undefined;
  isFieldOverridden: (path: string) => boolean;
  getFieldSyncedValue: (path: string) => { found: boolean; value: unknown };
  overrideCount: number;
  resetField: (path: string) => void;
  resetAllOverrides: () => void;
  updateNested: <Section extends keyof CharacterProfile, Key extends keyof CharacterProfile[Section]>(
    section: Section,
    key: Key,
    value: CharacterProfile[Section][Key],
  ) => void;
  getSkillInputLevel: (skillKey: string) => number | "";
  updateSkillLevel: (skillKey: string, levelValue: number | "") => void;
  updateDailyStreak: (value: number | "") => void;
  selectPet: (selection: PetPickerValue | null) => void;
  updatePetFormula: (patch: Partial<CharacterProfile["pet"]>) => void;
  updateCombatStyle: (combatStyle: CombatStyle) => void;
  profileHashDraft: string;
  setProfileHashDraft: (hash: string) => void;
  handleCreateProfileFromHash: () => void;
}

export function useProfileState(): UseProfileStateReturn {
  const {
    state,
    activeProfile,
    loaded,
    addProfile,
    duplicateProfile,
    deleteProfile,
    setActiveProfile,
    updateProfile,
    resetProfileField,
    resetProfileOverrides,
    replaceState,
    exportProfiles,
    importProfiles,
  } = useProfiles();

  const { toast: toastApi } = useToast();
  const [transferText, setTransferText] = useState("");
  const [profileHashDraft, setProfileHashDraft] = useState("");
  const [lastBackupAt, setLastBackupAt] = useState(0);

  const setToast = useCallback((message: string) => {
    if (!message) return;
    const lower = message.toLowerCase();
    if (lower.includes("failed") || lower.includes("limit") || lower.includes("valid") || lower.includes("error")) {
      toastApi.error(message);
    } else if (lower.includes("empty") || lower.includes("paste")) {
      toastApi.warning(message);
    } else if (lower.includes("copied") || lower.includes("saved") || lower.includes("imported") || lower.includes("deleted") || lower.includes("added") || lower.includes("created") || lower.includes("restored") || lower.includes("duplicated")) {
      toastApi.success(message);
    } else {
      toastApi.info(message);
    }
  }, [toastApi]);
  const [openPicker, setOpenPicker] = useState<string | null>(null);
  const [confirmAction, setConfirmAction] = useState<"restore" | "delete" | null>(null);
  const [activeProfileSection, setActiveProfileSection] = useState<ProfileSectionId>("identity");
  const [petDb, setPetDb] = useState<{ pets: PetDatabaseRecord[]; mastery?: { levels?: PetMasteryLevelRecord[] } } | null>(null);

  const confirmCancelRef = useRef<HTMLButtonElement | null>(null);

  const profile = activeProfile;
  const backupDue = state.profiles.length > 0 && (!lastBackupAt || Date.now() - lastBackupAt > PROFILE_BACKUP_DUE_MS);
  const hasEquippedGear = Boolean(profile && Object.values(profile.gear || {}).some(Boolean));
  const needsItemData =
    activeProfileSection === "gear" ||
    (hasEquippedGear && (
      activeProfileSection === "identity" ||
      activeProfileSection === "levels" ||
      activeProfileSection === "pet" ||
      activeProfileSection === "combat"
    ));
  const needsPetData = activeProfileSection === "pet" || activeProfileSection === "levels";
  const { allItemsDb, catalogIndexes } = useCatalogData({ autoLoad: needsItemData });

  const housingSummary = useMemo(
    () => calculateHousingBuffs(profile?.housing, { profileClassName: profile?.className }),
    [profile?.className, profile?.housing],
  );
  const canUseGuestHousing = canUseHousingGuestAccess(profile?.className);

  useEffect(() => {
    if (!needsPetData || petDb) return;
    let cancelled = false;
    fetch("/pet-database.json")
      .then((response) => response.ok ? response.json() : null)
      .then((data) => {
        if (!cancelled) setPetDb(data);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [needsPetData, petDb]);

  useEffect(() => {
    setLastBackupAt(getLastProfileBackupAt());
  }, []);

  useEffect(() => {
    const syncSectionFromHash = () => {
      if (window.location.hash === PROFILE_BACKUP_HASH) {
        setActiveProfileSection("transfer");
        return;
      }
      const section = window.location.hash.replace(/^#profile-/, "") as ProfileSectionId;
      if (PROFILE_SECTION_IDS.has(section)) setActiveProfileSection(section);
    };
    syncSectionFromHash();
    window.addEventListener("hashchange", syncSectionFromHash);
    return () => window.removeEventListener("hashchange", syncSectionFromHash);
  }, []);

  useEffect(() => {
    if (activeProfileSection !== "transfer" || window.location.hash !== PROFILE_BACKUP_HASH) return;
    const frame = window.requestAnimationFrame(() => {
      const target = document.getElementById("profile-backup");
      if (!(target instanceof HTMLDetailsElement)) return;
      target.open = true;
      const prefersReducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      const stickyOffset = window.matchMedia("(max-width: 1180px)").matches ? 92 : 24;
      const top = Math.max(0, window.scrollY + target.getBoundingClientRect().top - stickyOffset);
      target.focus({ preventScroll: true });
      window.scrollTo({ top, behavior: prefersReducedMotion ? "auto" : "smooth" });
    });
    return () => window.cancelAnimationFrame(frame);
  }, [activeProfileSection]);

  const openProfileSection = useCallback((section: ProfileSectionId) => {
    setActiveProfileSection(section);
    setOpenPicker(null);
    const nextHash = `#profile-${section}`;
    if (window.location.hash !== nextHash) {
      window.history.pushState(null, "", nextHash);
    }
    window.requestAnimationFrame(() => {
      const target = document.getElementById(`profile-${section}`);
      if (!target) return;
      const prefersReducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      const stickyOffset = window.matchMedia("(max-width: 1180px)").matches ? 92 : 24;
      const top = Math.max(0, window.scrollY + target.getBoundingClientRect().top - stickyOffset);
      target.focus({ preventScroll: true });
      window.scrollTo({ top, behavior: prefersReducedMotion ? "auto" : "smooth" });
    });
  }, []);

  const itemOptionsByType = useMemo(() => {
    const grouped: Record<string, ProfileItemRecord[]> = {};
    for (const [type, list] of Object.entries(catalogIndexes.itemsByType)) {
      grouped[type] = sortProfileItems(list as ProfileItemRecord[]);
    }
    return grouped;
  }, [catalogIndexes.itemsByType]);

  const itemByName = useMemo(() => (allItemsDb || {}) as Record<string, ProfileItemRecord>, [allItemsDb]);

  const pets = useMemo(() => [...(petDb?.pets || [])].sort((a, b) => {
    const rarityOrder = ["UNKNOWN", "STANDARD", "REFINED", "PREMIUM", "EPIC", "LEGENDARY", "MYTHIC", "UNIQUE"];
    const qualityDelta = rarityOrder.indexOf(String(b.quality || "UNKNOWN")) - rarityOrder.indexOf(String(a.quality || "UNKNOWN"));
    if (qualityDelta !== 0) return qualityDelta;
    return a.name.localeCompare(b.name);
  }), [petDb]);

  const selectedPet = useMemo(() => pets.find((pet) => pet.name === profile?.pet.species), [pets, profile?.pet.species]);
  const petByName = useMemo(() => new Map(pets.map((pet) => [pet.name, pet])), [pets]);
  const selectedOwnedPet = useMemo(() => {
    if (!profile?.ownedPets.length) return null;
    const active = profile.ownedPets.find((pet) => pet.active || pet.equipped);
    if (active) return active;
    const activeKey = profilePetSnapshotKey(profile.pet);
    return profile.ownedPets.find((pet) => profilePetSnapshotKey(pet) === activeKey) || null;
  }, [profile]);

  const classInfo = getClassInfo(profile?.className || "Other");
  const dailyBonus = dailyStreakMagicFind(profile?.magicFind.dailyStreak ?? 0);
  const barteringPercent = barteringBuffPercent(profile?.boosts.barteringLevel ?? 0);
  const petMasteryBonus = getPetMasteryStatBonus(petDb?.mastery?.levels, profile?.levels.petMastery ?? 1);

  const calculatedSecondary = useMemo(() => (
    profile ? calculateProfileSecondaryStats(profile, itemByName) : null
  ), [itemByName, profile]);

  const combatStatTotal = calculatedSecondary
    ? calculatedSecondary.attackPower + calculatedSecondary.protection + calculatedSecondary.agility + calculatedSecondary.accuracy
    : 0;

  const patchActive = useCallback((patch: Partial<CharacterProfile>, options?: ProfileUpdateOptions) => {
    if (!profile) return;
    const explicitPaths = options?.fieldPaths || collectProfileFieldPaths(patch);
    const derived = deriveProfileWritePatch(profile, patch, {
      itemByName,
      selectedPet,
      petDbMasteryLevels: petDb?.mastery?.levels,
      explicitFieldPaths: explicitPaths,
    });
    updateProfile(profile.id, derived.patch, {
      ...options,
      fieldPaths: explicitPaths,
      calculatedFieldPaths: [
        ...(options?.calculatedFieldPaths || []),
        ...derived.calculatedFieldPaths,
      ],
    });
  }, [itemByName, petDb?.mastery?.levels, profile, selectedPet, updateProfile]);

  const fieldSource = useCallback((path: string) => profile?.fieldSources?.[path], [profile?.fieldSources]);
  const isFieldOverridden = useCallback((path: string) => isProfileFieldOverridden(profile, path), [profile]);
  const getFieldSyncedValue = useCallback((path: string) => getProfileFieldSyncedValue(profile, path), [profile]);
  const overrideCount = Object.keys(profile?.overrides || {}).length;

  const resetField = useCallback((path: string) => {
    if (!profile) return;
    resetProfileField(profile.id, path);
    toastApi.info("Reset to synced value.");
  }, [profile, resetProfileField, toastApi]);

  const resetAllOverrides = useCallback(() => {
    if (!profile) return;
    resetProfileOverrides(profile.id);
    toastApi.info("All manual overrides reset to synced values.");
  }, [profile, resetProfileOverrides, toastApi]);

  const updateNested = useCallback(<Section extends keyof CharacterProfile, Key extends keyof CharacterProfile[Section]>(
    section: Section,
    key: Key,
    value: CharacterProfile[Section][Key],
  ) => {
    if (!profile) return;
    const sectionValue = profile[section];
    if (!sectionValue || typeof sectionValue !== "object") return;
    const fieldPath = `${String(section)}.${String(key)}`;

    if (section === "boosts" && key === "barteringLevel") {
      const existingBartering = profile.skills?.bartering;
      const clampedBartering =
        value === "" ? "" : Math.min(100, Math.max(0, Number(value)));
      patchActive(
        {
          boosts: {
            ...profile.boosts,
            barteringLevel: clampedBartering,
          },
          skills: {
            ...(profile.skills || {}),
            bartering: {
              level: clampedBartering,
              experience: existingBartering?.experience ?? "",
            },
          },
        },
        { fieldPaths: [fieldPath, "skills.bartering.level"] },
      );
      return;
    }

    patchActive(
      {
        [section]: {
          ...(sectionValue as object),
          [key]: value,
        },
      } as Partial<CharacterProfile>,
      { fieldPaths: [fieldPath] },
    );
  }, [patchActive, profile]);

  const getSkillInputLevel = useCallback((skillKey: string): number | "" => {
    return getProfileSkillInputLevel(profile?.skills, skillKey);
  }, [profile?.skills]);

  const updateSkillLevel = useCallback((skillKey: string, levelValue: number | "") => {
    if (!profile) return;
    const currentSkills = profile.skills || {};
    const normalizedTarget = skillKey.trim().toLowerCase().replace(/[\s_]+/g, "-");
    const existingKey =
      Object.keys(currentSkills).find(
        (key) => key.trim().toLowerCase().replace(/[\s_]+/g, "-") === normalizedTarget,
      ) || skillKey;
    const existing = findProfileSkillEntry(currentSkills, existingKey);
    const isBartering = normalizedTarget === "bartering";
    const clampedLevel: number | "" =
      isBartering && levelValue !== ""
        ? Math.min(100, Math.max(0, Number(levelValue)))
        : levelValue;
    const nextEntry: ProfileSkillSnapshot = {
      level: clampedLevel,
      experience: existing?.experience ?? "",
    };
    const nextPatch: Partial<CharacterProfile> = {
      skills: {
        ...currentSkills,
        [existingKey]: nextEntry,
      },
    };
    const paths = [`skills.${existingKey}.level`];
    if (isBartering) {
      nextPatch.boosts = {
        ...profile.boosts,
        barteringLevel: clampedLevel,
      };
      paths.push("boosts.barteringLevel");
    }
    patchActive(nextPatch, {
      source: "manual",
      fieldPaths: paths,
    });
  }, [patchActive, profile]);

  const updateDailyStreak = useCallback((value: number | "") => {
    if (!profile) return;
    const nextMagicFind = updateMagicFindFromStreak(profile.magicFind, value);
    const fieldPaths = ["magicFind.dailyStreak"];
    for (const key of ["combat", "dungeon", "worldBoss"] as const) {
      if (nextMagicFind[key] !== profile.magicFind[key]) {
        fieldPaths.push(`magicFind.${key}`);
      }
    }
    patchActive(
      { magicFind: nextMagicFind },
      {
        source: "manual",
        fieldPaths,
        calculatedFieldPaths: ["magicFind.dailyStreakLastAutoDate"],
      },
    );
  }, [patchActive, profile]);

  const selectPet = useCallback((selection: PetPickerValue | null) => {
    if (!profile) return;
    if (!selection) {
      patchActive(
        {
          pet: {
            ...profile.pet,
            species: "",
            quality: "",
            level: 1,
            evolution: 0,
            notes: "",
            stats: {
              agility: "",
              accuracy: "",
              protection: "",
              attackPower: "",
              movementSpeed: "",
              maxHealth: "",
              maxStamina: "",
              criticalDamage: "",
              criticalChance: "",
            },
          },
          ownedPets: profile.ownedPets.map((pet) => ({ ...pet, active: false, equipped: false })),
        },
        {
          fieldPaths: [
            "pet.species",
            "pet.quality",
            "pet.level",
            "pet.evolution",
            "pet.notes",
            ...PROFILE_PET_STAT_FIELDS.map((key) => `pet.stats.${key}`),
          ],
        },
      );
      return;
    }

    if (selection.kind === "owned") {
      const ownedPet = selection.pet;
      const nextPet = {
        ...profile.pet,
        species: ownedPet.species,
        quality: ownedPet.quality || "",
        level: ownedPet.level || 1,
        evolution: ownedPet.evolution || 0,
        stats: { ...ownedPet.stats },
        notes: ownedPet.notes || `${ownedPet.nickname || ownedPet.species} owned snapshot`,
      };
      const isImportedOwned = ownedPet.source === "imported";
      let nextOverrides = profile.overrides;
      if (isImportedOwned && profile.overrides) {
        nextOverrides = Object.fromEntries(
          Object.entries(profile.overrides).filter(([key]) => key !== "pet" && !key.startsWith("pet.")),
        );
      }
      patchActive(
        {
          pet: nextPet,
          ownedPets: profile.ownedPets.map((pet) => ({
            ...pet,
            active: pet.id === ownedPet.id,
            equipped: pet.id === ownedPet.id,
          })),
          ...(isImportedOwned ? { overrides: nextOverrides } : {}),
        },
        {
          source: isImportedOwned ? "imported" : "manual",
          fieldPaths: [
            "pet.species",
            "pet.quality",
            "pet.level",
            "pet.evolution",
            "pet.notes",
            ...PROFILE_PET_STAT_FIELDS.map((key) => `pet.stats.${key}`),
          ],
        },
      );
      return;
    }

    const pet = selection.pet;
    const stats = calculatePetStats(pet, profile.pet.level || 1, profile.pet.evolution || 0, petMasteryBonus);
    patchActive(
      {
        pet: {
          ...profile.pet,
          species: pet.name,
          quality: pet.quality || "",
          stats,
          notes: `${pet.name}${pet.acquisition?.[0]?.boss ? ` from ${pet.acquisition[0].boss}` : ""}`,
        },
        ownedPets: profile.ownedPets.map((ownedPet) => ({ ...ownedPet, active: false, equipped: false })),
      },
      {
        fieldPaths: ["pet.species", "pet.quality", "pet.notes"],
        calculatedFieldPaths: PROFILE_PET_STAT_FIELDS.map((key) => `pet.stats.${key}`),
      },
    );
  }, [patchActive, petMasteryBonus, profile]);

  const updatePetFormula = useCallback((patch: Partial<CharacterProfile["pet"]>) => {
    if (!profile) return;
    const nextPet = { ...profile.pet, ...patch };
    const fieldPaths: string[] = [];
    for (const key of Object.keys(patch) as Array<keyof CharacterProfile["pet"]>) {
      if (key === "stats" && patch.stats && typeof patch.stats === "object") {
        for (const statKey of Object.keys(patch.stats)) {
          fieldPaths.push(`pet.stats.${statKey}`);
        }
      } else {
        fieldPaths.push(`pet.${key}`);
      }
    }
    patchActive(
      { pet: nextPet },
      { fieldPaths },
    );
  }, [patchActive, profile]);

  const handleExport = useCallback(async () => {
    const payload = exportProfiles();
    setTransferText(payload);
    markProfileBackupCopied();
    setLastBackupAt(getLastProfileBackupAt());
    try {
      await navigator.clipboard?.writeText(payload);
      setToast("Profile export copied to clipboard.");
    } catch {
      setToast("Profile export generated below.");
    }
  }, [exportProfiles]);

  const handleCopyValue = useCallback(async (label: string, value: string) => {
    const text = value.trim();
    if (!text) {
      setToast(`${label} is empty.`);
      return;
    }
    try {
      await navigator.clipboard?.writeText(text);
      setToast(`${label} copied.`);
    } catch {
      setToast(`${label}: ${text}`);
    }
  }, []);

  const handleImport = useCallback(() => {
    if (!transferText.trim()) {
      setToast("Paste a profile export before importing.");
      return;
    }
    setConfirmAction("restore");
  }, [transferText]);

  const confirmImportProfiles = useCallback(() => {
    const result = importProfiles(transferText);
    setConfirmAction(null);
    setToast(result.ok ? "Profiles imported into this browser." : result.error || "Import failed.");
  }, [importProfiles, transferText]);

  const handleDeleteProfile = useCallback(() => {
    if (!profile) return;
    setConfirmAction("delete");
  }, [profile]);

  const confirmDeleteProfile = useCallback(() => {
    if (!profile) return;
    deleteProfile(profile.id);
    setConfirmAction(null);
    setToast("Profile deleted.");
  }, [deleteProfile, profile]);

  const handleCreateProfileFromHash = useCallback(() => {
    const parsed = extractCharacterHashInput(profileHashDraft);
    if (state.profiles.length >= MAX_PROFILES) {
      setToast("Profile limit reached.");
      return;
    }
    if (!parsed.ok) {
      setToast(parsed.error);
      return;
    }
    const hash = parsed.hash;
    const created = {
      ...createDefaultProfile(`Character ${state.profiles.length + 1}`),
      kind: "alt" as const,
      importSource: {
        mode: "manual" as const,
        characterHashTail: hash.slice(-12),
        importedSections: [],
        missingOrPrivate: [],
        notes: "Hash reference saved for a future optional profile import.",
      },
    };
    replaceState({
      ...state,
      activeProfileId: created.id,
      profiles: [...state.profiles, created],
    });
    setProfileHashDraft("");
    setToast("Alt profile created. Switch to it, then import that character's hash.");
  }, [profileHashDraft, replaceState, state]);

  const updateCombatStyle = useCallback((combatStyle: CombatStyle) => {
    if (!profile) return;
    const nextGear = { ...profile.gear };
    const clearedSlotPaths: string[] = [];
    if (combatStyle === "swordShield") {
      if (nextGear.offhandWeapon !== "") clearedSlotPaths.push("gear.offhandWeapon");
      if (nextGear.bow !== "") clearedSlotPaths.push("gear.bow");
      nextGear.offhandWeapon = "";
      nextGear.bow = "";
    } else if (combatStyle === "dualDaggers") {
      if (nextGear.shield !== "") clearedSlotPaths.push("gear.shield");
      if (nextGear.bow !== "") clearedSlotPaths.push("gear.bow");
      nextGear.shield = "";
      nextGear.bow = "";
    } else {
      if (nextGear.weapon !== "") clearedSlotPaths.push("gear.weapon");
      if (nextGear.offhandWeapon !== "") clearedSlotPaths.push("gear.offhandWeapon");
      if (nextGear.shield !== "") clearedSlotPaths.push("gear.shield");
      nextGear.weapon = "";
      nextGear.offhandWeapon = "";
      nextGear.shield = "";
    }
    patchActive(
      { combatStyle, gear: nextGear },
      { fieldPaths: ["combatStyle", ...clearedSlotPaths] },
    );
  }, [patchActive, profile]);

  const confirmDetails = useMemo(() => {
    if (confirmAction === "restore") {
      return {
        title: "Restore Profile Backup",
        body: `Replace the current ${state.profiles.length.toLocaleString()} local profile${state.profiles.length === 1 ? "" : "s"} in this browser with the pasted backup JSON? This does not affect IdleMMO or cloud data.`,
        action: "Restore profiles",
        onConfirm: confirmImportProfiles,
      };
    }
    if (confirmAction === "delete") {
      return {
        title: "Delete Profile",
        body: `Delete "${profile?.name || "Unnamed"}" from this browser? Profile-scoped local planner data for this character may no longer be reachable.`,
        action: "Delete profile",
        onConfirm: confirmDeleteProfile,
      };
    }
    return null;
  }, [confirmAction, confirmDeleteProfile, confirmImportProfiles, profile?.name, state.profiles.length]);

  const confirmDialogRef = useModalA11y<HTMLDivElement>(
    Boolean(confirmDetails),
    () => setConfirmAction(null),
    { initialFocusRef: confirmCancelRef },
  );

  return {
    state,
    profile,
    loaded,
    addProfile,
    duplicateProfile,
    deleteProfile,
    setActiveProfile,
    updateProfile,
    replaceState,
    exportProfiles,
    importProfiles,
    activeProfileSection,
    setActiveProfileSection,
    openProfileSection,
    setToast,
    openPicker,
    setOpenPicker,
    confirmAction,
    setConfirmAction,
    confirmDetails,
    confirmDialogRef,
    confirmCancelRef,
    transferText,
    setTransferText,
    lastBackupAt,
    backupDue,
    handleExport,
    handleCopyValue,
    handleImport,
    confirmImportProfiles,
    handleDeleteProfile,
    confirmDeleteProfile,
    petDb,
    allItemsDb,
    itemByName,
    itemOptionsByType,
    pets,
    selectedPet,
    petByName,
    selectedOwnedPet,
    classInfo,
    dailyBonus,
    barteringPercent,
    petMasteryBonus,
    calculatedSecondary,
    combatStatTotal,
    housingSummary,
    canUseGuestHousing,
    patchActive,
    fieldSource,
    isFieldOverridden,
    getFieldSyncedValue,
    overrideCount,
    resetField,
    resetAllOverrides,
    updateNested,
    getSkillInputLevel,
    updateSkillLevel,
    updateDailyStreak,
    selectPet,
    updatePetFormula,
    updateCombatStyle,
    profileHashDraft,
    setProfileHashDraft,
    handleCreateProfileFromHash,
  };
}
