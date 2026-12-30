"use client";

import React from "react";
import { BackToTop } from "@/components/ui/BackToTop";
import { Icon } from "@/components/ui/Icon";
import styles from "./Profiles.module.css";
import { ProfileHeader, ProfileListPanel, ProfileSectionNav } from "./components/ProfileHeader";
import { ProfileIdentitySection } from "./components/ProfileIdentitySection";
import { ProfileLevelsSection } from "./components/ProfileLevelsSection";
import { ProfileMetricsPanel } from "./components/ProfileMetricsPanel";
import { ProfileSkillsSection } from "./components/ProfileSkillsSection";
import { ProfileCombatSection } from "./components/ProfileCombatSection";
import { ProfileMagicSection } from "./components/ProfileMagicSection";
import { ProfilePetSection } from "./components/ProfilePetSection";
import { ProfileGearSection } from "./components/ProfileGearSection";
import { ProfileHousingSection } from "./components/ProfileHousingSection";
import { ProfileLiveImportModal } from "./components/ProfileLiveImportModal";
import { ProfileBackupDetails, ProfileConfirmModal } from "./components/ProfileBackupModal";
import { ProfilesLoadingShell } from "./components/ProfilesLoadingShell";
import { useProfileState } from "./hooks/useProfileState";
import { useLiveProfileImport } from "./hooks/useLiveProfileImport";

export { LIVE_IMPORT_STEPS, formatWaitTime, getPollAfterMs, getRetryAfterMs, isRecord, resolveLiveImportStep } from "./hooks/useLiveProfileImport";

