'use client';

import { GameImage } from '@/components/GameImage';
import QualityText from '@/components/QualityText';
import { EmptyState, Icon, TabPanel } from '@/components/ui';
import { getMerchantBuyPrice } from '@/constants';
import { formatGold } from '@/lib/format';
import {
  formatRecipeSkillLabel,
  formatSourceTypeLabel,
  resolveItemEntry,
  type CachedItemRecord,
  type ItemAcquisitionSource,
} from '@/lib/item-detail';
import { normalizeLocationKey } from '@/lib/locations';
import { getSafeMarketValue, type MarketPriceDatum } from '@/lib/market-pricing';
import styles from '../ItemModal.module.css';

interface GatheredLocationItem {
  key?: string;
  name: string;
  level: number;
}

interface ReverseRecipeItem {
  name: string;
  type: string;
  amount: number;
}

interface ItemSourcesTabProps {
  recipeData: CachedItemRecord | null;
  allItemsDb: Record<string, CachedItemRecord> | null | undefined;
  marketData: Record<string, MarketPriceDatum> | null | undefined;
  gatheredLocations: GatheredLocationItem[];
  dungeonSources: ItemAcquisitionSource[];
  bossSources: ItemAcquisitionSource[];
  enemySources: ItemAcquisitionSource[];
  reverseRecipes: ReverseRecipeItem[];
  hasAcquisitionSources: boolean;
  onOpenItemByName: (name: string) => void;
  onNavigate: (href: string) => void;
}

/**
 * Renders the Sources & Uses tab showing crafting materials, gathering zones,
 * dungeon/boss/enemy drop tables, and reverse recipe dependencies.
 */
