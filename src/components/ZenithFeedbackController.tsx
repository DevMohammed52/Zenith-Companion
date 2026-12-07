"use client";

import { useEffect, useRef } from "react";
import type { CanonicalSoundCue } from "@/lib/audio-sprite";
import { createZenithAudioEngine, type ZenithAudioEngine } from "@/lib/audio-engine";
import {
  resolveFeedbackCue,
  resolveHapticPattern,
  ZENITH_FEEDBACK_EVENT,
  type FeedbackRequest,
} from "@/lib/feedback";
import { usePreferences } from "@/lib/preferences";

// Trigger tactile select feedback on genuine button/tab/toggle activations (excluding range drags and text typing).
const INTERACTIVE_CLICK_SELECTOR = [
  "button:not(:disabled)",
  "a[href]",
  "summary",
  "[role='button']",
  "[role='tab']",
  "[role='switch']",
  "input[type='button']:not(:disabled)",
  "input[type='checkbox']:not(:disabled)",
  "input[type='radio']:not(:disabled)",
  "input[type='reset']:not(:disabled)",
  "input[type='submit']:not(:disabled)",
  "select:not(:disabled)",
].join(",");

const HAPTIC_CLICK_SELECTOR = [
  "button:not(:disabled)",
  "a[href]",
  "summary",
  "[role='button']",
  "[role='tab']",
  "[role='switch']",
  "input[type='checkbox']:not(:disabled)",
  "input[type='radio']:not(:disabled)",
].join(",");

/**
 * Single root controller coordinating calibrated Web Audio UI micro-earcons and
 * mobile tactile haptics from one capture click pass and one feedback bus.
 */
export default function ZenithFeedbackController() {
  const { preferences } = usePreferences();
  const hapticsEnabledRef = useRef(preferences.mobileHaptics);
  const engineRef = useRef<ZenithAudioEngine | null>(null);
  const unlockedRef = useRef(false);
  const lastHapticByCueRef = useRef<Record<string, number>>({});

  useEffect(() => {
    hapticsEnabledRef.current = preferences.mobileHaptics;
  }, [preferences.mobileHaptics]);

  useEffect(() => {
    const engine = createZenithAudioEngine();
    engineRef.current = engine;

    const isVisible = () => typeof document !== "undefined" && !document.hidden;

    const pulseHaptic = (cue: CanonicalSoundCue) => {
      if (!hapticsEnabledRef.current || !isVisible()) return;
      if (typeof navigator === "undefined" || typeof navigator.vibrate !== "function") return;
      if (typeof window === "undefined" || !window.matchMedia) return;
      if (!window.matchMedia("(pointer: coarse)").matches) return;
      if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;

      const now = performance.now();
      const throttleMs = cue === "select" ? 90 : 160;
      if (now - (lastHapticByCueRef.current[cue] ?? -Infinity) < throttleMs) return;
      lastHapticByCueRef.current[cue] = now;
      navigator.vibrate(resolveHapticPattern(cue));
    };

    const unlockFromGesture = () => {
      if (!isVisible()) return;
      unlockedRef.current = true;
      void engine.unlock();
    };

    const handleClick = (event: MouseEvent) => {
      if (!event.isTrusted || event.defaultPrevented || !isVisible()) return;
      const target = event.target instanceof Element ? event.target : null;
      if (!target) return;

      const interactiveTarget = target.closest(INTERACTIVE_CLICK_SELECTOR);
      if (!interactiveTarget || target.closest("[aria-disabled='true']")) return;

      if (!target.closest("[data-zenith-sound='off']")) {
        unlockedRef.current = true;
        engine.play("select");
      }

      if (
        !target.closest("[data-zenith-haptics='off']") &&
        target.closest(HAPTIC_CLICK_SELECTOR)
      ) {
        pulseHaptic("select");
      }
    };

    const handleFeedback = (event: Event) => {
      if (!isVisible()) return;
      const detail = (event as CustomEvent<FeedbackRequest>).detail;
      const cue = resolveFeedbackCue(detail?.cue);
      const wantSound = detail?.channels?.sound !== false;
      const wantHaptics = detail?.channels?.haptics !== false;

      if (wantSound && unlockedRef.current) {
        engine.play(cue);
      }
      if (wantHaptics) {
        pulseHaptic(cue);
      }
    };

    document.addEventListener("pointerdown", unlockFromGesture, { capture: true, passive: true });
    document.addEventListener("keydown", unlockFromGesture, { capture: true, passive: true });
    document.addEventListener("click", handleClick, true);
    window.addEventListener(ZENITH_FEEDBACK_EVENT, handleFeedback);

    return () => {
      document.removeEventListener("pointerdown", unlockFromGesture, true);
      document.removeEventListener("keydown", unlockFromGesture, true);
      document.removeEventListener("click", handleClick, true);
      window.removeEventListener(ZENITH_FEEDBACK_EVENT, handleFeedback);
      engine.dispose();
      engineRef.current = null;
    };
  }, []);

  return null;
}
