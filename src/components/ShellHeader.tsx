"use client";

import MobileMenuBtn from "@/components/MobileMenuBtn";
import GlobalSearch from "@/components/GlobalSearch";
import ProfileSwitcher from "@/components/ProfileSwitcher";
import DataFreshnessIndicator from "@/components/DataFreshnessIndicator";
import { useSidebar } from "@/context/SidebarContext";
import styles from "./ShellHeader.module.css";

export default function ShellHeader() {
  const { mobileOpen } = useSidebar();

  return (
    <header
      className={mobileOpen ? `${styles.header} ${styles.headerBehindDrawer}` : styles.header}
      role="banner"
      aria-hidden={mobileOpen ? true : undefined}
      inert={mobileOpen ? true : undefined}
    >
      <div className={styles.mobileNav}>
        <MobileMenuBtn />
      </div>
      <div className={styles.search}>
        <GlobalSearch />
      </div>
      <div className={styles.headerActions}>
        <DataFreshnessIndicator />
        <ProfileSwitcher />
      </div>
    </header>
  );
}
