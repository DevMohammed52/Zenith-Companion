"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { Icon } from "@/components/ui/Icon";
import { openQuickImportModal } from "@/lib/live-import-storage";
import { useActiveSeasonalEvent } from "@/components/seasonal";
import { YuleCardSnowCap } from "@/components/seasonal/yule";
import styles from "../page.module.css";

const DASHBOARD_SETUP_DISMISSED_KEY = "zenith.onboarding.dashboardDismissed.v1";

export function DashboardSetupReminder() {
  const isYuleActive = useActiveSeasonalEvent() === "yule";
  const [dismissed, setDismissed] = useState(false);

  useEffect(() => {
    try {
      if (window.localStorage.getItem(DASHBOARD_SETUP_DISMISSED_KEY) === "1") {
        setDismissed(true);
      }
    } catch {}
  }, []);

  if (dismissed) return null;

  const handleDismiss = () => {
    setDismissed(true);
    try {
      window.localStorage.setItem(DASHBOARD_SETUP_DISMISSED_KEY, "1");
    } catch {}
  };

  return (
    <section
      className={`dashboard-setup-state ${styles.setupBanner}`}
      aria-label="Profile setup reminder"
    >
      {isYuleActive && <YuleCardSnowCap variant="wide" />}
      <div className={styles.setupBody}>
        <span className={styles.setupEyebrow}>Guest mode</span>
        <h2 className={styles.setupHeading}>Using default stats.</h2>
        <p className={styles.setupDescription}>
          See real profits for your class, tools, and bartering. Public ID only, saved in this browser.
        </p>
      </div>
      <div className={styles.setupActions}>
        <button
          type="button"
          className={`${styles.setupActionLink} ${styles.setupActionPrimary}`}
          onClick={openQuickImportModal}
        >
          <Icon name="profile" size="sm" aria-hidden="true" />
          Import character
        </button>
        <Link href="/profiles" className={styles.setupActionLink}>
          Manual setup
        </Link>
        <button
          type="button"
          className={styles.setupDismissBtn}
          onClick={handleDismiss}
          aria-label="Dismiss profile setup reminder"
        >
          <Icon name="close" size="xs" aria-hidden="true" />
        </button>
      </div>
    </section>
  );
}
