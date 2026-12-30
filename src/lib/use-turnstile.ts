"use client";

import { useCallback, useEffect, useRef, useState } from "react";

export const TURNSTILE_SITE_KEY =
  process.env.NEXT_PUBLIC_DISABLE_TURNSTILE === "1"
    ? ""
    : process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY?.trim() || "";
export const TURNSTILE_SCRIPT_ID = "cloudflare-turnstile-script";
export const TURNSTILE_SCRIPT_SRC = "https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit";

export type TurnstileApi = {
  render: (
    container: HTMLElement,
    options: {
      sitekey: string;
      theme?: "light" | "dark" | "auto";
      callback?: (token: string) => void;
      "expired-callback"?: () => void;
      "error-callback"?: () => void;
    },
  ) => string;
  reset: (widgetId?: string) => void;
  remove: (widgetId?: string) => void;
};

declare global {
  interface Window {
    turnstile?: TurnstileApi;
  }
}

export function useTurnstile(enabled: boolean) {
  const [turnstileToken, setTurnstileToken] = useState("");
  const [turnstileReady, setTurnstileReady] = useState(!TURNSTILE_SITE_KEY);
  const [turnstileError, setTurnstileError] = useState("");
  const turnstileContainerRef = useRef<HTMLDivElement | null>(null);
  const turnstileWidgetRef = useRef<string | null>(null);

  useEffect(() => {
    if (!TURNSTILE_SITE_KEY) {
      setTurnstileReady(true);
      return;
    }
    if (!enabled) {
      setTurnstileReady(true);
      setTurnstileToken("");
      setTurnstileError("");
      return;
    }

    let cancelled = false;
    let fallbackTimeout: number | null = null;
    setTurnstileReady(false);
    setTurnstileError("");

    const renderTurnstile = () => {
      if (cancelled || !turnstileContainerRef.current || !window.turnstile || turnstileWidgetRef.current) return;
      if (fallbackTimeout !== null) {
        window.clearTimeout(fallbackTimeout);
        fallbackTimeout = null;
      }
      turnstileWidgetRef.current = window.turnstile.render(turnstileContainerRef.current, {
        sitekey: TURNSTILE_SITE_KEY,
        theme: "dark",
        callback: (token) => {
          setTurnstileToken(token);
          setTurnstileReady(true);
          setTurnstileError("");
        },
        "expired-callback": () => {
          setTurnstileToken("");
          setTurnstileError("Quick check expired. Run it again before syncing.");
        },
        "error-callback": () => {
          setTurnstileToken("");
          setTurnstileReady(true);
          setTurnstileError("Quick check could not load. Try refreshing this page.");
        },
      });
      setTurnstileReady(true);
    };

    const handleTurnstileLoadError = () => {
      if (cancelled) return;
      const brokenScript = document.getElementById(TURNSTILE_SCRIPT_ID);
      if (brokenScript && !window.turnstile) brokenScript.remove();
      setTurnstileReady(true);
      setTurnstileError("Quick check could not load. Refresh this page or disable blockers for this site.");
    };

    const existingScript = document.getElementById(TURNSTILE_SCRIPT_ID) as HTMLScriptElement | null;
    if (window.turnstile) {
      renderTurnstile();
    } else if (existingScript) {
      existingScript.addEventListener("load", renderTurnstile, { once: true });
      existingScript.addEventListener("error", handleTurnstileLoadError, { once: true });
    } else {
      const script = document.createElement("script");
      script.id = TURNSTILE_SCRIPT_ID;
      script.src = TURNSTILE_SCRIPT_SRC;
      script.async = true;
      script.defer = true;
      script.addEventListener("load", renderTurnstile, { once: true });
      script.addEventListener("error", handleTurnstileLoadError, { once: true });
      document.head.appendChild(script);
    }

    fallbackTimeout = window.setTimeout(() => {
      if (!window.turnstile) {
        handleTurnstileLoadError();
        return;
      }
      renderTurnstile();
    }, 8000);

    return () => {
      cancelled = true;
      if (fallbackTimeout !== null) {
        window.clearTimeout(fallbackTimeout);
      }
      if (turnstileWidgetRef.current && window.turnstile) {
        window.turnstile.remove(turnstileWidgetRef.current);
      }
      turnstileWidgetRef.current = null;
    };
  }, [enabled]);

  const resetTurnstile = useCallback(() => {
    if (!TURNSTILE_SITE_KEY) return;
    setTurnstileToken("");
    if (turnstileWidgetRef.current && window.turnstile) {
      window.turnstile.reset(turnstileWidgetRef.current);
    }
  }, []);

  return {
    turnstileToken,
    turnstileReady,
    turnstileError,
    turnstileContainerRef,
    resetTurnstile,
  };
}
