'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { GameImage } from '@/components/GameImage';
import { GoldIcon } from '@/components/GoldIcon';
import QualityText from '@/components/QualityText';
import { ItemMarketTab } from '@/components/item-modal/ItemMarketTab';
import { ItemOverviewTab } from '@/components/item-modal/ItemOverviewTab';
import { ItemSourcesTab } from '@/components/item-modal/ItemSourcesTab';
import {
  Badge,
  Button,
  EmptyState,
  Icon,
  ModalSheet,
  Skeleton,
  SkeletonContainer,
  Tab,
  TabList,
  Tabs,
  Tooltip,
  type BadgeVariant,
} from '@/components/ui';
import { useCatalogData } from '@/context/DataContext';
import { useItemModal } from '@/context/ItemModalContext';
import {
  getAllLoreForItem,
  getCachedLoreDataset,
  loadLoreData,
  type LoreDataset,
} from '@/data/lore';
import { formatGold } from '@/lib/format';
import {
  buildAcquisitionSources,
  buildContextualToolLink,
  buildItemDescriptionSubtitle,
  buildItemMarketSnapshot,
  buildItemRecipeEconomics,
  buildRecipeData,
  buildReverseRecipes,
  isEquipmentUpgradeable,
  isItemTradeable,
  loadResolvedItem,
  type CachedItemRecord,
  type UsageMap,
} from '@/lib/item-detail';
import { getResourceLocationsForItem } from '@/lib/locations';
import { usePreferences } from '@/lib/preferences';
import { getProfileBarteringBoost } from '@/lib/profile-calculations';
import { isStarterProfile, useProfiles } from '@/lib/profiles';
import { formatQualityLabel, getQualityPalette } from '@/lib/quality';
import { loadUsageMap } from '@/lib/usage-map';
import styles from './ItemModal.module.css';

interface ItemModalProps {
  id: string;
  onClose: () => void;
}

const STAT_XP_LABELS: Record<string, string> = {
  strength: 'Strength',
  speed: 'Speed',
  defence: 'Defence',
  dexterity: 'Dexterity',
};

function mapQualityToBadge(quality?: string): BadgeVariant {
  const q = (quality || '').toLowerCase();
  if (['standard', 'refined', 'premium', 'epic', 'legendary', 'mythic', 'unique'].includes(q)) {
    return q as BadgeVariant;
  }
  return 'neutral';
}

/**
 * Global inspected item sheet rendering item identity, quick valuation strip,
 * overview/tier simulator, market telemetry, and drop/recipe provenance.
 */
