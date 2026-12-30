"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { useToast } from "@/components/ui/Toast";
import {
  formatProfileBackupAge,
  getLastProfileBackupAt,
  isProfileBackupDue,
} from "@/lib/local-backup";
import { usePreferences } from "@/lib/preferences";
import { isStarterProfile, useProfiles } from "@/lib/profiles";

const BACKUP_REMINDER_KEY = "zenith.localBackupReminder.lastShown.v1";
const BACKUP_REMINDER_INTERVAL_MS = 7 * 24 * 60 * 60 * 1000;

export default function LocalBackupReminder() {
  const router = useRouter();
  const { toast } = useToast();
  const { state, loaded } = useProfiles();
  const { preferences, loaded: preferencesLoaded } = usePreferences();

  useEffect(() => {
    const profileCount = state.profiles.length;
    const hasConfiguredProfile = state.profiles.some((p) => !isStarterProfile(p));
    if (!loaded || !preferencesLoaded || !preferences.inAppNotifications || !hasConfiguredProfile) return;
    if (!isProfileBackupDue(profileCount)) return;
    let stored: string | null = null;
    try {
      stored = window.localStorage.getItem(BACKUP_REMINDER_KEY);
    } catch {
      return;
    }
    const lastShown = stored ? Number(stored) : 0;
    if (Number.isFinite(lastShown) && Date.now() - lastShown < BACKUP_REMINDER_INTERVAL_MS) return;

    const timer = window.setTimeout(() => {
      const profileSummary = profileCount === 1 ? "1 local profile is" : `${profileCount} local profiles are`;
      const backupAge = formatProfileBackupAge(getLastProfileBackupAt());
      toast.warning("Back up local profiles", {
        description: `${profileSummary} saved only in this browser. ${backupAge} Copy a backup JSON before clearing data or switching devices.`,
        action: {
          label: "Open backup",
          onClick: () => router.push("/profiles#profile-backup"),
        },
      });
      try {
        window.localStorage.setItem(BACKUP_REMINDER_KEY, String(Date.now()));
      } catch {}
    }, 14000);

    return () => window.clearTimeout(timer);
  }, [loaded, preferences.inAppNotifications, preferencesLoaded, router, state.profiles.length, toast]);

  return null;
}
