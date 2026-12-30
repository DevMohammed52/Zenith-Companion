"use client";

import React, { useState } from "react";
import { GoldIcon, ShardIcon } from "@/components/GoldIcon";
import { Icon } from "@/components/ui/Icon";
import { SegmentedControl } from "@/components/ui/SegmentedControl";
import type { ProfileMetricsSnapshot } from "@/lib/profiles";
import {
  METRIC_GROUP_LABELS,
  formatCompactMetric,
  formatMetricDuration,
  formatMetricExact,
  formatMetricValue,
  getMetricUnit,
  humanizeMetricName,
  summarizeActivityMetrics,
  type MetricGroupKey,
} from "@/lib/profile-metrics";
import { computeMetricsDeltas } from "@/lib/profile-sync-model";
import { formatProfileSourceDate } from "./ProfileHeader";
import styles from "../Profiles.module.css";

type MetricsFilter = "all" | "skilling" | "combat" | "economy" | "guild" | "changed";

function DeltaTag({ delta, unit }: { delta: number; unit: "duration" | "gold" | "shards" | "xp" | "count" }) {
  if (!delta) return null;
  const formatted = unit === "duration" ? formatMetricDuration(Math.abs(delta)) : formatCompactMetric(Math.abs(delta));
  const exact = formatMetricExact(Math.abs(delta), unit);
  const pos = delta > 0;
  return (
    <span
      className={styles.metricDelta}
      data-sign={pos ? "pos" : "neg"}
      title={`${pos ? "Increased" : "Decreased"} by ${exact} vs. previous sync`}
      aria-label={`${pos ? "Increased" : "Decreased"} by ${exact} since previous sync`}
    >
      <span aria-hidden="true">{pos ? "▲" : "▼"}</span>
      <span>{pos ? `+${formatted}` : `-${formatted}`}</span>
    </span>
  );
}

function MetricUnitIcon({ unit }: { unit: ReturnType<typeof getMetricUnit> }) {
  if (unit === "gold") return <GoldIcon size={13} />;
  if (unit === "shards") return <ShardIcon size={13} />;
  return null;
}

export interface ProfileMetricsPanelProps {
  metricsSnapshot?: ProfileMetricsSnapshot;
  previousMetricsSnapshot?: ProfileMetricsSnapshot;
}

