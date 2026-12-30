import type { LiveProfileImportCharacter } from "@/lib/live-import-storage";
import { mergeImportedProfileDraft } from "@/lib/profile-import";
import {
  createDefaultProfile,
  isStarterProfile,
  MAX_PROFILES,
  type CharacterProfile,
  type ProfilesState,
} from "@/lib/profiles";

export type RosterSyncAction =
  | "update"
  | "replace-starter"
  | "create"
  | "skip-cap"
  | "skip-ambiguous";

export type RosterSyncPlanItem = {
  index: number;
  character: LiveProfileImportCharacter;
  draftName: string;
  action: RosterSyncAction;
  targetProfileId?: string;
  targetProfileName?: string;
  matchReason?: "hash" | "digest" | "tail" | "name" | "starter";
  assignedKind?: "main" | "alt";
};

export type RosterSyncPlan = {
  items: RosterSyncPlanItem[];
  updateCount: number;
  createCount: number;
  replaceStarterCount: number;
  skipCapCount: number;
  skipAmbiguousCount: number;
  actionableCount: number;
};

export type BulkApplyResult = {
  nextState: ProfilesState;
  appliedIndexes: number[];
  updatedCount: number;
  createdCount: number;
  replacedStarterCount: number;
  skippedCount: number;
  fieldsUpdatedCount: number;
  manualKeptCount: number;
};

function normName(value?: string): string {
  return (value || "").trim().toLowerCase();
}

function resolveCharacterHash(
  character: LiveProfileImportCharacter,
  options?: { fallbackHash?: string; rootHashTail?: string },
): string | undefined {
  const ownHash = character.draft?.importSource?.characterHash?.trim();
  if (ownHash) return ownHash;

  const fallback = options?.fallbackHash?.trim();
  if (!fallback) return undefined;

  const draftTail = character.draft?.importSource?.characterHashTail?.toLowerCase();
  const rootTail = (options?.rootHashTail || fallback.slice(-12)).toLowerCase();
  if (draftTail && draftTail === rootTail) return fallback;
  if (character.role === "root" && !draftTail) return fallback;
  return undefined;
}

function findMatchingProfile(
  profiles: CharacterProfile[],
  claimedIds: Set<string>,
  character: LiveProfileImportCharacter,
  characterHash?: string,
): { profile?: CharacterProfile; reason?: RosterSyncPlanItem["matchReason"]; ambiguous?: boolean } {
  const available = profiles.filter((p) => !claimedIds.has(p.id) && !isStarterProfile(p));
  const draftSource = character.draft?.importSource;

  if (characterHash) {
    const hashMatch = available.find(
      (p) => p.importSource?.characterHash === characterHash || p.synced?.characterHash === characterHash,
    );
    if (hashMatch) return { profile: hashMatch, reason: "hash" };
  }

  const digest = draftSource?.characterHashDigest?.toLowerCase();
  if (digest) {
    const digestMatch = available.find(
      (p) =>
        p.importSource?.characterHashDigest?.toLowerCase() === digest ||
        p.synced?.characterHashDigest?.toLowerCase() === digest,
    );
    if (digestMatch) return { profile: digestMatch, reason: "digest" };
  }

  const tail = draftSource?.characterHashTail?.toLowerCase();
  if (tail) {
    const tailMatches = available.filter((p) => {
      const pTail = (p.importSource?.characterHashTail || p.synced?.characterHashTail || "").toLowerCase();
      if (pTail !== tail) return false;
      const pDigest = (p.importSource?.characterHashDigest || p.synced?.characterHashDigest || "").toLowerCase();
      if (digest && pDigest && pDigest !== digest) return false;
      return true;
    });
    if (tailMatches.length === 1) return { profile: tailMatches[0], reason: "tail" };
    if (tailMatches.length > 1) return { ambiguous: true };
  }

  const name = normName(character.draft?.name);
  if (name) {
    const nameMatches = available.filter((p) => normName(p.name) === name);
    if (nameMatches.length === 1) return { profile: nameMatches[0], reason: "name" };
    if (nameMatches.length > 1) return { ambiguous: true };
  }

  return {};
}

