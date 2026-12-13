"use client";

import Link from "next/link";
import { Icon } from "@/components/ui/Icon";
import { ACTIVE_SEASONAL_EVENT } from "@/lib/seasonal-theme";
import { YuleCardSnowCap } from "@/components/seasonal/yule";
import styles from "../page.module.css";

export function DashboardSetupReminder() {
  return (
    <section
      className={`dashboard-setup-state ${styles.setupBanner}`}
      aria-label="Profile setup reminder"
    >
      {ACTIVE_SEASONAL_EVENT === "yule" && <YuleCardSnowCap variant="wide" />}
      <div>
        <span className={styles.setupEyebrow}>Profile setup</span>
        <h2 className={styles.setupHeading}>Set character stats that change route math.</h2>
        <p className={styles.setupDescription}>
          Class, tools, bartering, pets, housing, magic find, and idle timers change profit/hr and drop estimates. Profile data stays in your browser.
        </p>
      </div>
      <div className={styles.setupActions}>
        <Link href="/profiles" className={`${styles.setupActionLink} ${styles.setupActionPrimary}`}>
          <Icon name="profile" size="md" aria-hidden="true" />
          Create or import profile
        </Link>
        <Link href="/settings" className={styles.setupActionLink}>
          <Icon name="settings" size="md" aria-hidden="true" />
          Route settings
        </Link>
      </div>
    </section>
  );
}