export function ProfileMetricsPanel({
  metricsSnapshot,
  previousMetricsSnapshot,
}: ProfileMetricsPanelProps) {
  const [filter, setFilter] = useState<MetricsFilter>("all");
  const deltas = computeMetricsDeltas(metricsSnapshot, previousMetricsSnapshot);
  const summary = summarizeActivityMetrics(deltas);
  const hasAnyMetrics =
    summary.skillingRows.length > 0 ||
    summary.groupedCategories.combat.length > 0 ||
    summary.groupedCategories.economy.length > 0 ||
    summary.groupedCategories.guild.length > 0 ||
    summary.groupedCategories.other.length > 0;

  const filterOptions: Array<{ value: MetricsFilter; label: string }> = [
    { value: "all", label: "All" },
    ...(summary.skillingRows.length ? [{ value: "skilling" as const, label: "Skilling" }] : []),
    ...(summary.groupedCategories.combat.length ? [{ value: "combat" as const, label: "Combat" }] : []),
    ...(summary.groupedCategories.economy.length ? [{ value: "economy" as const, label: "Economy" }] : []),
    ...(summary.groupedCategories.guild.length ? [{ value: "guild" as const, label: "Guild" }] : []),
    ...(summary.changedMetricCount > 0 ? [{ value: "changed" as const, label: `Changed (${summary.changedMetricCount})` }] : []),
  ];

  const activeFilter: MetricsFilter = filterOptions.some((o) => o.value === filter) ? filter : "all";
  const showSkilling =
    summary.skillingRows.length > 0 &&
    (activeFilter === "all" || activeFilter === "skilling" || activeFilter === "changed");
  const visibleSkilling =
    activeFilter === "changed" ? summary.skillingRows.filter((row) => row.hasDelta) : summary.skillingRows;

  const groupKeys: Array<Exclude<MetricGroupKey, "skilling">> = ["combat", "economy", "guild", "other"];
  const visibleGroups = groupKeys
    .filter((key) => activeFilter === "all" || activeFilter === "changed" || activeFilter === key)
    .map((key) => {
      const items = summary.groupedCategories[key]
        .map((group) => ({
          ...group,
          entries: activeFilter === "changed" ? group.entries.filter((e) => e.delta !== 0) : group.entries,
        }))
        .filter((group) => group.entries.length > 0);
      return { key, label: METRIC_GROUP_LABELS[key], items };
    })
    .filter((g) => g.items.length > 0);

  return (
    <div className={styles.metricsSection}>
      <div className={styles.subHeading}>
        <div>
          <h3>Activity Metrics</h3>
          <p>
            {metricsSnapshot?.endpointUpdatedAt
              ? `Synced ${formatProfileSourceDate(metricsSnapshot.endpointUpdatedAt)}. Deltas vs. previous sync.`
              : metricsSnapshot?.importedAt
                ? `Saved ${formatProfileSourceDate(metricsSnapshot.importedAt)}. Deltas vs. previous sync.`
                : "Sync your character to track time logged, skill XP, combat counts, and market volume."}
          </p>
        </div>
        {hasAnyMetrics && filterOptions.length > 1 && (
          <div className={styles.metricsFilterScroll}>
            <SegmentedControl<MetricsFilter>
              ariaLabel="Filter activity metrics"
              value={activeFilter}
              onChange={setFilter}
              options={filterOptions}
            />
          </div>
        )}
      </div>

      {!hasAnyMetrics ? (
        <p className={styles.fieldHint}>No activity metrics imported yet.</p>
      ) : (
        <>
          <dl className={styles.metricsKpiStrip} aria-label="Activity summary">
            <div className={styles.metricsKpiCell}>
              <dt>Skilling Time</dt>
              <dd>
                <span title={formatMetricExact(summary.totalTimeMs, "duration")}>
                  {formatMetricDuration(summary.totalTimeMs)}
                </span>
                <DeltaTag delta={summary.totalTimeDeltaMs} unit="duration" />
              </dd>
              <span className={styles.metricsKpiMeta}>Across {summary.skillingRows.length} tracked skills</span>
            </div>

            <div className={styles.metricsKpiCell}>
              <dt>Skilling XP</dt>
              <dd>
                <span title={formatMetricExact(summary.totalSkillXp, "xp")}>
                  {formatCompactMetric(summary.totalSkillXp)}
                </span>
                <DeltaTag delta={summary.totalSkillXpDelta} unit="xp" />
              </dd>
              <span className={styles.metricsKpiMeta}>Total lifetime XP logged</span>
            </div>

            <div className={styles.metricsKpiCell}>
              <dt>Enemies Defeated</dt>
              <dd>
                <span title={formatMetricExact(summary.enemiesKilled, "count")}>
                  {formatCompactMetric(summary.enemiesKilled)}
                </span>
                <DeltaTag delta={summary.enemiesKilledDelta} unit="count" />
              </dd>
              <span className={styles.metricsKpiMeta}>
                {summary.dungeonsCompleted.toLocaleString()} dungeons / {summary.worldBossesJoined.toLocaleString()} bosses
              </span>
            </div>

            <div className={styles.metricsKpiCell}>
              <dt>Gold & Shards</dt>
              <dd className={styles.metricsKpiSplit}>
                <span className={styles.metricsInlineUnit} title={`Gold spent/donated: ${formatMetricExact(summary.goldSpent, "gold")}`}>
                  <GoldIcon size={14} />
                  <span>{formatCompactMetric(summary.goldSpent)}</span>
                  <DeltaTag delta={summary.goldSpentDelta} unit="gold" />
                </span>
                <span className={styles.metricsInlineUnit} title={`Shards earned: ${formatMetricExact(summary.shardsEarned, "shards")}`}>
                  <ShardIcon size={14} />
                  <span>{formatCompactMetric(summary.shardsEarned)}</span>
                  <DeltaTag delta={summary.shardsEarnedDelta} unit="shards" />
                </span>
              </dd>
              <span className={styles.metricsKpiMeta}>
                Dungeons, teleports, shrine, leagues & party slayer
              </span>
            </div>
          </dl>

          {showSkilling && visibleSkilling.length > 0 && (
            <div className={styles.skillingBreakdown}>
              <div className={styles.skillingHeader}>
                <span>Skill</span>
                <span>Items / Actions</span>
                <span>XP Earned</span>
                <span>Time Logged</span>
              </div>
              <ul className={styles.skillingList} aria-label="Skilling breakdown">
                {visibleSkilling.map((row) => (
                  <li key={row.category} className={styles.skillingRow}>
                    <div className={styles.skillingNameCell}>
                      <span className={styles.skillingIcon} aria-hidden="true">
                        <Icon name={row.icon} size="sm" />
                      </span>
                      <div className={styles.skillingNameMeta}>
                        <strong>{row.label}</strong>
                        <div className={styles.skillingShareRow}>
                          <div
                            className={styles.skillingShareTrack}
                            role="meter"
                            aria-label={`${row.label} share of skilling time`}
                            aria-valuenow={Math.round(row.timeSharePct)}
                            aria-valuemin={0}
                            aria-valuemax={100}
                          >
                            <div
                              className={styles.skillingShareFill}
                              style={{ transform: `scaleX(${Math.max(0, Math.min(1, row.timeSharePct / 100))})` }}
                            />
                          </div>
                          <span>{row.timeSharePct >= 1 ? `${Math.round(row.timeSharePct)}%` : "<1%"}</span>
                        </div>
                      </div>
                    </div>

                    <div className={styles.skillingStatCell}>
                      <span className={styles.skillingMobileLabel}>Items</span>
                      <span className={styles.skillingStatValue} title={formatMetricExact(row.items, "count")}>
                        {formatCompactMetric(row.items)}
                        <DeltaTag delta={row.itemsDelta} unit="count" />
                      </span>
                    </div>

                    <div className={styles.skillingStatCell}>
                      <span className={styles.skillingMobileLabel}>XP</span>
                      <span className={styles.skillingStatValue} title={formatMetricExact(row.xp, "xp")}>
                        {formatCompactMetric(row.xp)}
                        <DeltaTag delta={row.xpDelta} unit="xp" />
                      </span>
                    </div>

                    <div className={styles.skillingStatCell}>
                      <span className={styles.skillingMobileLabel}>Time</span>
                      <span className={styles.skillingStatValue} title={formatMetricExact(row.timeMs, "duration")}>
                        {formatMetricDuration(row.timeMs)}
                        <DeltaTag delta={row.timeDeltaMs} unit="duration" />
                      </span>
                    </div>
                  </li>
                ))}
              </ul>
            </div>
          )}

          {visibleGroups.map((section) => (
            <div key={section.key} className={styles.metricsGroupSection}>
              {activeFilter === "all" && (
                <h4 className={styles.metricsSectionTitle}>{section.label}</h4>
              )}
              <div className={styles.metricsGrid}>
                {section.items.map((group) => (
                  <div key={group.category} className={styles.metricsGroup}>
                    <h5 className={styles.metricsGroupTitle}>{group.label}</h5>
                    <dl className={styles.metricsList}>
                      {group.entries.map((entry) => {
                        const unit = getMetricUnit(group.category, entry.metric);
                        return (
                          <div key={entry.metric} className={styles.metricsRow}>
                            <dt>{humanizeMetricName(entry.metric)}</dt>
                            <dd>
                              <span
                                className={styles.metricsInlineUnit}
                                title={formatMetricExact(entry.value, unit)}
                              >
                                <MetricUnitIcon unit={unit} />
                                <span>{formatMetricValue(entry.value, unit)}</span>
                              </span>
                              <DeltaTag delta={entry.delta} unit={unit} />
                            </dd>
                          </div>
                        );
                      })}
                    </dl>
                  </div>
                ))}
              </div>
            </div>
          ))}
        </>
      )}
    </div>
  );
}