export function planBulkProfileImport(
  existingProfiles: CharacterProfile[],
  characters: LiveProfileImportCharacter[],
  options?: { fallbackHash?: string; rootHashTail?: string; savedDraftIndexes?: number[] },
): RosterSyncPlan {
  const claimedIds = new Set<string>();
  const savedSet = new Set(options?.savedDraftIndexes || []);
  const onlyStarter = existingProfiles.length === 1 && isStarterProfile(existingProfiles[0]);
  let starterAvailable = onlyStarter;
  let slotsUsed = onlyStarter ? 0 : existingProfiles.length;
  let hasMain = !onlyStarter && existingProfiles.some((p) => p.kind === "main");

  const items: RosterSyncPlanItem[] = [];
  let updateCount = 0;
  let createCount = 0;
  let replaceStarterCount = 0;
  let skipCapCount = 0;
  let skipAmbiguousCount = 0;

  // Pass 1: lock exact matches first so unmatched entries never steal a slot or starter
  const matchByIndex = new Map<number, ReturnType<typeof findMatchingProfile>>();
  for (let i = 0; i < characters.length; i += 1) {
    const character = characters[i];
    if (!character?.draft) continue;
    const hash = resolveCharacterHash(character, options);
    const match = findMatchingProfile(existingProfiles, claimedIds, character, hash);
    if (match.profile) claimedIds.add(match.profile.id);
    matchByIndex.set(i, match);
  }

  // Pass 2: assign deterministic actions in display order
  for (let i = 0; i < characters.length; i += 1) {
    const character = characters[i];
    const draft = character?.draft;
    if (!draft) continue;
    const draftName = draft.name?.trim() || "Unnamed Character";
    const match = matchByIndex.get(i) || {};

    if (match.profile) {
      if (!savedSet.has(i)) updateCount += 1;
      items.push({
        index: i,
        character,
        draftName,
        action: "update",
        targetProfileId: match.profile.id,
        targetProfileName: match.profile.name || "Unnamed Character",
        matchReason: match.reason,
        assignedKind: match.profile.kind,
      });
      continue;
    }

    if (match.ambiguous) {
      if (!savedSet.has(i)) skipAmbiguousCount += 1;
      items.push({
        index: i,
        character,
        draftName,
        action: "skip-ambiguous",
      });
      continue;
    }

    if (starterAvailable) {
      starterAvailable = false;
      slotsUsed += 1;
      hasMain = true;
      if (!savedSet.has(i)) replaceStarterCount += 1;
      items.push({
        index: i,
        character,
        draftName,
        action: "replace-starter",
        targetProfileId: existingProfiles[0].id,
        targetProfileName: existingProfiles[0].name || "Main Character",
        matchReason: "starter",
        assignedKind: "main",
      });
      continue;
    }

    if (slotsUsed < MAX_PROFILES) {
      slotsUsed += 1;
      const assignedKind: "main" | "alt" = hasMain ? "alt" : "main";
      hasMain = true;
      if (!savedSet.has(i)) createCount += 1;
      items.push({
        index: i,
        character,
        draftName,
        action: "create",
        assignedKind,
      });
      continue;
    }

    if (!savedSet.has(i)) skipCapCount += 1;
    items.push({
      index: i,
      character,
      draftName,
      action: "skip-cap",
    });
  }

  return {
    items,
    updateCount,
    createCount,
    replaceStarterCount,
    skipCapCount,
    skipAmbiguousCount,
    actionableCount: updateCount + createCount + replaceStarterCount,
  };
}

