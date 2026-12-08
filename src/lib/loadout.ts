import { calculateHousingBuffs, getHousingIdleHoursForActivity, getProfileBaseIdleActionHours, type HousingActivity, type HousingBuffSummary } from "@/lib/housing";
import { getBarteringMultiplier, getMarketTaxMultiplier, getMarketTaxRate } from "@/lib/market-pricing";
import { getProfileBarteringBoost, getProfileConquestRank } from "@/lib/profile-calculations";
import { isStarterProfile } from "@/lib/profile-starter";
import type { CharacterProfile } from "@/lib/profiles";
import type { Preferences } from "@/lib/preferences";
import type { AssaultRank } from "@/lib/skill-profit";

export interface LoadoutOverrides {
  membership?: boolean | null;
  barteringBoost?: number | "" | null;
  conquestRank?: AssaultRank | "profile" | null;
}

export interface LoadoutResolveInput {
  activeProfile?: CharacterProfile | null;
  preferences: Pick<Preferences, "membership" | "barteringBoost" | "assaultRank">;
  overrides?: LoadoutOverrides;
  unconfiguredBaseHours?: number;
}

export interface ResolvedLoadout {
  configuredProfile: CharacterProfile | null;
  hasConfiguredProfile: boolean;
  activeProfileName: string;
  profileClassName: string;
  profileMembership: boolean;
  effectiveMembership: boolean;
  hasMembershipOverride: boolean;
  taxRate: number;
  taxMultiplier: number;
  profileBarteringBoost: number;
  effectiveBarteringBoost: number;
  barteringMultiplier: number;
  profileConquestRank: AssaultRank;
  effectiveConquestRank: AssaultRank;
  housingSummary: HousingBuffSummary;
  baseIdleHours: number;
}

/** Returns the active profile only when configured beyond starter defaults. */
export function resolveConfiguredProfile(activeProfile?: CharacterProfile | null): CharacterProfile | null {
  return activeProfile && !isStarterProfile(activeProfile) ? activeProfile : null;
}

/** Clamps a manual What-If bartering boost override to IdleMMO's 0..20% skill range. */
export function clampBarteringOverride(value: number | "" | null | undefined): number | null {
  if (value === "" || value === null || value === undefined) return null;
  const parsed = Number(value);
  return Number.isFinite(parsed) ? Math.max(0, Math.min(20, parsed)) : null;
}

/** Resolves effective loadout multipliers and defaults from profile, settings, and temporary What-If overrides. */
export function resolveEffectiveLoadout({
  activeProfile,
  preferences,
  overrides,
  unconfiguredBaseHours,
}: LoadoutResolveInput): ResolvedLoadout {
  const configuredProfile = resolveConfiguredProfile(activeProfile);
  const hasConfiguredProfile = Boolean(configuredProfile);
  const activeProfileName = configuredProfile?.name || "Configured Character";
  const profileClassName = configuredProfile?.className || "";

  const profileMembership = Boolean(preferences?.membership);
  const hasMembershipOverride = overrides?.membership !== null && overrides?.membership !== undefined;
  const effectiveMembership = hasMembershipOverride ? Boolean(overrides?.membership) : profileMembership;

  const taxRate = getMarketTaxRate(effectiveMembership);
  const taxMultiplier = getMarketTaxMultiplier(effectiveMembership);

  const profileBarteringBoost = Number(
    configuredProfile ? getProfileBarteringBoost(configuredProfile) : preferences?.barteringBoost || 0,
  ) || 0;
  const clampedBartering = clampBarteringOverride(overrides?.barteringBoost);
  const effectiveBarteringBoost = clampedBartering !== null ? clampedBartering : profileBarteringBoost;
  const barteringMultiplier = getBarteringMultiplier(effectiveBarteringBoost);

  const profileConquestRank: AssaultRank = configuredProfile
    ? getProfileConquestRank(configuredProfile)
    : preferences?.assaultRank || "none";
  const effectiveConquestRank: AssaultRank =
    overrides?.conquestRank && overrides.conquestRank !== "profile"
      ? overrides.conquestRank
      : profileConquestRank;

  const housingSummary = calculateHousingBuffs(configuredProfile?.housing, {
    profileClassName: configuredProfile?.className,
  });
  const baseIdleHours = configuredProfile
    ? getProfileBaseIdleActionHours(configuredProfile, effectiveMembership)
    : unconfiguredBaseHours ?? (effectiveMembership ? 8 : 6);

  return {
    configuredProfile,
    hasConfiguredProfile,
    activeProfileName,
    profileClassName,
    profileMembership,
    effectiveMembership,
    hasMembershipOverride,
    taxRate,
    taxMultiplier,
    profileBarteringBoost,
    effectiveBarteringBoost,
    barteringMultiplier,
    profileConquestRank,
    effectiveConquestRank,
    housingSummary,
    baseIdleHours,
  };
}

/** Resolves idle session hours for a housing-backed skill or combat activity. */
export function resolveActivitySessionHours({
  loadout,
  activity,
  location,
  customSessionHours = "",
  rigLabel,
}: {
  loadout: Pick<
    ResolvedLoadout,
    "configuredProfile" | "activeProfileName" | "effectiveMembership" | "housingSummary" | "baseIdleHours"
  >;
  activity: HousingActivity;
  location?: string | null;
  customSessionHours?: number | "" | null;
  rigLabel: string;
}) {
  const { configuredProfile, activeProfileName, effectiveMembership, housingSummary, baseIdleHours } = loadout;
  const housingHours = configuredProfile
    ? location !== undefined
      ? getHousingIdleHoursForActivity(housingSummary, activity, location)
      : Number(housingSummary.idleHours[activity] || 0)
    : 0;
  const defaultSessionHours = baseIdleHours + housingHours;
  const hasCustom =
    customSessionHours !== "" &&
    customSessionHours !== null &&
    customSessionHours !== undefined &&
    Number.isFinite(Number(customSessionHours));
  const effectiveSessionHours = hasCustom
    ? Math.max(0.5, Math.min(24, Number(customSessionHours)))
    : defaultSessionHours;
  const sessionHoursSource = hasCustom
    ? "Custom window"
    : configuredProfile
      ? housingHours > 0
        ? `${baseIdleHours}h base + ${housingHours}h ${rigLabel}`
        : `${activeProfileName} (${baseIdleHours}h cap)`
      : effectiveMembership
        ? "8h Member default"
        : "6h Free default";

  return {
    housingHours,
    defaultSessionHours,
    effectiveSessionHours,
    sessionHoursSource,
  };
}
