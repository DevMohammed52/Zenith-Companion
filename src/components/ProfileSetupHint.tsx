"use client";

import { useEffect, useState } from "react";
import { Banner } from "@/components/ui/Banner";
import { openQuickImportModal } from "@/lib/live-import-storage";
import { isStarterProfile, useProfiles } from "@/lib/profiles";

const HINTS_DISMISSED_KEY = "zenith.onboarding.hintsDismissed.v1";

function readDismissedHints(): Record<string, boolean> {
  try {
    const raw = window.localStorage.getItem(HINTS_DISMISSED_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === "object" && !Array.isArray(parsed) ? parsed : {};
  } catch {
    return {};
  }
}

type ProfileSetupHintProps = {
  hintKey: string;
  message: string;
  className?: string;
};

export function ProfileSetupHint({ hintKey, message, className }: ProfileSetupHintProps) {
  const { activeProfile, loaded } = useProfiles();
  const [dismissed, setDismissed] = useState(true);

  useEffect(() => {
    const saved = readDismissedHints();
    setDismissed(Boolean(saved[hintKey]));
  }, [hintKey]);

  const isGuest = !activeProfile || isStarterProfile(activeProfile);
  if (!loaded || !isGuest || dismissed) return null;

  const handleDismiss = () => {
    setDismissed(true);
    try {
      const next = { ...readDismissedHints(), [hintKey]: true };
      window.localStorage.setItem(HINTS_DISMISSED_KEY, JSON.stringify(next));
    } catch {}
  };

  return (
    <Banner
      variant="info"
      icon="profile"
      className={className}
      dismissible
      onDismiss={handleDismiss}
      action={{
        label: "Import character",
        onClick: openQuickImportModal,
      }}
    >
      {message}
    </Banner>
  );
}
