'use client';

import { GameImage } from '@/components/GameImage';
import QualityText from '@/components/QualityText';
import { Badge, Icon, Slider, TabPanel } from '@/components/ui';
import { getLoreEntry, type LoreDataset } from '@/data/lore';
import {
  formatEffectTitle,
  formatLoreTitle,
  resolveItemEntry,
  type CachedItemRecord,
} from '@/lib/item-detail';
import styles from '../ItemModal.module.css';

interface ItemOverviewTabProps {
  item: CachedItemRecord;
  allItemsDb: Record<string, CachedItemRecord> | null | undefined;
  isUpgradeableEquipment: boolean;
  selectedTier: number;
  onSelectTier: (tier: number) => void;
  loreLinks: unknown[];
  loreDataset: LoreDataset | null;
  onOpenItemByName: (name: string) => void;
  onNavigateLore: (entryId: string) => void;
}

/**
 * Renders the Overview tab for an inspected item: description, equipment tier
 * simulator, combat stats, consumable/equipment effects, chest drops, yields, and lore links.
 */
export function ItemOverviewTab({
  item,
  allItemsDb,
  isUpgradeableEquipment,
  selectedTier,
  onSelectTier,
  loreLinks,
  loreDataset,
  onOpenItemByName,
  onNavigateLore,
}: ItemOverviewTabProps) {
  return (
    <TabPanel value="overview" className={styles.tabContent}>
      {item.description && <div className={styles.descriptionBox}>{item.description}</div>}

      {item.stats && Object.keys(item.stats).length > 0 && (
        <section className={`${styles.sectionBlock} ${!item.description ? styles.sectionBlockFirst : ''}`}>
          {isUpgradeableEquipment ? (
            <div className={styles.tierPanel}>
              <div className={styles.tierHeader}>
                <h3 className={styles.sectionTitle}>
                  <Icon name="combat" size="sm" className={styles.sectionIcon} aria-hidden="true" />
                  <span>Stats &amp; Tier Scaling</span>
                </h3>
                <Badge variant={selectedTier > 0 ? 'refined' : 'neutral'} size="sm">
                  Tier +{selectedTier} of {item.max_tier}
                </Badge>
              </div>

              <Slider
                value={selectedTier}
                onChange={(val) => onSelectTier(Number(val))}
                min={0}
                max={Number(item.max_tier)}
                step={1}
                valueFormat={(v) => `+${v}`}
                aria-label="Tier upgrade level slider"
              />

              <div className={styles.attributesGrid}>
                {Object.entries(item.stats).map(([stat, val]) => {
                  const base = Number(val) || 0;
                  const modifier = Number(item.tier_modifiers?.[stat] || 0);
                  const upgraded = base + selectedTier * modifier;
                  const diff = upgraded - base;

                  return (
                    <div key={stat} className={styles.attributeTile}>
                      <span className={styles.statLabel}>{stat.replace(/_/g, ' ')}</span>
                      {modifier === 0 || selectedTier === 0 ? (
                        <div className={styles.tierStatNumbers}>
                          <span className={styles.tierUpgradedVal}>{base > 0 ? `+${base}` : base}</span>
                        </div>
                      ) : (
                        <div className={styles.tierStatNumbers}>
                          <span className={styles.tierBaseVal}>{base}</span>
                          <Icon name="arrowRight" size="xs" className={styles.sectionIcon} aria-hidden="true" />
                          <span className={styles.tierUpgradedVal}>{upgraded}</span>
                          {diff > 0 && <span className={styles.tierDiff}>+{diff}</span>}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>

              {Array.isArray(item.upgrade_requirements) && item.upgrade_requirements.length > 0 && (
                <div className={styles.tierMatsRequired}>
                  <strong>Upgrade Cost:</strong>
                  {selectedTier === 0 ? (
                    <span>Base tier (no stones required).</span>
                  ) : (
                    item.upgrade_requirements.map((req: CachedItemRecord, idx: number) => (
                      <Badge key={idx} variant="neutral" size="sm">
                        {req.quantity * selectedTier}x {req.item_name}
                      </Badge>
                    ))
                  )}
                </div>
              )}
            </div>
          ) : (
            <>
              <h3 className={styles.sectionTitle}>
                <Icon name="combat" size="sm" className={styles.sectionIcon} aria-hidden="true" />
                <span>Combat Attributes</span>
              </h3>
              <div className={styles.attributesGrid}>
                {Object.entries(item.stats).map(([stat, val]) => (
                  <div key={stat} className={styles.attributeTile}>
                    <span className={styles.statLabel}>{stat.replace(/_/g, ' ')}</span>
                    <span className={styles.statValue}>{Number(val) > 0 ? `+${val}` : String(val)}</span>
                  </div>
                ))}
              </div>
            </>
          )}
        </section>
      )}

      {(Number(item.health_restore) > 0 ||
        Number(item.hunger_restore) > 0 ||
        (Array.isArray(item.effects) && item.effects.length > 0)) && (
        <section className={styles.sectionBlock}>
          <h3 className={styles.sectionTitle}>
            <Icon name="food" size="sm" className={styles.sectionIcon} aria-hidden="true" />
            <span>Item Effects</span>
          </h3>
          <div className={styles.effectsGrid}>
            {Number(item.health_restore) > 0 && (
              <div className={styles.effectTile}>
                <span className={`${styles.effectTitle} ${styles.effectTitleHealth}`}>
                  <Icon name="health" size="sm" aria-hidden="true" />
                  <span>+{item.health_restore} Health</span>
                </span>
                <span className={styles.effectMeta}>Instant health recovery</span>
              </div>
            )}

            {Number(item.hunger_restore) > 0 && (
              <div className={styles.effectTile}>
                <span className={`${styles.effectTitle} ${styles.effectTitleHunger}`}>
                  <Icon name="food" size="sm" aria-hidden="true" />
                  <span>+{item.hunger_restore} Hunger</span>
                </span>
                <span className={styles.effectMeta}>Restores hunger</span>
              </div>
            )}

            {Array.isArray(item.effects) &&
              item.effects.map((eff: CachedItemRecord, idx: number) => {
                const durationMin = eff.length ? Math.round(eff.length / 60000) : null;
                return (
                  <div key={idx} className={styles.effectTile}>
                    <span className={styles.effectTitle}>{formatEffectTitle(eff)}</span>
                    <span className={styles.effectMeta}>
                      {durationMin ? `${durationMin} min duration` : 'Permanent passive effect'}
                    </span>
                  </div>
                );
              })}
          </div>
        </section>
      )}

      {Array.isArray(item.chest_drops) && item.chest_drops.length > 0 && (
        <section className={styles.sectionBlock}>
          <div className={styles.sectionHeaderRow}>
            <h3 className={styles.sectionTitle}>
              <Icon name="items" size="sm" className={styles.sectionIcon} aria-hidden="true" />
              <span>Container Drops</span>
            </h3>
            <span className={styles.countMeta}>{item.chest_drops.length}</span>
          </div>
          <div className={styles.actionList}>
            {item.chest_drops.map((drop: CachedItemRecord, idx: number) => {
              const dropEntry = resolveItemEntry(drop.item_name, allItemsDb);
              return (
                <button
                  key={idx}
                  type="button"
                  className={styles.actionRowBtn}
                  onClick={() => drop.item_name && onOpenItemByName(drop.item_name)}
                >
                  <span className={styles.rowLeading}>
                    <span className={styles.rowThumb}>
                      <GameImage
                        src={dropEntry?.image_url || dropEntry?.image}
                        alt={drop.item_name || 'Drop'}
                        width={26}
                        height={26}
                        fallback={<Icon name="items" size="sm" aria-hidden="true" />}
                      />
                    </span>
                    <span className={styles.rowCopy}>
                      <span className={styles.rowName}>
                        <QualityText value={dropEntry?.quality || 'STANDARD'}>
                          {drop.item_name}
                        </QualityText>
                      </span>
                      {drop.quantity > 1 && <span className={styles.rowMeta}>Quantity x{drop.quantity}</span>}
                    </span>
                  </span>
                  <span className={`${styles.rowTrailingTag} ${styles.rowTrailingGood}`}>
                    {drop.chance !== undefined ? `${drop.chance}%` : 'Unknown'}
                  </span>
                </button>
              );
            })}
          </div>
        </section>
      )}

      {item.type === 'RECIPE' && item.recipe_yield && (
        <section className={styles.sectionBlock}>
          <h3 className={styles.sectionTitle}>
            <Icon name="produced" size="sm" className={styles.sectionIcon} aria-hidden="true" />
            <span>Produces</span>
          </h3>
          {(() => {
            const yieldEntry = resolveItemEntry(item.recipe_yield.item_name, allItemsDb);
            return (
              <button
                type="button"
                className={styles.actionRowBtn}
                onClick={() => onOpenItemByName(item.recipe_yield.item_name)}
              >
                <span className={styles.rowLeading}>
                  <span className={styles.rowThumb}>
                    <GameImage
                      src={yieldEntry?.image_url || yieldEntry?.image}
                      alt={item.recipe_yield.item_name}
                      width={26}
                      height={26}
                      fallback={<Icon name="items" size="sm" aria-hidden="true" />}
                    />
                  </span>
                  <span className={styles.rowName}>
                    <QualityText value={yieldEntry?.quality || item.quality}>
                      {item.recipe_yield.item_name}
                    </QualityText>
                  </span>
                </span>
                <span className={styles.rowTrailingTag}>
                  <span>Inspect Product</span>
                  <Icon name="arrowRight" size="xs" aria-hidden="true" />
                </span>
              </button>
            );
          })()}
        </section>
      )}

      {loreLinks.length > 0 && (
        <section className={styles.sectionBlock}>
          <h3 className={styles.sectionTitle}>
            <Icon name="lore" size="sm" className={styles.sectionIcon} aria-hidden="true" />
            <span>Lore Wiki</span>
          </h3>
          <div className={styles.loreGrid}>
            {loreLinks.map((link, idx) => {
              const rawLink = link as CachedItemRecord;
              const entryId = rawLink.entryIds?.[0] || rawLink.entryId || rawLink.id;
              const primaryEntry = entryId ? getLoreEntry(entryId, loreDataset) : null;
              const rawTitle = primaryEntry?.title || rawLink.entryTitle || rawLink.title || '';
              const formattedTitle = formatLoreTitle(rawTitle, entryId);
              const summary =
                primaryEntry?.summary || rawLink.summary || rawLink.reason || 'Connected lore record.';
              return (
                <button
                  key={idx}
                  type="button"
                  className={styles.loreCardBtn}
                  onClick={() => entryId && onNavigateLore(entryId)}
                >
                  <div className={styles.loreCardHead}>
                    <span className={styles.loreHeader}>{formattedTitle}</span>
                    <span className={styles.loreActionHint}>
                      <span>Read Wiki</span>
                      <Icon name="arrowRight" size="xs" aria-hidden="true" />
                    </span>
                  </div>
                  <span className={styles.loreSnippet}>{String(summary)}</span>
                </button>
              );
            })}
          </div>
        </section>
      )}
    </TabPanel>
  );
}