export function ItemSourcesTab({
  recipeData,
  allItemsDb,
  marketData,
  gatheredLocations,
  dungeonSources,
  bossSources,
  enemySources,
  reverseRecipes,
  hasAcquisitionSources,
  onOpenItemByName,
  onNavigate,
}: ItemSourcesTabProps) {
  return (
    <TabPanel value="sources" className={styles.tabContent}>
      {recipeData && recipeData.materials && (
        <section className={`${styles.sectionBlock} ${styles.sectionBlockFirst}`}>
          <div className={styles.sectionHeaderRow}>
            <h3 className={styles.sectionTitle}>
              <Icon name="craftTool" size="sm" className={styles.sectionIcon} aria-hidden="true" />
              <span>Crafting Recipe</span>
            </h3>
            <span className={styles.countMeta}>
              {formatRecipeSkillLabel(recipeData.skill)} Lv. {recipeData.level_required || recipeData.level || 1}
            </span>
          </div>
          <div className={styles.actionList}>
            {recipeData.materials.map((mat: CachedItemRecord, idx: number) => {
              const mName = mat.name || mat.item_name;
              const qty = mat.amount || mat.quantity || 1;
              const matEntry = resolveItemEntry(mName, allItemsDb);
              const matMarket = mName ? marketData?.[mName] : undefined;
              const unitCost =
                getMerchantBuyPrice(mName) ||
                Number(mat.price || 0) ||
                (matMarket ? getSafeMarketValue(matMarket) || Number(matMarket.price || 0) : 0);
              return (
                <button
                  key={idx}
                  type="button"
                  className={styles.actionRowBtn}
                  onClick={() => onOpenItemByName(mName)}
                >
                  <span className={styles.rowLeading}>
                    <span className={styles.rowThumb}>
                      <GameImage
                        src={matEntry?.image_url || matEntry?.image}
                        alt={mName}
                        width={26}
                        height={26}
                        fallback={<Icon name="items" size="sm" aria-hidden="true" />}
                      />
                    </span>
                    <span className={styles.rowCopy}>
                      <span className={styles.rowName}>
                        <QualityText value={matEntry?.quality || 'STANDARD'}>{mName}</QualityText>
                      </span>
                      <span className={styles.rowMeta}>
                        {unitCost > 0 ? `${formatGold(unitCost)}g ea` : 'Required Material'}
                      </span>
                    </span>
                  </span>
                  <span className={styles.rowTrailingTag}>{qty}x Required</span>
                </button>
              );
            })}
          </div>
        </section>
      )}

      {gatheredLocations.length > 0 && (
        <section className={`${styles.sectionBlock} ${!recipeData ? styles.sectionBlockFirst : ''}`}>
          <h3 className={styles.sectionTitle}>
            <Icon name="mapPin" size="sm" className={styles.sectionIcon} aria-hidden="true" />
            <span>Gathering Locations</span>
          </h3>
          <div className={styles.actionList}>
            {gatheredLocations.map((loc, idx) => {
              const targetKey = loc.key || normalizeLocationKey(loc.name);
              return (
                <button
                  key={idx}
                  type="button"
                  className={styles.actionRowBtn}
                  onClick={() => onNavigate(`/map?location=${encodeURIComponent(targetKey)}`)}
                >
                  <span className={styles.rowCopy}>
                    <span className={styles.rowName}>{loc.name}</span>
                    <span className={styles.rowMeta}>
                      <Icon name="mapPin" size="xs" aria-hidden="true" />
                      <span>View on World Map</span>
                    </span>
                  </span>
                  <span className={styles.rowTrailingTag}>Lv. {loc.level}</span>
                </button>
              );
            })}
          </div>
        </section>
      )}

      {[
        {
          key: 'dungeons',
          title: 'Dungeon Drops',
          icon: 'dungeon' as const,
          rows: dungeonSources,
          route: '/dungeons',
          getSubtitle: (src: ItemAcquisitionSource) =>
            src.type === 'DUNGEON_CHEST' || src.type === 'CHEST'
              ? 'Dungeon Chest Drop'
              : 'Dungeon Encounter Drop',
          chanceSuffix: 'drop',
          fallbackTag: 'Drop table',
          isFirstFallback: !recipeData && gatheredLocations.length === 0,
        },
        {
          key: 'bosses',
          title: 'World Boss Drops',
          icon: 'crown' as const,
          rows: bossSources,
          route: '/bosses',
          getSubtitle: () => 'World Boss',
          chanceSuffix: 'drop',
          fallbackTag: 'Drop table',
          isFirstFallback: false,
        },
        {
          key: 'enemies',
          title: 'Monster Drops',
          icon: 'combat' as const,
          rows: enemySources,
          route: '/enemies',
          getSubtitle: (src: ItemAcquisitionSource) => formatSourceTypeLabel(src.type),
          chanceSuffix: 'drop',
          fallbackTag: 'Drop pool',
          isFirstFallback: false,
        },
      ]
        .filter((group) => group.rows.length > 0)
        .map((group) => (
          <section
            key={group.key}
            className={`${styles.sectionBlock} ${group.isFirstFallback ? styles.sectionBlockFirst : ''}`}
          >
            <h3 className={styles.sectionTitle}>
              <Icon name={group.icon} size="sm" className={styles.sectionIcon} aria-hidden="true" />
              <span>{group.title}</span>
            </h3>
            <div className={styles.actionList}>
              {group.rows.map((src, idx) => (
                <button
                  key={idx}
                  type="button"
                  className={styles.actionRowBtn}
                  onClick={() => onNavigate(`${group.route}?search=${encodeURIComponent(src.name || '')}`)}
                >
                  <span className={styles.rowCopy}>
                    <span className={styles.rowName}>{src.name}</span>
                    <span className={styles.rowMeta}>
                      <span>{group.getSubtitle(src)}</span>
                      {Boolean(src.location) && (
                        <>
                          <span>|</span>
                          <Icon name="mapPin" size="xs" aria-hidden="true" />
                          <span>{String(src.location)}</span>
                        </>
                      )}
                    </span>
                  </span>
                  <span className={styles.rowTrailingTag}>
                    {src.chance !== undefined ? `${src.chance}% ${group.chanceSuffix}` : group.fallbackTag}
                  </span>
                </button>
              ))}
            </div>
          </section>
        ))}

      {reverseRecipes.length > 0 && (
        <section
          className={`${styles.sectionBlock} ${
            !recipeData && gatheredLocations.length === 0 && !hasAcquisitionSources
              ? styles.sectionBlockFirst
              : ''
          }`}
        >
          <div className={styles.sectionHeaderRow}>
            <h3 className={styles.sectionTitle}>
              <Icon name="craftTool" size="sm" className={styles.sectionIcon} aria-hidden="true" />
              <span>Used in Recipes</span>
            </h3>
            <span className={styles.countMeta}>{reverseRecipes.length}</span>
          </div>
          <div className={styles.actionGrid}>
            {reverseRecipes.map((rec, idx) => {
              const recEntry = resolveItemEntry(rec.name, allItemsDb);
              return (
                <button
                  key={idx}
                  type="button"
                  className={styles.actionRowBtn}
                  onClick={() => onOpenItemByName(rec.name)}
                >
                  <span className={styles.rowLeading}>
                    <span className={styles.rowThumb}>
                      <GameImage
                        src={recEntry?.image_url || recEntry?.image}
                        alt={rec.name}
                        width={26}
                        height={26}
                        fallback={<Icon name="items" size="sm" aria-hidden="true" />}
                      />
                    </span>
                    <span className={styles.rowCopy}>
                      <span className={styles.rowName}>
                        <QualityText value={recEntry?.quality || 'STANDARD'}>{rec.name}</QualityText>
                      </span>
                      <span className={styles.rowMeta}>{formatRecipeSkillLabel(rec.type)}</span>
                    </span>
                  </span>
                  <span className={styles.rowTrailingTag}>{rec.amount}x</span>
                </button>
              );
            })}
          </div>
        </section>
      )}

      {gatheredLocations.length === 0 &&
        !hasAcquisitionSources &&
        !recipeData &&
        reverseRecipes.length === 0 && (
          <EmptyState
            variant="no-data"
            title="No recorded sources"
            description="No drop tables, gathering locations, or recipes are listed for this item."
          />
        )}
    </TabPanel>
  );
}
