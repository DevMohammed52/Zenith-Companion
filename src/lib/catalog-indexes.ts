import {
  SUPPORTED_ESSENCE_SKILLS,
  type EssenceSkillName,
} from "@/lib/essences";

export type CatalogItemRecord = {
  name?: string;
  vendor_price?: number;
  quality?: string;
  type?: string;
  is_tradeable?: boolean;
  effects?: Array<{
    value?: number;
    target?: string;
    attribute?: string;
    value_type?: string;
  }>;
  recipe?: {
    skill?: string;
    result?: {
      item_name?: string;
    };
  };
} & Record<string, any>;

export type CatalogItemLookup = Record<string, CatalogItemRecord>;

export type CatalogIndexes = {
  itemsByLowerName: Record<string, CatalogItemRecord>;
  itemsByType: Record<string, CatalogItemRecord[]>;
  recipeByOutputName: Record<string, CatalogItemRecord>;
  essenceItemsBySkill: Record<EssenceSkillName, CatalogItemRecord[]>;
};

const EMPTY_ESSENCE_SKILL_MAP: Record<EssenceSkillName, CatalogItemRecord[]> = {
  Woodcutting: [],
  Mining: [],
  Fishing: [],
  Smelting: [],
  Cooking: [],
};

export const EMPTY_CATALOG_INDEXES: CatalogIndexes = {
  itemsByLowerName: {},
  itemsByType: {},
  recipeByOutputName: {},
  essenceItemsBySkill: EMPTY_ESSENCE_SKILL_MAP,
};

const ESSENCE_SKILL_BY_NORMALIZED = new Map<string, EssenceSkillName>(
  SUPPORTED_ESSENCE_SKILLS.map((skill) => [skill.toLowerCase(), skill]),
);

function createEmptyEssenceBuckets(): Record<EssenceSkillName, CatalogItemRecord[]> {
  return {
    Woodcutting: [],
    Mining: [],
    Fishing: [],
    Smelting: [],
    Cooking: [],
  };
}

/**
 * Builds shared read-only catalog lookup indexes once when `/all-items-db.json` loads
 * so downstream calculators and modals avoid repeated `Object.values(allItemsDb)` scans.
 */
export function buildCatalogIndexes(
  allItemsDb: CatalogItemLookup | null | undefined,
): CatalogIndexes {
  if (!allItemsDb || typeof allItemsDb !== "object") {
    return EMPTY_CATALOG_INDEXES;
  }

  const itemsByLowerName: Record<string, CatalogItemRecord> = {};
  const itemsByType: Record<string, CatalogItemRecord[]> = {};
  const recipeByOutputName: Record<string, CatalogItemRecord> = {};
  const essenceItemsBySkill = createEmptyEssenceBuckets();
  const seenEssenceNames = new Set<string>();

  for (const item of Object.values(allItemsDb)) {
    if (!item || typeof item !== "object") continue;

    const name = typeof item.name === "string" ? item.name : "";
    if (name) {
      const lower = name.toLowerCase();
      if (!itemsByLowerName[lower]) {
        itemsByLowerName[lower] = item;
      }
    }

    const type = typeof item.type === "string" ? item.type : "";
    if (name && type) {
      if (!itemsByType[type]) itemsByType[type] = [];
      itemsByType[type].push(item);
    }

    if (type === "RECIPE" && typeof item.recipe?.result?.item_name === "string") {
      const outputName = item.recipe.result.item_name;
      if (outputName && !recipeByOutputName[outputName]) {
        recipeByOutputName[outputName] = item;
      }
    }

    if (
      type === "ESSENCE_CRYSTAL" &&
      name &&
      item.is_tradeable !== false &&
      !/\(Untradable\)$/i.test(name) &&
      !seenEssenceNames.has(name) &&
      Array.isArray(item.effects)
    ) {
      seenEssenceNames.add(name);
      const matchedSkills = new Set<EssenceSkillName>();
      for (const effect of item.effects) {
        const skillKey = String(effect?.target || "").trim().toLowerCase();
        const skill = ESSENCE_SKILL_BY_NORMALIZED.get(skillKey);
        if (!skill || matchedSkills.has(skill)) continue;
        const val = Number(effect?.value || 0);
        if (Number.isFinite(val) && val > 0) {
          matchedSkills.add(skill);
          essenceItemsBySkill[skill].push(item);
        }
      }
    }
  }

  return {
    itemsByLowerName,
    itemsByType,
    recipeByOutputName,
    essenceItemsBySkill,
  };
}