export default function ProfilesPage() {
  const ps = useProfileState();
  const { state, profile, loaded } = ps;

  const liveImport = useLiveProfileImport({
    profile,
    activeProfileSection: ps.activeProfileSection,
    profilesState: state,
    updateProfile: ps.updateProfile,
    replaceState: ps.replaceState,
    setToast: ps.setToast,
    setTransferText: ps.setTransferText,
  });

  if (!loaded) return <ProfilesLoadingShell />;

  if (!profile) {
    return (
      <main className={`container ${styles.page}`}>
        <h1 className="header-title" style={{ display: "flex", alignItems: "center", gap: "0.5rem" }}>
          <Icon name="profileSwitch" size="lg" /> Profiles
        </h1>
      </main>
    );
  }

  return (
    <main className={`container ${styles.page}`}>
      <ProfileHeader
        profilesCount={state.profiles.length}
        activeProfileSection={ps.activeProfileSection}
        openProfileSection={ps.openProfileSection}
        onAddProfile={() => {
          const created = ps.addProfile();
          if (created) ps.setToast("Profile added.");
        }}
        onExport={ps.handleExport}
        backupDue={ps.backupDue}
        lastBackupAt={ps.lastBackupAt}
        lastImportedOrRefreshedAt={profile.importSource.importedAt || profile.importSource.refreshedAt}
      />

      <section className={`${styles.layout} profile-layout`} aria-label="Profile manager">
        <ProfileListPanel
          profiles={state.profiles}
          activeProfileId={profile.id}
          onSelectProfile={ps.setActiveProfile}
          backupDue={ps.backupDue}
          lastBackupAt={ps.lastBackupAt}
          lastImportedOrRefreshedAt={profile.importSource.importedAt || profile.importSource.refreshedAt}
          onOpenImport={ps.activeProfileSection !== "transfer" ? () => ps.openProfileSection("transfer") : undefined}
        />

        <ProfileSectionNav
          activeProfileSection={ps.activeProfileSection}
          openProfileSection={ps.openProfileSection}
        />

        <div className={`${styles.editor} profile-editor`} style={{ minHeight: "560px", contain: "layout" }}>
          {ps.activeProfileSection === "identity" && (
            <ProfileIdentitySection
              profile={profile} profilesCount={state.profiles.length} classInfo={ps.classInfo}
              openPicker={ps.openPicker} setOpenPicker={ps.setOpenPicker}
              duplicateProfile={ps.duplicateProfile} handleDeleteProfile={ps.handleDeleteProfile}
              patchActive={ps.patchActive} handleCopyValue={ps.handleCopyValue} fieldSource={ps.fieldSource}
              overrideCount={ps.overrideCount} onResetAllOverrides={ps.resetAllOverrides} setToast={ps.setToast}
            />
          )}

          {ps.activeProfileSection === "levels" && (
            <section id="profile-levels" className={styles.panel} tabIndex={-1}>
              <ProfileLevelsSection
                levels={profile.levels} onChangeLevel={(key, value) => ps.updateNested("levels", key, value)}
                fieldSource={ps.fieldSource} isFieldOverridden={ps.isFieldOverridden}
                getFieldSyncedValue={ps.getFieldSyncedValue} onResetField={ps.resetField}
              />
              <ProfileSkillsSection
                skills={profile.skills} getSkillInputLevel={ps.getSkillInputLevel}
                onUpdateSkill={ps.updateSkillLevel} fieldSource={ps.fieldSource}
                isFieldOverridden={ps.isFieldOverridden} getFieldSyncedValue={ps.getFieldSyncedValue} onResetField={ps.resetField}
              />
              <ProfileMetricsPanel
                key={profile.id}
                metricsSnapshot={profile.metricsSnapshot}
                previousMetricsSnapshot={profile.synced?.previousMetricsSnapshot}
              />
            </section>
          )}

          {ps.activeProfileSection === "combat" && (
            <ProfileCombatSection
              secondaryStats={profile.secondaryStats}
              calculatedSecondary={ps.calculatedSecondary}
              combatStatTotal={ps.combatStatTotal}
              onChangeSecondaryStat={(key, value) => ps.updateNested("secondaryStats", key, value)}
              fieldSource={ps.fieldSource}
            />
          )}

          {ps.activeProfileSection === "magic" && (
            <ProfileMagicSection
              profile={profile}
              dailyBonus={ps.dailyBonus}
              barteringPercent={ps.barteringPercent}
              openPicker={ps.openPicker}
              setOpenPicker={ps.setOpenPicker}
              updateNested={ps.updateNested}
              updateDailyStreak={ps.updateDailyStreak}
              fieldSource={ps.fieldSource}
              isFieldOverridden={ps.isFieldOverridden}
              getFieldSyncedValue={ps.getFieldSyncedValue}
              onResetField={ps.resetField}
            />
          )}

          {ps.activeProfileSection === "pet" && (
            <ProfilePetSection
              profile={profile}
              pets={ps.pets}
              petByName={ps.petByName}
              selectedPet={ps.selectedPet}
              selectedOwnedPet={ps.selectedOwnedPet}
              petMasteryBonus={ps.petMasteryBonus}
              openPicker={ps.openPicker}
              setOpenPicker={ps.setOpenPicker}
              selectPet={ps.selectPet}
              updatePetFormula={ps.updatePetFormula}
              patchActive={ps.patchActive}
              updateNested={ps.updateNested}
              fieldSource={ps.fieldSource}
            />
          )}

          {ps.activeProfileSection === "gear" && (
            <ProfileGearSection
              profile={profile}
              itemByName={ps.itemByName}
              itemOptionsByType={ps.itemOptionsByType}
              openPicker={ps.openPicker}
              setOpenPicker={ps.setOpenPicker}
              updateCombatStyle={ps.updateCombatStyle}
              patchActive={ps.patchActive}
              fieldSource={ps.fieldSource}
            />
          )}

          {ps.activeProfileSection === "housing" && (
            <ProfileHousingSection
              profile={profile}
              housingSummary={ps.housingSummary}
              canUseGuestHousing={ps.canUseGuestHousing}
              updateNested={ps.updateNested}
              fieldSource={ps.fieldSource}
            />
          )}

          {ps.activeProfileSection === "transfer" && (
            <section id="profile-transfer" className={styles.panel} tabIndex={-1}>
              <ProfileLiveImportModal
                profile={profile}
                liveImport={liveImport}
                profilesCount={state.profiles.length}
                profileHashDraft={ps.profileHashDraft}
                setProfileHashDraft={ps.setProfileHashDraft}
                handleCreateProfileFromHash={ps.handleCreateProfileFromHash}
              />
              <ProfileBackupDetails
                transferText={ps.transferText}
                setTransferText={ps.setTransferText}
                onExport={ps.handleExport}
                onImport={ps.handleImport}
              />
            </section>
          )}
        </div>
      </section>

      <ProfileConfirmModal
        confirmDetails={ps.confirmDetails}
        onClose={() => ps.setConfirmAction(null)}
        confirmDialogRef={ps.confirmDialogRef}
        cancelRef={ps.confirmCancelRef}
      />

      <BackToTop />
    </main>
  );
}
