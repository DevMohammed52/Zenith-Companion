"use client";

import { BackToTop } from "@/components/ui";
import { ProfileSetupHint } from "@/components/ProfileSetupHint";
import { SeasonalGiftSpot } from "@/components/seasonal";
import { useForgeLessons } from "../hooks/useForgeLessons";
import { ForgeHeader } from "../components/ForgeHeader";
import { ForgeTabs } from "../components/ForgeTabs";
import { ForgeLessonsTab } from "../components/ForgeLessonsTab";
import styles from "../Forge.module.css";

export default function ForgeLessonsPage() {
  const lessons = useForgeLessons();

  return (
    <main className={`container ${styles.page}`} aria-labelledby="forge-page-title">
      <ForgeHeader lessons={lessons} activeTab="lessons" />
      <SeasonalGiftSpot page="/forge/lessons" slot="header" />
      <ProfileSetupHint
        hintKey="forge-lessons"
        message="Using guest Forge defaults."
      />
      <ForgeTabs activeTab="lessons" />
      <SeasonalGiftSpot page="/forge/lessons" slot="middle" />

      <div className={styles.tabViewport} style={{ minHeight: "480px", contain: "layout" }}>
        <ForgeLessonsTab lessons={lessons} />
      </div>

      <SeasonalGiftSpot page="/forge/lessons" slot="footer" />
      <BackToTop />
    </main>
  );
}