export function applyBulkProfileImportPlan(
  state: ProfilesState,
  plan: RosterSyncPlan,
  options?: { fallbackHash?: string; rootHashTail?: string; savedDraftIndexes?: number[]; nowIso?: string },
): BulkApplyResult {
  const nowIso = options?.nowIso || new Date().toISOString();
  const savedSet = new Set(options?.savedDraftIndexes || []);
  const nextProfiles = [...state.profiles];
  const appliedIndexes: number[] = [];
  let updatedCount = 0;
  let createdCount = 0;
  let replacedStarterCount = 0;
  let skippedCount = 0;
  let fieldsUpdatedCount = 0;
  let manualKeptCount = 0;
  let nextActiveId = state.activeProfileId;

  for (const item of plan.items) {
    if (savedSet.has(item.index)) continue;
    const draft = item.character.draft;
    if (!draft) continue;

    if (item.action === "skip-cap" || item.action === "skip-ambiguous") {
      skippedCount += 1;
      continue;
    }

    const characterHash = resolveCharacterHash(item.character, options);

    if (item.action === "update" && item.targetProfileId) {
      const idx = nextProfiles.findIndex((p) => p.id === item.targetProfileId);
      if (idx === -1) {
        skippedCount += 1;
        continue;
      }
      const existing = nextProfiles[idx];
      const merged = mergeImportedProfileDraft(existing, draft, nowIso, { characterHash });
      nextProfiles[idx] = { ...merged.profile, id: existing.id, kind: existing.kind };
      fieldsUpdatedCount += merged.appliedPaths.length;
      manualKeptCount += merged.skippedManualPaths.length;
      updatedCount += 1;
      appliedIndexes.push(item.index);
      continue;
    }

    if (item.action === "replace-starter" && item.targetProfileId) {
      const idx = nextProfiles.findIndex((p) => p.id === item.targetProfileId);
      const base = idx !== -1 ? { ...nextProfiles[idx], kind: "main" as const } : { ...createDefaultProfile(""), kind: "main" as const };
      const merged = mergeImportedProfileDraft(base, draft, nowIso, { characterHash });
      const replaced: CharacterProfile = { ...merged.profile, id: base.id, kind: "main" };
      if (idx !== -1) {
        nextProfiles[idx] = replaced;
      } else {
        nextProfiles.push(replaced);
      }
      nextActiveId = replaced.id;
      fieldsUpdatedCount += merged.appliedPaths.length;
      manualKeptCount += merged.skippedManualPaths.length;
      replacedStarterCount += 1;
      appliedIndexes.push(item.index);
      continue;
    }

    if (item.action === "create") {
      if (nextProfiles.length >= MAX_PROFILES) {
        skippedCount += 1;
        continue;
      }
      const kind = item.assignedKind || "alt";
      const base = { ...createDefaultProfile(""), kind };
      const merged = mergeImportedProfileDraft(base, draft, nowIso, { characterHash });
      const created: CharacterProfile = { ...merged.profile, kind };
      nextProfiles.push(created);
      if (!nextActiveId) nextActiveId = created.id;
      fieldsUpdatedCount += merged.appliedPaths.length;
      manualKeptCount += merged.skippedManualPaths.length;
      createdCount += 1;
      appliedIndexes.push(item.index);
    }
  }

  // Keep fresh rosters cleanly ordered: main first, then creation date / ID ascending
  if (replacedStarterCount > 0 || (state.profiles.length <= 1 && createdCount > 0)) {
    nextProfiles.sort((a, b) => {
      if (a.kind !== b.kind) return a.kind === "main" ? -1 : 1;
      const aCreated = Date.parse(a.importSource?.characterCreatedAt || "");
      const bCreated = Date.parse(b.importSource?.characterCreatedAt || "");
      if (Number.isFinite(aCreated) && Number.isFinite(bCreated) && aCreated !== bCreated) {
        return aCreated - bCreated;
      }
      const aId = Number(a.importSource?.characterId);
      const bId = Number(b.importSource?.characterId);
      if (Number.isFinite(aId) && Number.isFinite(bId) && aId !== bId) return aId - bId;
      return 0;
    });
  }

  return {
    nextState: {
      ...state,
      activeProfileId: nextActiveId || nextProfiles[0]?.id || null,
      profiles: nextProfiles.slice(0, MAX_PROFILES),
    },
    appliedIndexes,
    updatedCount,
    createdCount,
    replacedStarterCount,
    skippedCount,
    fieldsUpdatedCount,
    manualKeptCount,
  };
}
