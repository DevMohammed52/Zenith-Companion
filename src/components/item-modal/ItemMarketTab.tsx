'use client';

import { useState } from 'react';
import { GameImage } from '@/components/GameImage';
import { GoldIcon } from '@/components/GoldIcon';
import QualityText from '@/components/QualityText';
import { Badge, Banner, Icon, TabPanel, type BadgeVariant } from '@/components/ui';
import { formatGold } from '@/lib/format';
import {
  resolveItemEntry,
  type CachedItemRecord,
  type ItemMarketSnapshot,
  type ItemPricePoint,
  type ItemRecipeEconomics,
} from '@/lib/item-detail';
import type { MarketLiquidityTone } from '@/lib/market-pricing';
import styles from '../ItemModal.module.css';

interface ItemMarketTabProps {
  item: CachedItemRecord;
  allItemsDb: Record<string, CachedItemRecord> | null | undefined;
  market: ItemMarketSnapshot;
  recipeEconomics: ItemRecipeEconomics | null;
  membership: boolean;
  onOpenItemByName: (name: string) => void;
}

const LIQUIDITY_BADGE_MAP: Record<MarketLiquidityTone, BadgeVariant> = {
  active: 'success',
  steady: 'refined',
  thin: 'warning',
  risk: 'danger',
  none: 'neutral',
};

/**
 * Renders the Market tab with live liquidity health, 12% vs 15% tax comparison,
 * interactive 30d-3d price points, recent trade spread, velocity/spike breakdown,
 * and multi-use recipe economics.
 */
