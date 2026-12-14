export const DISABLE_ANALYTICS_KEY = "zenith_disable_analytics";
export const ANALYTICS_OPT_OUT_EVENT = "zenith-analytics-opt-out-changed";

const PRODUCTION_VERCEL_HOST = "zenith-companion.vercel.app";
const DEV_HOSTS = new Set(["localhost", "127.0.0.1", "::1", "0.0.0.0"]);
const PRIVATE_LAN_HOST_PATTERN =
  /^(?:10\.\d{1,3}\.\d{1,3}\.\d{1,3}|192\.168\.\d{1,3}\.\d{1,3}|172\.(?:1[6-9]|2\d|3[0-1])\.\d{1,3}\.\d{1,3})$/;
const BOT_USER_AGENT_PATTERN =
  /(bot|crawler|spider|headless|playwright|puppeteer|selenium|phantomjs|lighthouse|pagespeed|chrome-lighthouse|yandex|googlebot|bingbot|bingpreview|duckduckbot|baiduspider|slurp|discordbot|twitterbot|facebookexternalhit|facebot|telegrambot|slackbot|linkedinbot|whatsapp|gptbot|oai-searchbot|chatgpt-user|claudebot|anthropic-ai|bytespider|semrushbot|ahrefsbot|petalbot|mj12bot|dotbot|applebot|curl\/|wget\/|python-requests|python-urllib|httpx|aiohttp|go-http-client|node-fetch|undici|axios\/|java\/)/i;
const IGNORED_TELEMETRY_PREFIXES = [
  "/admin",
  "/ui-preview",
  "/error-preview",
  "/loading-preview",
  "/api",
  "/.well-known",
];
const STATIC_ASSET_EXT_PATTERN = /\.(json|xml|txt|ico|map|png|jpg|jpeg|webp|svg|css|js|woff2?)$/i;

export function isLikelyBotUserAgent(userAgent: string): boolean {
  return BOT_USER_AGENT_PATTERN.test(String(userAgent || ""));
}

export function isTrackableTelemetryPath(path: string): boolean {
  const clean = String(path || "").trim();
  if (!clean.startsWith("/")) return false;
  if (/\s|%20/i.test(clean)) return false;
  const lower = clean.toLowerCase();
  if (IGNORED_TELEMETRY_PREFIXES.some((prefix) => lower === prefix || lower.startsWith(`${prefix}/`))) {
    return false;
  }
  return !STATIC_ASSET_EXT_PATTERN.test(lower);
}

export function isInvalidTelemetryTimezone(timezone: string): boolean {
  const tz = String(timezone || "").trim().toLowerCase();
  return tz === "utc" || tz === "etc/unknown" || tz === "gmt";
}

export function isPreviewOrLocalHost(hostname: string): boolean {
  const host = String(hostname || "").trim().toLowerCase();
  if (!host) return false;
  if (DEV_HOSTS.has(host) || host.endsWith(".local")) return true;
  if (PRIVATE_LAN_HOST_PATTERN.test(host)) return true;
  return host.endsWith(".vercel.app") && host !== PRODUCTION_VERCEL_HOST;
}

export function readAnalyticsOptOut(): boolean {
  if (typeof window === "undefined") return false;
  try {
    return window.localStorage.getItem(DISABLE_ANALYTICS_KEY) === "true";
  } catch {
    return false;
  }
}

export function writeAnalyticsOptOut(disabled: boolean): void {
  if (typeof window === "undefined") return;
  try {
    if (disabled) {
      window.localStorage.setItem(DISABLE_ANALYTICS_KEY, "true");
    } else {
      window.localStorage.removeItem(DISABLE_ANALYTICS_KEY);
    }
    window.dispatchEvent(new CustomEvent(ANALYTICS_OPT_OUT_EVENT, { detail: { disabled } }));
  } catch {
    // Ignore private/restricted storage failures.
  }
}

export function detectTelemetryDeviceType(): "mobile" | "tablet" | "desktop" {
  if (typeof window === "undefined") return "desktop";
  const coarse = typeof window.matchMedia === "function" ? window.matchMedia("(pointer: coarse)").matches : false;
  const width = Number(window.innerWidth || 1024);
  if (coarse && width < 768) return "mobile";
  if (coarse && width < 1180) return "tablet";
  return "desktop";
}

export function getClientTimezone(): string {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || "";
  } catch {
    return "";
  }
}

export function shouldSkipClientTelemetry(
  explicitPath?: string,
  options: { skipOnStorageError?: boolean } = {},
): boolean {
  if (typeof window === "undefined") return true;
  if (isPreviewOrLocalHost(window.location?.hostname || "")) return true;
  if (typeof navigator !== "undefined") {
    if (navigator.webdriver) return true;
    if (isLikelyBotUserAgent(navigator.userAgent || "")) return true;
  }
  const targetPath = explicitPath ?? (window.location?.pathname || "/");
  if (!isTrackableTelemetryPath(targetPath)) return true;
  try {
    return window.localStorage.getItem(DISABLE_ANALYTICS_KEY) === "true";
  } catch {
    return options.skipOnStorageError === true;
  }
}
