"use client";

import { isLikelyBotUserAgent, shouldSkipClientTelemetry } from "@/lib/telemetry-client";

export type AppErrorEventType = "route_error" | "app_shell_error";

type ReportableError = Error & { digest?: string };

function shouldSkipErrorReporting(path: string) {
  return shouldSkipClientTelemetry(path, { skipOnStorageError: true });
}

function browserClass() {
  const ua = navigator.userAgent.toLowerCase();
  if (isLikelyBotUserAgent(ua)) return "bot";
  if (ua.includes("edg/")) return "edge";
  if (ua.includes("firefox/") || ua.includes("fxios/")) return "firefox";
  if (ua.includes("chrome/") || ua.includes("crios/")) return "chrome";
  if (ua.includes("safari/")) return "safari";
  return ua ? "other" : "unknown";
}

function errorDigest(error: ReportableError) {
  return typeof error.digest === "string" ? error.digest.slice(0, 128) : "";
}

export function reportAppError(error: ReportableError, eventType: AppErrorEventType) {
  const path = window.location.pathname || "/";
  if (shouldSkipErrorReporting(path)) return;

  const payload = {
    source: "client",
    eventType,
    path,
    digest: errorDigest(error),
    browserClass: browserClass(),
  };

  void fetch("/api/error/report", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(payload),
    cache: "no-store",
    keepalive: true,
  }).catch(() => {});
}