export function ItemMarketTab({
  item,
  allItemsDb,
  market,
  recipeEconomics,
  membership,
  onOpenItemByName,
}: ItemMarketTabProps) {
  const { liquidity, saleInsight, priceTrend, tradeRange, velocity, lastUpdatedLabel } = market;
  const [selectedPointKey, setSelectedPointKey] = useState<ItemPricePoint['key']>('safe');

  const activePoint =
    priceTrend?.points.find((pt) => pt.key === selectedPointKey) ||
    priceTrend?.points[priceTrend.points.length - 1] ||
    null;

  const hasVelocityData =
    saleInsight.safeMarket > 0 ||
    velocity.vol30 > 0 ||
    velocity.vol7 > 0 ||
    velocity.vol3 > 0 ||
    velocity.stableVol3 > 0 ||
    velocity.dailyMedian30 > 0 ||
    velocity.dailyMax30 > 0;

  return (
    <TabPanel value="market" className={styles.tabContent}>
      <section className={`${styles.sectionBlock} ${styles.sectionBlockFirst}`} aria-label="Sell Advice & Liquidity">
        <div className={styles.sectionHeaderRow}>
          <div className={styles.headerMetaGroup}>
            <h3 className={styles.sectionTitle}>
              <Icon name="gold" size="sm" className={styles.sectionIcon} aria-hidden="true" />
              <span>{saleInsight.isTradeable ? 'Sell Verdict & Liquidity' : 'NPC Vendor Valuation'}</span>
            </h3>
            {lastUpdatedLabel && <span className={styles.countMeta}>Updated {lastUpdatedLabel}</span>}
          </div>

          <div className={styles.marketBadgeGroup}>
            <Badge variant={LIQUIDITY_BADGE_MAP[liquidity.tone]} size="sm">
              {liquidity.label}
            </Badge>
            <Badge
              variant={
                !saleInsight.isTradeable
                  ? 'neutral'
                  : saleInsight.recommendMarket
                    ? 'refined'
                    : 'warning'
              }
              size="sm"
            >
              {!saleInsight.isTradeable
                ? 'Account Bound'
                : saleInsight.recommendMarket
                  ? 'Sell on Market'
                  : 'Sell to Vendor'}
            </Badge>
          </div>
        </div>

        <p className={styles.advisorSummary}>
          {!saleInsight.isTradeable
            ? `Cannot be listed on the Player Market. Selling to an NPC vendor grants ${formatGold(saleInsight.vendorPrice)}g instantly.`
            : liquidity.note}
        </p>

        {saleInsight.isTradeable ? (
          <div className={`${styles.statStrip} ${styles.statStripThree}`}>
            <div className={styles.statCell}>
              <span className={styles.statLabel}>Your Net Sell</span>
              <strong className={`${styles.statValue} ${saleInsight.recommendMarket ? styles.statValueAccent : ''}`}>
                {saleInsight.netMarket > 0 && <GoldIcon size={12} />}
                <span>{saleInsight.netMarket > 0 ? `${formatGold(saleInsight.netMarket)}g` : '—'}</span>
              </strong>
              <span className={styles.statSubtext}>
                After {Math.round(saleInsight.marketTaxRate * 100)}% tax (-{formatGold(saleInsight.taxPaid)}g)
              </span>
            </div>

            <div className={styles.statCell}>
              <span className={styles.statLabel}>
                {membership ? 'Standard (15%) Net' : 'Member (12%) Net'}
              </span>
              <strong className={styles.statValue}>
                {(membership ? saleInsight.standardNet : saleInsight.memberNet) > 0 && <GoldIcon size={12} />}
                <span>
                  {(membership ? saleInsight.standardNet : saleInsight.memberNet) > 0
                    ? `${formatGold(membership ? saleInsight.standardNet : saleInsight.memberNet)}g`
                    : '—'}
                </span>
              </strong>
              <span className={styles.statSubtext}>
                {saleInsight.memberSavings > 0
                  ? membership
                    ? `Membership saves +${formatGold(saleInsight.memberSavings)}g`
                    : `+${formatGold(saleInsight.memberSavings)}g with Membership`
                  : 'Tax comparison'}
              </span>
            </div>

            <div className={styles.statCell}>
              <span className={styles.statLabel}>NPC Vendor</span>
              <strong className={`${styles.statValue} ${styles.statValueGold}`}>
                {saleInsight.vendorPrice > 0 && <GoldIcon size={12} />}
                <span>{formatGold(saleInsight.vendorPrice)}g</span>
              </strong>
              <span className={styles.statSubtext}>
                {saleInsight.safeMarket > 0
                  ? `${saleInsight.diff >= 0 ? 'Market' : 'Vendor'} +${formatGold(Math.abs(saleInsight.diff))}g edge`
                  : `Base ${formatGold(saleInsight.vendorBase)}g`}
              </span>
            </div>
          </div>
        ) : (
          <div className={`${styles.statStrip} ${styles.statStripThree}`}>
            <div className={styles.statCell}>
              <span className={styles.statLabel}>Vendor Payout</span>
              <strong className={`${styles.statValue} ${styles.statValueGold}`}>
                {saleInsight.vendorPrice > 0 && <GoldIcon size={12} />}
                <span>{formatGold(saleInsight.vendorPrice)}g</span>
              </strong>
              <span className={styles.statSubtext}>Base {formatGold(saleInsight.vendorBase)}g</span>
            </div>

            <div className={styles.statCell}>
              <span className={styles.statLabel}>Bartering Bonus</span>
              <strong className={styles.statValue}>
                {saleInsight.vendorBonusGold > 0 && <GoldIcon size={12} />}
                <span>
                  {saleInsight.vendorBonusGold > 0 ? `+${formatGold(saleInsight.vendorBonusGold)}g` : 'None'}
                </span>
              </strong>
              <span className={styles.statSubtext}>Profile vendor boost</span>
            </div>

            <div className={styles.statCell}>
              <span className={styles.statLabel}>Market Listings</span>
              <strong className={styles.statValue}>Untradable</strong>
              <span className={styles.statSubtext}>Direct NPC only</span>
            </div>
          </div>
        )}
      </section>

      {priceTrend && (
        <section className={styles.chartPanel} aria-label="30-Day Price Trend">
          <div className={styles.sectionHeaderRow}>
            <h3 className={styles.sectionTitle}>
              <Icon name="skillProfit" size="sm" className={styles.sectionIcon} aria-hidden="true" />
              <span>30-Day Price Trend</span>
            </h3>
            <Badge
              variant={
                priceTrend.trendPct > 0.5
                  ? 'success'
                  : priceTrend.trendPct < -0.5
                    ? 'danger'
                    : 'neutral'
              }
              size="sm"
              icon={
                <Icon
                  name={
                    priceTrend.trendPct > 0.5
                      ? 'skillProfit'
                      : priceTrend.trendPct < -0.5
                        ? 'trendDown'
                        : 'minus'
                  }
                  size="xs"
                />
              }
            >
              {priceTrend.trendPct > 0 ? '+' : ''}
              {priceTrend.trendPct.toFixed(1)}% (30d)
            </Badge>
          </div>

          <div className={styles.chartSvgWrapper}>
            <svg
              viewBox={`0 0 ${priceTrend.svgW} ${priceTrend.svgH}`}
              style={{ width: '100%', height: '100%', overflow: 'visible' }}
              aria-hidden="true"
            >
              <defs>
                <linearGradient id="modalPriceGradient" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="var(--quality-refined-text)" stopOpacity="0.28" />
                  <stop offset="100%" stopColor="var(--quality-refined-text)" stopOpacity="0.0" />
                </linearGradient>
              </defs>
              <path d={priceTrend.areaD} fill="url(#modalPriceGradient)" />
              <path
                d={priceTrend.pathD}
                fill="none"
                stroke="var(--quality-refined-text)"
                strokeWidth="2.2"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
              {priceTrend.rawCoord && (
                <>
                  <line
                    x1={priceTrend.points[2].x}
                    y1={priceTrend.points[2].y}
                    x2={priceTrend.rawCoord.x}
                    y2={priceTrend.rawCoord.y}
                    stroke="var(--text-danger)"
                    strokeWidth="2"
                    strokeDasharray="4 4"
                  />
                  <circle
                    cx={priceTrend.rawCoord.x}
                    cy={priceTrend.rawCoord.y}
                    r="4"
                    fill="var(--text-danger)"
                    stroke="var(--bg-panel)"
                    strokeWidth="2"
                  />
                </>
              )}
              {priceTrend.points.map((pt) => {
                const isSelected = activePoint?.key === pt.key;
                const hasVelocityData =
    saleInsight.safeMarket > 0 ||
    velocity.vol30 > 0 ||
    velocity.vol7 > 0 ||
    velocity.vol3 > 0 ||
    velocity.stableVol3 > 0 ||
    velocity.dailyMedian30 > 0 ||
    velocity.dailyMax30 > 0;

  return (
                  <circle
                    key={pt.key}
                    cx={pt.x}
                    cy={pt.y}
                    r={isSelected ? '5.5' : '4'}
                    fill={pt.isAdjusted ? 'var(--text-success)' : 'var(--quality-refined-text)'}
                    stroke={isSelected ? 'var(--text-main)' : 'var(--bg-panel)'}
                    strokeWidth="2"
                  />
                );
              })}
            </svg>
          </div>

          {activePoint && (
            <div className={styles.chartReadoutRow}>
              <span className={styles.chartReadoutLabel}>
                {activePoint.label}: <strong>{formatGold(activePoint.value)}g</strong>
              </span>
              {priceTrend.adjusted && (
                <span className={styles.chartReadoutSpike}>
                  Raw 3d: {formatGold(priceTrend.rawValue)}g (+{priceTrend.spikeDeltaPct.toFixed(0)}% outlier)
                </span>
              )}
            </div>
          )}

          <div className={styles.chartGridPills} role="group" aria-label="Select price window">
            {priceTrend.points.map((pt) => {
              const isSelected = activePoint?.key === pt.key;
              const hasVelocityData =
    saleInsight.safeMarket > 0 ||
    velocity.vol30 > 0 ||
    velocity.vol7 > 0 ||
    velocity.vol3 > 0 ||
    velocity.stableVol3 > 0 ||
    velocity.dailyMedian30 > 0 ||
    velocity.dailyMax30 > 0;

  return (
                <button
                  key={pt.key}
                  type="button"
                  className={`${styles.chartPillBtn} ${isSelected ? styles.chartPillBtnActive : ''}`}
                  aria-pressed={isSelected}
                  onMouseEnter={() => setSelectedPointKey(pt.key)}
                  onFocus={() => setSelectedPointKey(pt.key)}
                  onClick={() => setSelectedPointKey(pt.key)}
                >
                  <span className={styles.chartPillLabel}>{pt.label}</span>
                  <span className={`${styles.chartPillVal} ${pt.isAdjusted ? styles.statValueGood : ''}`}>
                    {pt.value > 0 && <GoldIcon size={11} />}
                    <span>{formatGold(pt.value)}g</span>
                  </span>
                </button>
              );
            })}
          </div>
        </section>
      )}

      {tradeRange && (
        <section className={styles.spreadPanel} aria-label="Recent Trades Range">
          <div className={styles.sectionHeaderRow}>
            <h3 className={styles.sectionTitle}>Recent Trades Range</h3>
            <div className={styles.marketBadgeGroup}>
              <Badge variant="neutral" size="sm">
                {tradeRange.sampleSize > 0 ? `${tradeRange.sampleSize} recent trades` : 'Recent trades'}
              </Badge>
              {tradeRange.spreadPct !== null && (
                <Badge variant={tradeRange.spreadPct >= 100 ? 'warning' : 'neutral'} size="sm">
                  {tradeRange.spreadPct.toFixed(1)}% spread
                </Badge>
              )}
            </div>
          </div>

          <div className={styles.spreadBarTrack} aria-hidden="true">
            <div className={styles.spreadBarRange} />
            <div className={styles.spreadDiamondWrapper} style={{ left: `${tradeRange.markerPct}%` }}>
              <span className={styles.markerDiamond} />
            </div>
          </div>

          <div className={styles.spreadColumns}>
            <div className={styles.spreadCol}>
              <span className={styles.spreadColLabel}>Low Sale</span>
              <span className={styles.spreadColVal}>
                {tradeRange.min > 0 && <GoldIcon size={11} />}
                <span>{formatGold(tradeRange.min)}</span>
              </span>
            </div>
            <div className={`${styles.spreadCol} ${styles.spreadColCenter}`}>
              <span className={styles.spreadColLabel}>Median (Net {formatGold(tradeRange.medianNet)}g)</span>
              <span className={`${styles.spreadColVal} ${styles.statValueAccent}`}>
                {tradeRange.median > 0 && <GoldIcon size={11} />}
                <span>{formatGold(tradeRange.median)}</span>
              </span>
            </div>
            <div className={`${styles.spreadCol} ${styles.spreadColRight}`}>
              <span className={styles.spreadColLabel}>High Sale</span>
              <span className={styles.spreadColVal}>
                {tradeRange.max > 0 && <GoldIcon size={11} />}
                <span>{formatGold(tradeRange.max)}</span>
              </span>
            </div>
          </div>
        </section>
      )}

      {saleInsight.isTradeable && hasVelocityData && (
        <section className={styles.sectionBlock} aria-label="Trading velocity">
          <div className={styles.sectionHeaderRow}>
            <h3 className={styles.sectionTitle}>Volume &amp; Trade Stability</h3>
            {velocity.salesOutlierDays30 > 0 && (
              <span className={styles.countMeta}>
                {velocity.salesOutlierDays30} spike day{velocity.salesOutlierDays30 === 1 ? '' : 's'} filtered
              </span>
            )}
          </div>
          <div className={styles.statStrip}>
            <div className={styles.statCell}>
              <span className={styles.statLabel}>30d Volume</span>
              <strong className={styles.statValue}>
                {velocity.vol30 > 0 ? velocity.vol30.toLocaleString() : '—'}
              </strong>
              <span className={styles.statSubtext}>
                {velocity.vol7 > 0 ? `7d Vol: ${velocity.vol7.toLocaleString()}` : 'Monthly turnover'}
              </span>
            </div>

            <div className={styles.statCell}>
              <span className={styles.statLabel}>3d Stable Vol</span>
              <strong className={styles.statValue}>
                {velocity.stableVol3 > 0 ? velocity.stableVol3.toLocaleString() : '—'}
              </strong>
              <span className={styles.statSubtext}>
                {velocity.vol3 > 0 ? `Raw 3d: ${velocity.vol3.toLocaleString()}` : 'Outliers filtered'}
              </span>
            </div>

            <div className={styles.statCell}>
              <span className={styles.statLabel}>Trimmed Daily</span>
              <strong className={styles.statValue}>
                {velocity.dailyTrimmedAvg30 > 0
                  ? `${Math.round(velocity.dailyTrimmedAvg30).toLocaleString()}/d`
                  : velocity.dailyMedian30 > 0
                    ? `${Math.round(velocity.dailyMedian30).toLocaleString()}/d`
                    : '—'}
              </strong>
              <span className={styles.statSubtext}>
                {velocity.dailyMedian30 > 0
                  ? `Median: ${Math.round(velocity.dailyMedian30).toLocaleString()}/d`
                  : 'Typical daily pace'}
              </span>
            </div>

            <div className={styles.statCell}>
              <span className={styles.statLabel}>Peak Daily</span>
              <strong className={styles.statValue}>
                {velocity.dailyMax30 > 0 ? `${velocity.dailyMax30.toLocaleString()}/d` : '—'}
              </strong>
              <span className={styles.statSubtext}>
                {velocity.salesSpikeRatio > 0
                  ? `${velocity.salesSpikeRatio.toFixed(1)}x daily avg`
                  : 'Highest 1-day vol'}
              </span>
            </div>
          </div>
        </section>
      )}

      {market.adjusted && (
        <div className={styles.spikeConfirmedNotice}>
          <Icon name="check" size="sm" aria-hidden="true" />
          <span>
            Spike guard replaced raw 3-day average ({formatGold(item.raw_avg_3 || market.rawPrice)}g) with{' '}
            {formatGold(market.safePrice)}g
            {item.price_outlier_rows ? ` (${item.price_outlier_rows} outlier row(s) excluded)` : ''}.
          </span>
        </div>
      )}

      {liquidity.hasVolumeSwings && !market.adjusted && (
        <Banner variant="warning" icon="warning">
          Bulk-sale volume swings detected ({velocity.salesOutlierDays30} outlier day
          {velocity.salesOutlierDays30 === 1 ? '' : 's'} at {velocity.salesSpikeRatio.toFixed(1)}x pace). Verify live order depth before mass crafting.
        </Banner>
      )}

      {recipeEconomics && (
        <section className={styles.sectionBlock} aria-label="Crafting Profit">
          <div className={styles.sectionHeaderRow}>
            <h3 className={styles.sectionTitle}>Crafting Profit</h3>
            <span className={styles.countMeta}>
              {recipeEconomics.skillLabel} Lv. {recipeEconomics.levelRequired || 1} |{' '}
              {recipeEconomics.bestChannel === 'market' ? 'Market Net' : 'Vendor'} best
            </span>
          </div>

          <div className={styles.statStrip}>
            <div className={styles.statCell}>
              <span className={styles.statLabel}>Material Cost</span>
              <strong className={styles.statValue}>
                {recipeEconomics.totalMatCost > 0 && <GoldIcon size={12} />}
                <span>{formatGold(recipeEconomics.totalMatCost)}g</span>
              </strong>
              <span className={styles.statSubtext}>
                {recipeEconomics.recipeCostPerCraft > 0
                  ? `Recipe/use: ${formatGold(recipeEconomics.recipeCostPerCraft)}g`
                  : `${recipeEconomics.materials.length} input${recipeEconomics.materials.length === 1 ? '' : 's'}`}
              </span>
            </div>

            <div className={styles.statCell}>
              <span className={styles.statLabel}>Total Investment</span>
              <strong className={styles.statValue}>
                {recipeEconomics.investment > 0 && <GoldIcon size={12} />}
                <span>{formatGold(recipeEconomics.investment)}g</span>
              </strong>
              <span className={styles.statSubtext}>Return: {formatGold(recipeEconomics.bestRevenue)}g</span>
            </div>

            <div className={styles.statCell}>
              <span className={styles.statLabel}>Net Profit / Craft</span>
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
                ROI: {recipeEconomics.roiPct > 0 ? '+' : ''}
                {recipeEconomics.roiPct.toLocaleString('en-US', {
                  minimumFractionDigits: 1,
                  maximumFractionDigits: 1,
                })}
                %
              </span>
            </div>

            <div className={styles.statCell}>
              <span className={styles.statLabel}>
                {recipeEconomics.totalProfitAllUses !== null ? `Full Recipe (${recipeEconomics.uses}x)` : 'Best Return'}
              </span>
              {recipeEconomics.totalProfitAllUses !== null ? (
                <>
                  <strong
                    className={`${styles.statValue} ${
                      recipeEconomics.totalProfitAllUses > 0 ? styles.statValueGood : styles.statValueBad
                    }`}
                  >
                    <GoldIcon size={12} />
                    <span>
                      {recipeEconomics.totalProfitAllUses > 0 ? '+' : ''}
                      {formatGold(recipeEconomics.totalProfitAllUses)}g
                    </span>
                  </strong>
                  <span className={styles.statSubtext}>
                    Across {recipeEconomics.uses} use{recipeEconomics.uses === 1 ? '' : 's'}
                  </span>
                </>
              ) : (
                <>
                  <strong className={styles.statValue}>
                    {recipeEconomics.bestRevenue > 0 && <GoldIcon size={12} />}
                    <span>{formatGold(recipeEconomics.bestRevenue)}g</span>
                  </strong>
                  <span className={styles.statSubtext}>Infinite recipe uses</span>
                </>
              )}
            </div>
          </div>

          {recipeEconomics.materials.length > 0 && (
            <div className={styles.recipeLedgerList}>
              {recipeEconomics.materials.map((mat) => {
                const matEntry = resolveItemEntry(mat.name, allItemsDb);
                return (
                  <button
                    key={mat.name}
                    type="button"
                    className={styles.actionRowBtn}
                    onClick={() => onOpenItemByName(mat.name)}
                  >
                    <span className={styles.rowLeading}>
                      <span className={styles.rowThumb}>
                        <GameImage
                          src={matEntry?.image_url || matEntry?.image}
                          alt={mat.name}
                          width={24}
                          height={24}
                          fallback={<Icon name="items" size="sm" aria-hidden="true" />}
                        />
                      </span>
                      <span className={styles.rowCopy}>
                        <span className={styles.rowName}>
                          <QualityText value={matEntry?.quality || 'STANDARD'}>{mat.name}</QualityText>
                        </span>
                        <span className={styles.rowMeta}>
                          {mat.qty}x at {formatGold(mat.unitCost)}g ea | {mat.costSharePct.toFixed(0)}% of cost
                        </span>
                      </span>
                    </span>
                    <span className={styles.rowTrailingTag}>{formatGold(mat.subtotal)}g</span>
                  </button>
                );
              })}
            </div>
          )}
        </section>
      )}
    </TabPanel>
  );
}
