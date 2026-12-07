"use client";

import type { CanonicalSoundCue } from "./audio-sprite";

export type LegacySoundCue = "ui" | "notify" | "success" | "contact";
export type FeedbackCue = CanonicalSoundCue | LegacySoundCue;

export interface FeedbackChannels {
  sound?: boolean;
  haptics?: boolean;
}

export interface FeedbackRequest {
  cue: FeedbackCue;
  channels?: FeedbackChannels;
}

export const ZENITH_FEEDBACK_EVENT = "zenith:feedback";

const CUE_ALIASES: Record<FeedbackCue, CanonicalSoundCue> = {
  select: "select",
  ui: "select",
  affirm: "affirm",
  notify: "affirm",
  open: "open",
  close: "close",
  complete: "complete",
  success: "complete",
  contact: "complete",
  warning: "warning",
  error: "error",
};

// All individual vibration segments stay <= 50ms per docs/design/17-sound-haptics-design.md.
export const HAPTIC_PATTERNS: Record<CanonicalSoundCue, number | number[]> = {
  select: [10],
  open: [8],
  close: [8],
  affirm: [12, 40, 12],
  complete: [20, 60, 20],
  warning: [18, 45, 18],
  error: [35, 50, 35, 50, 45],
};

export function resolveFeedbackCue(cue: FeedbackCue = "select"): CanonicalSoundCue {
  return CUE_ALIASES[cue] ?? "select";
}

export function resolveHapticPattern(cue: CanonicalSoundCue = "select"): number | number[] {
  return HAPTIC_PATTERNS[cue] ?? HAPTIC_PATTERNS.select;
}

export function mapToastVariantToCue(variant?: string): CanonicalSoundCue {
  if (variant === "success") return "complete";
  if (variant === "warning") return "warning";
  if (variant === "error") return "error";
  return "affirm";
}

export function emitFeedback(cue: FeedbackCue = "select", channels?: FeedbackChannels): void {
  if (typeof window === "undefined") return;
  window.dispatchEvent(
    new CustomEvent<FeedbackRequest>(ZENITH_FEEDBACK_EVENT, {
      detail: channels ? { cue, channels } : { cue },
    }),
  );
}