export default function ItemModal({ id, onClose }: ItemModalProps) {
  const router = useRouter();
  const { preferences } = usePreferences();
  const { activeProfile } = useProfiles();
  const { openItemByName, getCachedItem, setCachedItem } = useItemModal();
  const { marketData, allItemsDb } = useCatalogData();

  const [item, setItem] = useState<CachedItemRecord | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [usageMap, setUsageMap] = useState<UsageMap | null>(null);
  const [activeTab, setActiveTab] = useState<'overview' | 'market' | 'sources'>('overview');
  const [selectedTier, setSelectedTier] = useState<number>(0);
  const [loreDataset, setLoreDataset] = useState<LoreDataset | null>(() => getCachedLoreDataset());

  const fallbackSourcesRef = useRef({ allItemsDb, marketData, usageMap });
  fallbackSourcesRef.current = { allItemsDb, marketData, usageMap };

  // Keep modal deep-linked cleanly via ?item= without breaking back-button dismissal.
  useEffect(() => {
    if (typeof window === 'undefined') return;

    const currentUrl = new URL(window.location.href);
    const existingId = currentUrl.searchParams.get('id') || currentUrl.searchParams.get('item');
    if (existingId !== id) {
      currentUrl.searchParams.set('item', id);
      window.history.pushState({ modalItemId: id }, '', currentUrl.toString());
    }

    const handlePopState = () => {
      onClose();
    };

    window.addEventListener('popstate', handlePopState);
    return () => {
      window.removeEventListener('popstate', handlePopState);
      const exitUrl = new URL(window.location.href);
      if (exitUrl.searchParams.get('item') === id) {
        exitUrl.searchParams.delete('item');
        window.history.replaceState({}, '', exitUrl.toString());
      }
    };
  }, [id, onClose]);

  useEffect(() => {
    let active = true;
    const cached = getCachedItem(id);
    if (cached) {
      setItem(cached);
      setLoading(false);
      setError(null);
      setSelectedTier(0);
      return;
    }

    setLoading(true);
    setError(null);
    setSelectedTier(0);

    loadResolvedItem(id, fallbackSourcesRef.current)
      .then((resolved) => {
        if (!active || !resolved) return;
        setItem(resolved);
        setCachedItem(id, resolved);
        setLoading(false);
      })
      .catch((err: unknown) => {
        if (!active) return;
        setError(err instanceof Error ? err.message : 'Failed to load item details');
        setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [id, getCachedItem, setCachedItem]);

  useEffect(() => {
    loadUsageMap<UsageMap>().then((map) => setUsageMap(map));
  }, []);

  useEffect(() => {
    if (loreDataset) return;
    let active = true;
    loadLoreData().then((dataset) => {
      if (active) setLoreDataset(dataset);
    });
    return () => {
      active = false;
    };
  }, [loreDataset]);

  const configuredProfile = activeProfile && !isStarterProfile(activeProfile) ? activeProfile : null;
  const profileBarteringBoost = configuredProfile
    ? getProfileBarteringBoost(configuredProfile)
    : preferences.barteringBoost;

  const itemName = item?.name as string | undefined;
  const tradeable = useMemo(() => isItemTradeable(item), [item]);
  const qualityPalette = getQualityPalette(item?.quality || 'STANDARD');

  const loreLinks = useMemo(() => {
    if (!itemName) return [];
    return getAllLoreForItem(itemName, loreDataset);
  }, [itemName, loreDataset]);

  const marketSnapshot = useMemo(
    () =>
      buildItemMarketSnapshot(item, {
        barteringPercent: Number(profileBarteringBoost || 0),
        membership: preferences.membership,
        isTradeable: tradeable,
      }),
    [item, profileBarteringBoost, preferences.membership, tradeable],
  );

  const recipeData = useMemo(() => buildRecipeData(item), [item]);

  const recipeEconomics = useMemo(
    () =>
      buildItemRecipeEconomics(item, recipeData, {
        allItemsDb,
        marketData,
        safePrice: marketSnapshot?.safePrice || 0,
        membership: preferences.membership,
        barteringPercent: Number(profileBarteringBoost || 0),
      }),
    [item, recipeData, allItemsDb, marketData, marketSnapshot?.safePrice, preferences.membership, profileBarteringBoost],
  );

  const {
    all: acquisitionSources,
    dungeon: dungeonSources,
    boss: bossSources,
    enemy: enemySources,
  } = useMemo(() => buildAcquisitionSources(item), [item]);
  const gatheredLocations = useMemo(
    () => (item?.name ? getResourceLocationsForItem(String(item.name)) : []),
    [item?.name],
  );
  const reverseRecipes = useMemo(
    () => buildReverseRecipes(itemName, usageMap, item),
    [itemName, usageMap, item],
  );

  const isUpgradeableEquipment = useMemo(() => isEquipmentUpgradeable(item), [item]);
  const contextualToolLink = useMemo(() => buildContextualToolLink(item, recipeData), [item, recipeData]);

  const sourcesCount =
    (recipeData?.materials?.length || 0) +
    gatheredLocations.length +
    acquisitionSources.length +
    reverseRecipes.length;

  const descriptionSubtitle = buildItemDescriptionSubtitle(item, recipeEconomics);
  const saleInsight = marketSnapshot?.saleInsight || null;
  const stableVol = marketSnapshot?.velocity.stableVol3 || 0;

  return (
    <ModalSheet
      isOpen={true}
      onClose={onClose}
      title={item ? <QualityText value={item.quality}>{item.name}</QualityText> : 'Item Inspection'}
      description={descriptionSubtitle}
      maxWidth="lg"
    >
      <div className={styles.modalBody}>
        {loading && (
          <SkeletonContainer announcement="Loading item details and market telemetry...">
            <div className={styles.skeletonStack}>
              <div className={styles.skeletonHead}>
                <Skeleton variant="rectangular" width={56} height={56} />
                <div className={styles.skeletonHeadCopy}>
                  <Skeleton variant="text" width="46%" height={18} />
                  <Skeleton variant="text" width="64%" height={14} />
                </div>
              </div>
              <Skeleton variant="rectangular" height={38} />
              <div className={styles.skeletonStrip}>
                <Skeleton variant="rectangular" height={58} />
                <Skeleton variant="rectangular" height={58} />
                <Skeleton variant="rectangular" height={58} />
                <Skeleton variant="rectangular" height={58} />
              </div>
              <Skeleton variant="rectangular" height={110} />
            </div>
          </SkeletonContainer>
        )}

        {error && (
          <EmptyState
            variant="error"
            title="Item unavailable"
            description={error}
            action={{
              label: 'Close Inspector',
              variant: 'secondary',
              onClick: onClose,
            }}
          />
        )}

        {!loading && !error && item && marketSnapshot && (
          <>
            <div className={styles.itemHero}>
              <div
                className={styles.thumbnailWrapper}
                style={{
                  '--quality-border': qualityPalette.color,
                  '--quality-bg': qualityPalette.backgroundGradient || qualityPalette.background,
                } as React.CSSProperties}
              >
                <GameImage
                  src={item.image_url || item.image}
                  alt={item.name}
                  width={48}
                  height={48}
                  sizes="48px"
                  loading="eager"
                  fallbackSrc="/favicon.ico"
                />
              </div>

              <div className={styles.itemHeroDetails}>
                <div className={styles.badgesRow}>
                  <Badge variant={mapQualityToBadge(item.quality)} size="sm">
                    {formatQualityLabel(item.quality || 'STANDARD')}
                  </Badge>
                  <Badge variant={tradeable ? 'success' : 'neutral'} size="sm">
                    {tradeable ? 'Tradeable' : 'Untradable'}
                  </Badge>
                  {recipeEconomics && (
                    <Badge variant="neutral" size="sm">
                      {recipeEconomics.uses === Infinity
                        ? 'Unlimited uses'
                        : `${recipeEconomics.uses} use${recipeEconomics.uses === 1 ? '' : 's'}`}
                    </Badge>
                  )}
                </div>

                {recipeEconomics &&
                  (recipeEconomics.xpInfo.skillExp > 0 ||
                    Object.keys(recipeEconomics.xpInfo.stats).length > 0) && (
                    <div className={styles.recipeXpSummary}>
                      {recipeEconomics.xpInfo.skillExp > 0 && (
                        <span>
                          +{recipeEconomics.xpInfo.skillExp.toLocaleString()} {recipeEconomics.skillLabel} XP
                        </span>
                      )}
                      {Object.entries(recipeEconomics.xpInfo.stats).map(([statKey, statXp]) =>
                        Number(statXp) > 0 ? (
                          <span key={statKey}>
                            +{Number(statXp).toLocaleString()} {STAT_XP_LABELS[statKey] || statKey} XP
                          </span>
                        ) : null,
                      )}
                    </div>
                  )}
              </div>

              <div className={styles.headerActions}>
                {(item.hashed_id || id) && (
                  <a
                    href={`https://web.idle-mmo.com/item/inspect/${encodeURIComponent(String(item.hashed_id || id))}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className={styles.externalGameLink}
                  >
                    <Icon name="externalLink" size="xs" aria-hidden="true" />
                    <span>{tradeable ? 'Buy on Market' : 'Inspect in Game'}</span>
                  </a>
                )}
                {contextualToolLink && (
                  <Button
                    variant="secondary"
                    size="sm"
                    onClick={() => {
                      onClose();
                      router.push(contextualToolLink.href);
                    }}
                    icon={<Icon name="externalLink" size="xs" aria-hidden="true" />}
                  >
                    {contextualToolLink.label}
                  </Button>
                )}
              </div>
            </div>

            <div className={styles.statStrip} aria-label="Quick valuation summary">
              <div className={styles.statCell}>
                <span className={styles.statLabel}>Vendor</span>
                <strong className={`${styles.statValue} ${styles.statValueGold}`}>
                  {(saleInsight?.vendorPrice || 0) > 0 && <GoldIcon size={12} />}
                  <span>{saleInsight ? `${formatGold(saleInsight.vendorPrice)}g` : '—'}</span>
                </strong>
                <span className={styles.statSubtext}>
                  {Number(profileBarteringBoost) > 0
                    ? `Bartering +${Number(profileBarteringBoost).toFixed(1)}%`
                    : 'Base NPC value'}
                </span>
              </div>

              <div className={styles.statCell}>
                <span className={styles.statLabel}>Market Net</span>
                <strong className={`${styles.statValue} ${saleInsight?.recommendMarket ? styles.statValueAccent : ''}`}>
                  {tradeable && (saleInsight?.netMarket || 0) > 0 && <GoldIcon size={12} />}
                  <span>
                    {!tradeable
                      ? 'Untradable'
                      : (saleInsight?.netMarket || 0) > 0
                        ? `${formatGold(saleInsight!.netMarket)}g`
                        : 'No data'}
                  </span>
                </strong>
                <span className={styles.statSubtext}>
                  {!tradeable ? (
                    'Account bound'
                  ) : marketSnapshot.adjusted ? (
                    <Tooltip content="3-day average ignored due to extreme spike; anchored to median listing history.">
                      <span className={styles.inlineTooltipHint}>Spike-protected</span>
                    </Tooltip>
                  ) : (
                    `After ${Math.round((saleInsight?.marketTaxRate || 0.15) * 100)}% tax`
                  )}
                </span>
              </div>

              <div className={styles.statCell}>
                <span className={styles.statLabel}>
                  {recipeEconomics ? 'Craft Margin' : 'Best Sell'}
                </span>
                {recipeEconomics ? (
                  <>
                    <strong
                      className={`${styles.statValue} ${
                        recipeEconomics.isProfitable ? styles.statValueGood : styles.statValueBad
                      }`}
                    >
                      {Math.abs(recipeEconomics.profit) > 0 && <GoldIcon size={12} />}
                      <span>
                        {recipeEconomics.profit > 0 ? '+' : ''}
                        {formatGold(recipeEconomics.profit)}g
                      </span>
                    </strong>
                    <span className={styles.statSubtext}>
                      Input {formatGold(recipeEconomics.investment)}g
                    </span>
                  </>
                ) : (
                  <>
                    <strong className={styles.statValue}>
                      {saleInsight?.recommendMarket ? 'Market' : 'Vendor'}
                    </strong>
                    <span className={styles.statSubtext}>
                      {saleInsight && saleInsight.safeMarket > 0
                        ? `+${formatGold(Math.abs(saleInsight.diff))}g edge`
                        : 'Direct NPC sell'}
                    </span>
                  </>
                )}
              </div>

              <div className={styles.statCell}>
                <span className={styles.statLabel}>{tradeable ? '3d Volume' : 'Connections'}</span>
                <strong className={styles.statValue}>
                  {tradeable ? (stableVol > 0 ? stableVol.toLocaleString() : '—') : `${sourcesCount}`}
                </strong>
                <span className={styles.statSubtext}>
                  {tradeable ? marketSnapshot.liquidity.label : 'Recipes & drops'}
                </span>
              </div>
            </div>

            <Tabs
              value={activeTab}
              onValueChange={(val) => setActiveTab(val as 'overview' | 'market' | 'sources')}
              variant="pill"
            >
              <TabList aria-label="Item details sections" className={styles.tabListBar}>
                <Tab value="overview">Overview</Tab>
                <Tab value="market">Market</Tab>
                <Tab value="sources" badge={sourcesCount > 0 ? sourcesCount : undefined}>
                  Sources &amp; Uses
                </Tab>
              </TabList>

              <ItemOverviewTab
                item={item}
                allItemsDb={allItemsDb}
                isUpgradeableEquipment={isUpgradeableEquipment}
                selectedTier={selectedTier}
                onSelectTier={setSelectedTier}
                loreLinks={loreLinks}
                loreDataset={loreDataset}
                onOpenItemByName={openItemByName}
                onNavigateLore={(entryId) => router.push(`/lore?entry=${entryId}`)}
              />

              <ItemMarketTab
                item={item}
                allItemsDb={allItemsDb}
                market={marketSnapshot}
                recipeEconomics={recipeEconomics}
                membership={preferences.membership}
                onOpenItemByName={openItemByName}
              />

              <ItemSourcesTab
                recipeData={recipeData}
                allItemsDb={allItemsDb}
                marketData={marketData}
                gatheredLocations={gatheredLocations}
                dungeonSources={dungeonSources}
                bossSources={bossSources}
                enemySources={enemySources}
                reverseRecipes={reverseRecipes}
                hasAcquisitionSources={acquisitionSources.length > 0}
                onOpenItemByName={openItemByName}
                onNavigate={(href) => router.push(href)}
              />
            </Tabs>
          </>
        )}
      </div>
    </ModalSheet>
  );
}
