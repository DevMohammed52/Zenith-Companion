import {
  JSON_HEADERS,
  DEFAULT_IMPORT_STATUS_MAX_PER_MINUTE,
  json,
  buildCorsHeaders,
  isAllowedOrigin,
  timingSafeEqualString,
  hasBearerSecret,
  verifyTurnstile,
  isValidIp,
  requesterKey,
  isTrustedProxyRequest,
  TELEMETRY_RATE_LIMITS,
  resetTelemetryRateLimits,
  cleanupTelemetryRateLimits,
  checkInMemoryRateLimit,
  errorReportSecret,
  checkUsagePingRateLimit,
  checkUsageVitalsRateLimit,
  checkErrorReportRateLimit,
  checkImportStatusRateLimit,
  fingerprint,
  encryptText,
  decryptText,
  cryptoRandomId,
} from "./security.mjs";

import {
  readJson,
  readJsonBody,
  normalizeUsagePath,
  normalizeReferrerHost,
  normalizeDeviceType,
  normalizeWebVitalMetricName,
  normalizeWebVitalValue,
  normalizeWebVitalRating,
  normalizeNavigationType,
  normalizeErrorSource,
  normalizeErrorEventType,
  normalizeErrorDigest,
  normalizeBrowserClass,
  isLikelyBotUserAgent,
  isTrackableTelemetryPath,
  isInvalidTelemetryTimezone,
  cleanTelemetryCountry,
  userAgentFamilyFrom,
  cleanString,
  cleanIso,
  isExpiredIso,
  safeParseJson,
  readPositiveInt,
  readNonNegativeInt,
  roundMetric,
  roundWebVitalMetric,
  percentile75,
  percentage,
  secondsSince,
  secondsBetween,
  isPlainObject,
  cleanNumber,
  cleanUrl,
  cleanDate,
  parseMuseumEndpointPage,
  normalizeIdleMmoProfileImport,
} from "./normalize.mjs";

export {
  DEFAULT_IMPORT_STATUS_MAX_PER_MINUTE,
  timingSafeEqualString,
  hasBearerSecret,
  verifyTurnstile,
  isExpiredIso,
  isValidIp,
  requesterKey,
  isTrustedProxyRequest,
  TELEMETRY_RATE_LIMITS,
  resetTelemetryRateLimits,
  cleanupTelemetryRateLimits,
  checkInMemoryRateLimit,
  checkUsagePingRateLimit,
  checkUsageVitalsRateLimit,
  checkErrorReportRateLimit,
  checkImportStatusRateLimit,
  fingerprint,
};

const HASH_PATTERN = /^[A-Za-z0-9_-]{8,100}$/;
const JOB_ID_PATTERN = /^imp_[A-Za-z0-9_-]{20,80}$/;
const COORDINATOR_TTL_SECONDS = 90 * 60;
const JOB_TTL_MS = 60 * 60 * 1000;
const DEFAULT_HASH_COOLDOWN_MS = 10 * 60 * 1000;
const DEFAULT_IP_COOLDOWN_MS = 60 * 1000;
const SCHEDULED_CLEANUP_INTERVAL_MS = 10 * 60 * 1000;
const DEFAULT_POLL_MS = 2000;
const DEFAULT_BASELINE_REQUEST_CAP = 45;
const DEFAULT_MUSEUM_MAX_PAGES_PER_CHARACTER = 8;
const WEB_VITAL_RETENTION_MS = 60 * 24 * 60 * 60 * 1000;
const USAGE_EVENT_RETENTION_MS = 90 * 24 * 60 * 60 * 1000;
const TELEMETRY_PRUNE_BATCH_SIZE = 200;
const PROGRESS_WRITE_INTERVAL_REQUESTS = 3;
const PROGRESS_WRITE_INTERVAL_MS = 10000;
export const TERMINAL_STATUS_CACHE_CONTROL = "private, max-age=15";
export const NOT_FOUND_STATUS_CACHE_CONTROL = "public, max-age=5, s-maxage=10";
const RATE_LIMIT_COUNTER_RETENTION_MS = 2 * 60 * 60 * 1000;
export const STALE_RUNNING_JOB_TIMEOUT_MS = 180000;
export const MAX_IMPORT_RETRIES = 3;
export const STEP_LEASE_MS = 25000;
export const IMPORT_STEPS = {
  ROOT_BASELINE: "root_baseline",
  ACCOUNT_MUSEUM: "account_museum",
  ALT_CHARACTERS: "alt_characters",
  FINAL_ASSEMBLY: "final_assembly",
};
export const STEP_METADATA = {
  root_baseline: { index: 1, total: 4, label: "Reading root character" },
  account_museum: { index: 2, total: 4, label: "Scanning museum" },
  alt_characters: { index: 3, total: 4, label: "Importing alt characters" },
  final_assembly: { index: 4, total: 4, label: "Assembling character profiles" },
};
const DEFAULT_COORDINATOR_SOURCES = [
  "github-actions:update_data",
  "github-actions:update_guild_data",
];
const ADMIN_TIMEFRAMES = [
  { key: "15m", label: "15 min", ms: 15 * 60 * 1000 },
  { key: "1h", label: "1 hour", ms: 60 * 60 * 1000 },
  { key: "24h", label: "24 hours", ms: 24 * 60 * 60 * 1000 },
  { key: "48h", label: "48 hours", ms: 48 * 60 * 60 * 1000 },
  { key: "7d", label: "7 days", ms: 7 * 24 * 60 * 60 * 1000 },
  { key: "14d", label: "14 days", ms: 14 * 24 * 60 * 60 * 1000 },
  { key: "30d", label: "30 days", ms: 30 * 24 * 60 * 60 * 1000 },
  { key: "all", label: "All time", ms: null },
];
const BASE_URL = "https://api.idle-mmo.com/v1";
const USER_AGENT = "Zenith-Companion/1.0 profile-import";

function errorMessageForPath(pathname) {
  if (pathname.startsWith("/usage/")) return "Telemetry service is temporarily unavailable.";
  if (pathname.startsWith("/event/")) return "Seasonal event tracker is temporarily unavailable.";
  if (pathname === "/error/report") return "Error reporting is temporarily unavailable.";
  if (pathname.startsWith("/admin/")) return "Admin telemetry is temporarily unavailable.";
  if (pathname.startsWith("/internal/")) return "Internal worker endpoint is temporarily unavailable.";
  return "Profile imports are temporarily unavailable.";
}

export default {
  async fetch(request, env, ctx) {
    return handleRequest(request, env, ctx);
  },
  async scheduled(_event, env, ctx) {
    ctx.waitUntil(runScheduledWork(env));
  },
};

export async function handleRequest(request, env, ctx = {}) {
  const url = new URL(request.url);
  const cors = buildCorsHeaders(request, env);

  if (request.method === "OPTIONS") {
    return new Response(null, { status: 204, headers: cors });
  }

  try {
    if (url.pathname === "/health" && request.method === "GET") {
      return json({ ok: true, service: "zenith-profile-import" }, 200, cors);
    }

    if (url.pathname === "/internal/scraper-status" && request.method === "POST") {
      return await handleScraperStatus(request, env, cors);
    }

    if (url.pathname === "/internal/process-next" && request.method === "POST") {
      if (!(await hasBearerSecret(request, env.SCRAPER_COORDINATOR_SECRET))) {
        return json({ error: { code: "unauthorized", message: "Unauthorized." } }, 401, cors);
      }
      const result = await processNextImportJob(env);
      return json({ ok: true, result }, 200, cors);
    }

    if (url.pathname === "/admin/import-health" && request.method === "GET") {
      return await handleAdminImportHealth(request, env, cors, ctx);
    }

    if (url.pathname === "/admin/actions" && request.method === "POST") {
      return await handleAdminActions(request, env, cors, ctx);
    }

    if (url.pathname === "/usage/ping" && request.method === "POST") {
      return await handleUsagePing(request, env, cors);
    }

    if (url.pathname === "/usage/vitals" && request.method === "POST") {
      return await handleUsageVitals(request, env, cors);
    }

    const seasonalMatch = url.pathname.match(/^\/event\/([a-z0-9_-]{2,24})\/(stats|claim)$/);
    if (seasonalMatch) {
      if (seasonalMatch[2] === "stats" && request.method === "GET") {
        return await handleSeasonalStats(seasonalMatch[1], request, env, cors);
      }
      if (seasonalMatch[2] === "claim" && request.method === "POST") {
        return await handleSeasonalClaim(seasonalMatch[1], request, env, cors);
      }
    }

    if (url.pathname === "/error/report" && request.method === "POST") {
      return await handleErrorReport(request, env, cors);
    }

    if (url.pathname === "/profile-import/start" && request.method === "POST") {
      return await handleStartImport(request, env, cors, ctx);
    }

    const statusMatch = url.pathname.match(/^\/profile-import\/status\/([^/]+)$/);
    if (statusMatch && request.method === "GET") {
      return await handleImportStatus(statusMatch[1], env, cors, request, ctx);
    }

    return json({ error: { code: "not_found", message: "Not found." } }, 404, cors);
  } catch (error) {
    return json({
      error: {
        code: "internal_error",
        message: errorMessageForPath(url.pathname),
      },
    }, 500, cors);
  }
}

const ADMIN_HEALTH_CACHE_TTL_MS = 60 * 1000;

function adminHealthCacheKey(url) {
  const origin = (url.origin && url.origin !== "null") ? url.origin : "https://zenith-profile-import.internal";
  return new Request(new URL("/admin/import-health", origin).toString(), {
    method: "GET",
  });
}

async function handleAdminImportHealth(request, env, cors, ctx = {}) {
  if (!(await hasBearerSecret(request, env.ADMIN_DASHBOARD_SECRET))) {
    return json({ error: { code: "unauthorized", message: "Unauthorized." } }, 401, cors);
  }
  assertBindings(env);

  const url = new URL(request.url);
  const cacheControl = (request.headers.get("cache-control") || "").toLowerCase();
  const freshParam = url.searchParams.get("fresh");
  const isNoCache = cacheControl.includes("no-cache") ||
                    cacheControl.includes("max-age=0") ||
                    freshParam === "true" ||
                    freshParam === "1";
  const nowMs = Date.now();

  if (!isNoCache) {
    const memoryCached = env.__adminHealthCache;
    if (memoryCached && memoryCached.expiresAt > nowMs && memoryCached.payload && memoryCached.payload.ok) {
      return json(memoryCached.payload, 200, {
        ...cors,
        "x-admin-cache": "HIT",
      });
    }

    try {
      const defaultCache = typeof caches !== "undefined" && caches?.default;
      if (defaultCache) {
        const cacheKey = adminHealthCacheKey(url);
        const matched = await defaultCache.match(cacheKey);
        if (matched) {
          const payload = await matched.json();
          if (payload && payload.ok) {
            const generatedMs = new Date(payload.generatedAt).getTime();
            const expiresAt = Number.isFinite(generatedMs)
              ? generatedMs + ADMIN_HEALTH_CACHE_TTL_MS
              : nowMs + ADMIN_HEALTH_CACHE_TTL_MS;

            if (expiresAt > nowMs) {
              env.__adminHealthCache = { payload, expiresAt };
              return json(payload, 200, {
                ...cors,
                "x-admin-cache": "HIT",
              });
            }
          }
        }
      }
    } catch {
      // Ignore cache match errors and fallback to live generation
    }
  }

  const now = new Date();
  const hourAgo = new Date(now.getTime() - 60 * 60 * 1000).toISOString();
  const dayAgo = new Date(now.getTime() - 24 * 60 * 60 * 1000).toISOString();
  const queue = await queueCounts(env);
  const cooldowns = await cooldownSummary(env, now);
  const demand = await importDemandSummary(env, now);
  const pressure = await queuePressure(env, now);
  const usage = await usageSummary(env, now);
  const webVitals = await webVitalsSummary(env, now);
  const appErrors = await appErrorSummary(env, now);
  const importAnalytics = await importAnalyticsSummary(env, now);
  const statusRows = await env.DB.prepare(`
    SELECT status, COUNT(*) AS count
    FROM import_events
    WHERE created_at >= ? AND status IS NOT NULL AND status != ''
    GROUP BY status
  `).bind(dayAgo).all().catch(() => ({ results: [] }));
  let summary = await env.DB.prepare(`
    SELECT
      COUNT(*) AS total,
      SUM(CASE WHEN event_type IN ('queued', 'cooldown', 'queue_busy', 'turnstile_failed') THEN 1 ELSE 0 END) AS attempts,
      SUM(CASE WHEN event_type = 'complete' THEN 1 ELSE 0 END) AS completed,
      SUM(CASE WHEN event_type = 'failed' THEN 1 ELSE 0 END) AS failed,
      SUM(CASE WHEN event_type = 'waiting_for_budget' THEN 1 ELSE 0 END) AS waiting_for_budget,
      SUM(CASE WHEN error_code = 'rate_limited' THEN 1 ELSE 0 END) AS rate_limited,
      AVG(CASE WHEN event_type = 'complete' THEN request_count ELSE NULL END) AS avg_request_count,
      AVG(CASE WHEN event_type = 'complete' THEN retry_count ELSE NULL END) AS avg_retry_count,
      AVG(CASE WHEN event_type = 'complete' THEN duration_seconds ELSE NULL END) AS avg_duration_seconds
    FROM import_events
    WHERE created_at >= ?
  `).bind(dayAgo).first().catch(() => null);

  const attemptsCount = Number(summary?.attempts || 0);
  const completedCount = Number(summary?.completed || 0);
  const failedCount = Number(summary?.failed || 0);
  let statusResults = statusRows.results || [];

  if (attemptsCount === 0 && completedCount === 0 && failedCount === 0) {
    const fallbackSummary = await env.DB.prepare(`
      SELECT
        COUNT(*) AS total,
        SUM(CASE WHEN status = 'complete' THEN 1 ELSE 0 END) AS completed,
        SUM(CASE WHEN status = 'failed' THEN 1 ELSE 0 END) AS failed,
        SUM(CASE WHEN status = 'waiting_for_budget' THEN 1 ELSE 0 END) AS waiting_for_budget,
        SUM(CASE WHEN error_code = 'rate_limited' THEN 1 ELSE 0 END) AS rate_limited,
        AVG(CASE WHEN status = 'complete' THEN request_count ELSE NULL END) AS avg_request_count,
        AVG(CASE WHEN status = 'complete' THEN retry_count ELSE NULL END) AS avg_retry_count,
        AVG(CASE WHEN status = 'complete' THEN strftime('%s', updated_at) - strftime('%s', created_at) ELSE NULL END) AS avg_duration_seconds
      FROM import_jobs
      WHERE created_at >= ?
    `).bind(dayAgo).first().catch(() => null);
    if (fallbackSummary && Number(fallbackSummary.total || 0) > 0) {
      summary = fallbackSummary;
      const jobStatusRows = await env.DB.prepare(`
        SELECT status, COUNT(*) AS count
        FROM import_jobs
        WHERE created_at >= ?
        GROUP BY status
      `).bind(dayAgo).all().catch(() => ({ results: [] }));
      statusResults = jobStatusRows.results || [];
    }
  }

  const effectiveCompleted = Number(summary?.completed || 0);
  const effectiveFailed = Number(summary?.failed || 0);
  const totalAttempts = Math.max(
    Number(summary?.attempts || summary?.total || 0),
    effectiveCompleted + effectiveFailed,
  );
  const recentRows = await env.DB.prepare(`
    SELECT id, target_hash_fingerprint, status, error_code, error_message, request_count, retry_count, budget_mode, created_at, updated_at, expires_at
    FROM import_jobs
    ORDER BY created_at DESC
    LIMIT 10
  `).all().catch(() => ({ results: [] }));
  const coordinatorStates = await readCoordinatorStates(env);
  const budget = await importBudgetMode(env);

  const payload = {
    ok: true,
    generatedAt: now.toISOString(),
    service: {
      worker: "zenith-profile-import",
      budgetMode: budget.mode,
      rateLimitStore: "d1-minute-budgets",
      importRequestsPerMinute: budget.requestsPerMinute,
      pollAfterMs: budget.pollAfterMs,
      importDelayMs: importDelayMsForBudget(env, budget),
      jobTtlMinutes: Math.round(JOB_TTL_MS / 60000),
    },
    queue,
    cooldowns,
    last24h: {
      total: totalAttempts,
      attempts: totalAttempts,
      completed: effectiveCompleted,
      failed: effectiveFailed,
      waitingForBudget: Number(summary?.waiting_for_budget || 0),
      rateLimited: Number(summary?.rate_limited || 0),
      avgRequestCount: roundMetric(summary?.avg_request_count),
      avgRetryCount: roundMetric(summary?.avg_retry_count),
      avgDurationSeconds: roundMetric(summary?.avg_duration_seconds),
      completionRate: percentage(effectiveCompleted, totalAttempts),
      failureRate: percentage(effectiveFailed, totalAttempts),
      statuses: Object.fromEntries(statusResults.map((row) => [row.status, Number(row.count || 0)])),
    },
    demand: {
      ...demand,
      jobsLastHour: await countJobsSince(env, hourAgo),
    },
    pressure,
    usage,
    webVitals,
    appErrors,
    imports: importAnalytics,
    coordinator: coordinatorStates.map((state) => ({
      active: Boolean(state.active && !isExpiredIso(state.expiresAt)),
      status: cleanString(state.status, 24),
      source: cleanString(state.source, 80),
      runId: cleanString(state.runId, 80),
      startedAt: cleanIso(state.startedAt),
      finishedAt: cleanIso(state.finishedAt),
      lastSeenAt: cleanIso(state.lastSeenAt),
      expiresAt: cleanIso(state.expiresAt),
      stale: isExpiredIso(state.expiresAt),
    })),
    recentJobs: (recentRows.results || []).map((row) => ({
      id: row.id,
      targetHashFingerprint: row.target_hash_fingerprint || "",
      status: row.status,
      errorCode: row.error_code || "",
      errorMessage: row.error_message || "",
      requestCount: Number(row.request_count || 0),
      retryCount: Number(row.retry_count || 0),
      budgetMode: row.budget_mode || "unknown",
      createdAt: row.created_at,
      updatedAt: row.updated_at,
      expiresAt: row.expires_at,
      expired: isExpiredIso(row.expires_at),
    })),
    minuteUsage: await currentMinuteUsage(env, now),
    databaseStats: await databaseTableStats(env),
  };

  env.__adminHealthCache = {
    payload,
    expiresAt: nowMs + ADMIN_HEALTH_CACHE_TTL_MS,
  };

  try {
    const defaultCache = typeof caches !== "undefined" && caches?.default;
    if (defaultCache) {
      const cacheKey = adminHealthCacheKey(url);
      const cacheResponse = new Response(JSON.stringify(payload), {
        headers: {
          "content-type": "application/json; charset=utf-8",
          "cache-control": "public, max-age=60",
        },
      });
      const putPromise = defaultCache.put(cacheKey, cacheResponse).catch(() => {});
      if (ctx && typeof ctx.waitUntil === "function") {
        ctx.waitUntil(putPromise);
      } else {
        await putPromise;
      }
    }
  } catch {
    // Ignore cache put errors
  }

  return json(payload, 200, {
    ...cors,
    "x-admin-cache": isNoCache ? "BYPASS" : "MISS",
  });
}

async function currentMinuteUsage(env, now) {
  const minuteKey = String(Math.floor(now.getTime() / 60000));
  const budget = await importBudgetMode(env);
  const fallback = {
    minuteKey,
    used: 0,
    usedRequests: 0,
    limit: budget.requestsPerMinute,
    budgetMode: budget.mode,
    sources: [],
  };
  if (!env?.DB?.prepare) return fallback;
  const rows = await env.DB.prepare(`
    SELECT source, used_requests, mode, updated_at
    FROM minute_budgets
    WHERE minute_key = ?
  `).bind(minuteKey).all().catch(() => ({ results: [] }));
  const results = rows.results || [];
  const totalUsed = results.reduce((sum, r) => sum + Number(r.used_requests || 0), 0);
  return {
    minuteKey,
    used: totalUsed,
    usedRequests: totalUsed,
    limit: budget.requestsPerMinute,
    budgetMode: budget.mode,
    sources: results.map((r) => ({
      source: r.source,
      usedRequests: Number(r.used_requests || 0),
      mode: r.mode || "unknown",
      updatedAt: r.updated_at,
    })),
  };
}

async function databaseTableStats(env) {
  const tables = [
    "usage_events",
    "usage_visitors",
    "import_events",
    "import_jobs",
    "cooldowns",
    "minute_budgets",
    "web_vital_events",
    "app_error_events",
  ];
  const stats = Object.fromEntries(tables.map((table) => [table, 0]));
  if (!env?.DB?.prepare) return stats;
  await Promise.all(
    tables.map(async (table) => {
      try {
        const row = await env.DB.prepare(`SELECT COUNT(*) AS count FROM ${table}`).first();
        stats[table] = Number(row?.count ?? row?.["count(*)"] ?? row?.["COUNT(*)"] ?? 0);
      } catch {
        stats[table] = 0;
      }
    })
  );
  return stats;
}

async function handleAdminActions(request, env, cors, ctx = {}) {
  if (!(await hasBearerSecret(request, env.ADMIN_DASHBOARD_SECRET))) {
    return json({ error: { code: "unauthorized", message: "Unauthorized." } }, 401, cors);
  }
  assertBindings(env);

  let payload;
  try {
    payload = await readJson(request);
  } catch {
    return json({ error: { code: "bad_request", message: "Invalid JSON body." } }, 400, cors);
  }

  if (!payload || typeof payload !== "object" || Array.isArray(payload)) {
    return json({ error: { code: "bad_request", message: "Request body must be an object." } }, 400, cors);
  }

  const action = cleanString(payload?.action, 40);

  if (action === "process_queue") {
    const result = await processNextImportJob(env);
    return json({ ok: true, message: "Queue processing triggered", result }, 200, cors);
  }

  if (action === "clear_coordinator") {
    const sources = payload?.source ? [cleanString(payload.source, 80)] : coordinatorSources(env);
    const now = new Date();
    for (const src of sources) {
      if (env.ZENITH_COORDINATOR) {
        if (typeof env.ZENITH_COORDINATOR.delete === "function") {
          await env.ZENITH_COORDINATOR.delete(coordinatorKey(src)).catch(() => {});
        }
        const idleRecord = {
          active: false,
          status: "idle",
          source: src,
          runId: "github-idle",
          startedAt: now.toISOString(),
          finishedAt: now.toISOString(),
          lastSeenAt: now.toISOString(),
          expiresAt: now.toISOString(),
        };
        if (typeof env.ZENITH_COORDINATOR.put === "function") {
          await env.ZENITH_COORDINATOR.put(coordinatorKey(src), JSON.stringify(idleRecord), {
            expirationTtl: 60,
          }).catch(() => {});
        }
      }
    }
    return json({ ok: true, message: "Coordinator state cleared", sources }, 200, cors);
  }

  if (action === "cancel_job") {
    const jobId = cleanString(payload?.jobId || payload?.job_id, 80);
    if (!jobId) {
      return json({ error: { code: "bad_request", message: "jobId is required." } }, 400, cors);
    }
    const now = new Date();
    const job = await env.DB.prepare("SELECT * FROM import_jobs WHERE id = ?").bind(jobId).first().catch(() => null);
    if (!job) {
      return json({ error: { code: "not_found", message: `Job ${jobId} not found.` } }, 404, cors);
    }
    await env.DB.prepare(`
      UPDATE import_jobs
      SET status = 'failed', error_code = ?, error_message = ?, updated_at = ?
      WHERE id = ?
    `).bind("cancelled_by_admin", "Job cancelled by administrator.", now.toISOString(), jobId).run();

    await recordImportEvent(env, {
      eventType: "failed",
      jobId,
      requesterFingerprint: job.requester_fingerprint,
      targetHashFingerprint: job.target_hash_fingerprint,
      status: "failed",
      errorCode: "cancelled_by_admin",
      budgetMode: job.budget_mode,
      requestCount: Number(job.request_count || 0),
      retryCount: Number(job.retry_count || 0),
      durationSeconds: secondsBetween(job.created_at, now),
      createdAt: now.toISOString(),
    });
    return json({ ok: true, message: `Job ${jobId} cancelled` }, 200, cors);
  }

  if (action === "clear_cooldown") {
    const scope = cleanString(payload?.scope, 32);
    const keyFingerprint = cleanString(payload?.keyFingerprint || payload?.key_fingerprint, 128);
    if (!scope || !keyFingerprint) {
      return json({ error: { code: "bad_request", message: "scope and keyFingerprint are required." } }, 400, cors);
    }
    await env.DB.prepare("DELETE FROM cooldowns WHERE scope = ? AND key_fingerprint = ?").bind(scope, keyFingerprint).run();
    return json({ ok: true, message: `Cooldown cleared for ${scope}:${keyFingerprint}` }, 200, cors);
  }

  return json({ error: { code: "bad_request", message: `Unknown admin action: ${action}` } }, 400, cors);
}

function extractTelemetryCountry(request) {
  return (
    cleanTelemetryCountry(request.headers.get("x-zenith-client-country"))
    || cleanTelemetryCountry(request.headers.get("cf-ipcountry"))
  );
}

async function resolveCanonicalVisitorFingerprint(env, rawVisitorFingerprint) {
  const row = await env.DB.prepare(
    "SELECT canonical_visitor_fingerprint FROM usage_visitor_aliases WHERE raw_visitor_fingerprint = ? LIMIT 1",
  ).bind(rawVisitorFingerprint).first().catch(() => null);
  return row?.canonical_visitor_fingerprint || rawVisitorFingerprint;
}

async function linkAndMergeVisitorAlias(env, rawVisitorFingerprint, playerFingerprint, now) {
  if (!rawVisitorFingerprint || !playerFingerprint || rawVisitorFingerprint === playerFingerprint) {
    return;
  }
  const existingAlias = await env.DB.prepare(
    "SELECT canonical_visitor_fingerprint FROM usage_visitor_aliases WHERE raw_visitor_fingerprint = ? LIMIT 1",
  ).bind(rawVisitorFingerprint).first().catch(() => null);
  if (existingAlias?.canonical_visitor_fingerprint === playerFingerprint) {
    return;
  }

  await env.DB.prepare(`
    INSERT INTO usage_visitor_aliases (
      raw_visitor_fingerprint, canonical_visitor_fingerprint, linked_at
    ) VALUES (?, ?, ?)
    ON CONFLICT(raw_visitor_fingerprint) DO UPDATE SET
      canonical_visitor_fingerprint = excluded.canonical_visitor_fingerprint,
      linked_at = excluded.linked_at
  `).bind(rawVisitorFingerprint, playerFingerprint, now).run().catch(() => null);

  const oldVisitor = await env.DB.prepare(
    `SELECT first_seen_at, last_seen_at, total_events, total_pageviews, device_type, country
     FROM usage_visitors WHERE visitor_fingerprint = ? LIMIT 1`,
  ).bind(rawVisitorFingerprint).first().catch(() => null);
  if (!oldVisitor) {
    return;
  }

  await Promise.all([
    env.DB.prepare(
      "UPDATE usage_events SET visitor_fingerprint = ? WHERE visitor_fingerprint = ?",
    ).bind(playerFingerprint, rawVisitorFingerprint).run().catch(() => null),
    env.DB.prepare(`
      INSERT INTO usage_visitors (
        visitor_fingerprint, first_seen_at, last_seen_at, total_events, total_pageviews, device_type, country
      ) VALUES (?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT(visitor_fingerprint) DO UPDATE SET
        first_seen_at = CASE
          WHEN excluded.first_seen_at < usage_visitors.first_seen_at THEN excluded.first_seen_at
          ELSE usage_visitors.first_seen_at
        END,
        last_seen_at = CASE
          WHEN excluded.last_seen_at > usage_visitors.last_seen_at THEN excluded.last_seen_at
          ELSE usage_visitors.last_seen_at
        END,
        total_events = usage_visitors.total_events + excluded.total_events,
        total_pageviews = usage_visitors.total_pageviews + excluded.total_pageviews,
        device_type = CASE
          WHEN usage_visitors.device_type IS NULL OR usage_visitors.device_type = '' OR usage_visitors.device_type = 'unknown'
          THEN excluded.device_type
          ELSE usage_visitors.device_type
        END,
        country = CASE
          WHEN usage_visitors.country IS NULL OR usage_visitors.country = ''
          THEN excluded.country
          ELSE usage_visitors.country
        END
    `).bind(
      playerFingerprint,
      oldVisitor.first_seen_at || now,
      oldVisitor.last_seen_at || now,
      Number(oldVisitor.total_events || 0),
      Number(oldVisitor.total_pageviews || 0),
      oldVisitor.device_type || "unknown",
      oldVisitor.country || "",
    ).run().catch(() => null),
    env.DB.prepare(
      "DELETE FROM usage_visitors WHERE visitor_fingerprint = ?",
    ).bind(rawVisitorFingerprint).run().catch(() => null),
  ]);
}

async function handleUsagePing(request, env, cors) {
  if (!(await hasBearerSecret(request, env.USAGE_PING_SECRET))) {
    return json({ error: { code: "unauthorized", message: "Unauthorized." } }, 401, cors);
  }

  if (!isAllowedOrigin(request, env)) {
    return json({ error: { code: "origin_not_allowed", message: "Usage ping is not available from this origin." } }, 403, cors);
  }
  assertUsageBindings(env);

  const rateLimit = await checkUsagePingRateLimit(request, env, true);
  if (!rateLimit.ok) {
    return json(
      { error: { code: "rate_limited", message: "Usage ping rate limit reached." } },
      429,
      { ...cors, "retry-after": String(rateLimit.retryAfterSeconds) },
    );
  }

  const parsedBody = await readJsonBody(request);
  if (!parsedBody.ok) {
    return json({ error: { code: "bad_request", message: "Invalid usage ping." } }, 400, cors);
  }
  const payload = parsedBody.value;
  const visitorId = cleanString(payload.visitorId, 128);
  const sessionId = cleanString(payload.sessionId, 128);
  const path = normalizeUsagePath(payload.path);
  if (!visitorId || !sessionId || !path) {
    return json({ error: { code: "bad_request", message: "Invalid usage ping." } }, 400, cors);
  }

  const rawUserAgent = request.headers.get("user-agent") || "";
  const userAgentFamily = userAgentFamilyFrom(rawUserAgent);
  const timezone = cleanString(payload.timezone, 64);
  if (
    isLikelyBotUserAgent(rawUserAgent)
    || userAgentFamily === "other"
    || !isTrackableTelemetryPath(path)
    || isInvalidTelemetryTimezone(timezone)
  ) {
    return json({ ok: true, ignored: true }, 202, cors);
  }

  const eventType = ["pageview", "heartbeat"].includes(payload.eventType) ? payload.eventType : "pageview";
  const now = new Date().toISOString();
  const [visitorFingerprint, sessionFingerprint] = await Promise.all([
    fingerprint(visitorId, env.IMPORT_SIGNING_SECRET),
    fingerprint(`${visitorId}:${sessionId}`, env.IMPORT_SIGNING_SECRET),
  ]);

  let playerFingerprint = null;
  const characterDigest = cleanString(payload.characterDigest, 128);
  if (characterDigest) {
    playerFingerprint = await fingerprint(`char:${characterDigest}`, env.IMPORT_SIGNING_SECRET);
  }

  let effectiveVisitorFingerprint = playerFingerprint || visitorFingerprint;
  if (playerFingerprint) {
    await linkAndMergeVisitorAlias(env, visitorFingerprint, playerFingerprint, now);
  } else {
    effectiveVisitorFingerprint = await resolveCanonicalVisitorFingerprint(env, visitorFingerprint);
  }

  const resolvedCountry = extractTelemetryCountry(request);
  const resolvedDeviceType = normalizeDeviceType(payload.deviceType);

  const insertEvent = env.DB.prepare(`
    INSERT INTO usage_events (
      id, visitor_fingerprint, session_fingerprint, event_type, path,
      referrer_host, device_type, timezone, country, user_agent_family, created_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).bind(
    `use_${cryptoRandomId(24)}`,
    effectiveVisitorFingerprint,
    sessionFingerprint,
    eventType,
    path,
    normalizeReferrerHost(payload.referrer),
    resolvedDeviceType,
    timezone,
    resolvedCountry,
    userAgentFamily,
    now,
  ).run();

  const upsertVisitor = env.DB.prepare(`
    INSERT INTO usage_visitors (
      visitor_fingerprint, first_seen_at, last_seen_at, total_events, total_pageviews, device_type, country
    ) VALUES (?, ?, ?, 1, ?, ?, ?)
    ON CONFLICT(visitor_fingerprint) DO UPDATE SET
      last_seen_at = CASE
        WHEN excluded.last_seen_at > usage_visitors.last_seen_at THEN excluded.last_seen_at
        ELSE usage_visitors.last_seen_at
      END,
      total_events = usage_visitors.total_events + 1,
      total_pageviews = usage_visitors.total_pageviews + excluded.total_pageviews,
      device_type = CASE
        WHEN excluded.device_type IS NOT NULL AND excluded.device_type != '' AND excluded.device_type != 'unknown'
        THEN excluded.device_type
        ELSE usage_visitors.device_type
      END,
      country = CASE
        WHEN excluded.country IS NOT NULL AND excluded.country != ''
        THEN excluded.country
        ELSE usage_visitors.country
      END
  `).bind(
    effectiveVisitorFingerprint,
    now,
    now,
    eventType === "pageview" ? 1 : 0,
    resolvedDeviceType,
    resolvedCountry,
  ).run().catch(() => null);

  await Promise.all([insertEvent, upsertVisitor]);

  return json({ ok: true }, 202, cors);
}

async function handleSeasonalStats(eventId, request, env, cors) {
  if (!(await hasBearerSecret(request, env.USAGE_PING_SECRET))) {
    return json({ error: { code: "unauthorized", message: "Unauthorized." } }, 401, cors);
  }
  if (!isAllowedOrigin(request, env)) {
    return json({ error: { code: "origin_not_allowed", message: "Seasonal stats are not available from this origin." } }, 403, cors);
  }
  assertUsageBindings(env);

  const rateLimit = await checkUsagePingRateLimit(request, env, true);
  if (!rateLimit.ok) {
    return json(
      { error: { code: "rate_limited", message: "Rate limit reached." } },
      429,
      { ...cors, "retry-after": String(rateLimit.retryAfterSeconds) },
    );
  }

  const row = await env.DB.prepare(
    `SELECT total_unwraps, total_finishers FROM seasonal_event_stats WHERE event_id = ? LIMIT 1`,
  ).bind(eventId).first().catch(() => null);

  return json(
    {
      ok: true,
      eventId,
      totalUnwraps: Number(row?.total_unwraps ?? 0),
      totalFinishers: Number(row?.total_finishers ?? 0),
    },
    200,
    {
      ...cors,
      "cache-control": "public, max-age=30, s-maxage=60, stale-while-revalidate=60",
    },
  );
}

async function handleSeasonalClaim(eventId, request, env, cors) {
  if (!(await hasBearerSecret(request, env.USAGE_PING_SECRET))) {
    return json({ error: { code: "unauthorized", message: "Unauthorized." } }, 401, cors);
  }
  if (!isAllowedOrigin(request, env)) {
    return json({ error: { code: "origin_not_allowed", message: "Seasonal claims are not available from this origin." } }, 403, cors);
  }
  assertUsageBindings(env);

  const rateLimit = await checkUsagePingRateLimit(request, env, true);
  if (!rateLimit.ok) {
    return json(
      { error: { code: "rate_limited", message: "Rate limit reached." } },
      429,
      { ...cors, "retry-after": String(rateLimit.retryAfterSeconds) },
    );
  }

  const parsedBody = await readJsonBody(request);
  if (!parsedBody.ok) {
    return json({ error: { code: "bad_request", message: "Invalid seasonal payload." } }, 400, cors);
  }

  const payload = parsedBody.value;
  const visitorId = cleanString(payload.visitorId, 128);
  const action = payload.action === "finish" ? "finish" : "unwrap";
  const characterLabel = cleanString(payload.characterLabel, 40) || null;
  if (!visitorId) {
    return json({ error: { code: "bad_request", message: "Missing visitor identity." } }, 400, cors);
  }

  const now = new Date().toISOString();
  const visitorFingerprint = await fingerprint(visitorId, env.IMPORT_SIGNING_SECRET);

  if (action === "unwrap") {
    await env.DB.prepare(`
      INSERT INTO seasonal_event_stats (event_id, total_unwraps, total_finishers, updated_at)
      VALUES (?, 1, 0, ?)
      ON CONFLICT(event_id) DO UPDATE SET
        total_unwraps = seasonal_event_stats.total_unwraps + 1,
        updated_at = excluded.updated_at
    `).bind(eventId, now).run();

    const statsRow = await env.DB.prepare(
      `SELECT total_unwraps, total_finishers FROM seasonal_event_stats WHERE event_id = ? LIMIT 1`,
    ).bind(eventId).first().catch(() => null);

    return json(
      {
        ok: true,
        eventId,
        collectorNumber: null,
        totalUnwraps: Number(statsRow?.total_unwraps ?? 1),
        totalFinishers: Number(statsRow?.total_finishers ?? 0),
      },
      200,
      cors,
    );
  }

  // Idempotent sequential collector_number assignment per visitor fingerprint
  let existing = await env.DB.prepare(
    `SELECT collector_number FROM seasonal_event_claims WHERE event_id = ? AND visitor_fingerprint = ? LIMIT 1`,
  ).bind(eventId, visitorFingerprint).first().catch(() => null);

  let collectorNumber = existing?.collector_number ? Number(existing.collector_number) : null;

  if (!collectorNumber) {
    for (let attempt = 0; attempt < 3; attempt++) {
      try {
        await env.DB.prepare(`
          INSERT INTO seasonal_event_claims (
            event_id, visitor_fingerprint, collector_number, character_label, created_at
          )
          SELECT ?, ?, COALESCE(MAX(collector_number), 0) + 1, ?, ?
          FROM seasonal_event_claims
          WHERE event_id = ?
        `).bind(eventId, visitorFingerprint, characterLabel, now, eventId).run();
        break;
      } catch {
        // Retry if concurrent finisher raced for MAX(collector_number) + 1 or unique visitor
        existing = await env.DB.prepare(
          `SELECT collector_number FROM seasonal_event_claims WHERE event_id = ? AND visitor_fingerprint = ? LIMIT 1`,
        ).bind(eventId, visitorFingerprint).first().catch(() => null);
        if (existing?.collector_number) {
          collectorNumber = Number(existing.collector_number);
          break;
        }
      }
    }

    if (!collectorNumber) {
      const inserted = await env.DB.prepare(
        `SELECT collector_number FROM seasonal_event_claims WHERE event_id = ? AND visitor_fingerprint = ? LIMIT 1`,
      ).bind(eventId, visitorFingerprint).first().catch(() => null);
      collectorNumber = inserted?.collector_number ? Number(inserted.collector_number) : null;
    }

    await env.DB.prepare(`
      INSERT INTO seasonal_event_stats (event_id, total_unwraps, total_finishers, updated_at)
      VALUES (?, 1, COALESCE((SELECT COUNT(*) FROM seasonal_event_claims WHERE event_id = ?), 1), ?)
      ON CONFLICT(event_id) DO UPDATE SET
        total_finishers = COALESCE((SELECT COUNT(*) FROM seasonal_event_claims WHERE event_id = ?), seasonal_event_stats.total_finishers),
        updated_at = excluded.updated_at
    `).bind(eventId, eventId, now, eventId).run().catch(() => null);
  }

  const statsRow = await env.DB.prepare(
    `SELECT total_unwraps, total_finishers FROM seasonal_event_stats WHERE event_id = ? LIMIT 1`,
  ).bind(eventId).first().catch(() => null);

  return json(
    {
      ok: true,
      eventId,
      collectorNumber,
      totalUnwraps: Number(statsRow?.total_unwraps ?? 0),
      totalFinishers: Number(statsRow?.total_finishers ?? 0),
    },
    200,
    cors,
  );
}

async function handleUsageVitals(request, env, cors) {
  if (!(await hasBearerSecret(request, env.USAGE_PING_SECRET))) {
    return json({ error: { code: "unauthorized", message: "Unauthorized." } }, 401, cors);
  }

  if (!isAllowedOrigin(request, env)) {
    return json({ error: { code: "origin_not_allowed", message: "Usage vitals are not available from this origin." } }, 403, cors);
  }
  assertUsageBindings(env);

  const rateLimit = await checkUsageVitalsRateLimit(request, env, true);
  if (!rateLimit.ok) {
    return json(
      { error: { code: "rate_limited", message: "Usage vitals rate limit reached." } },
      429,
      { ...cors, "retry-after": String(rateLimit.retryAfterSeconds) },
    );
  }

  const parsedBody = await readJsonBody(request, { allowArray: true });
  if (!parsedBody.ok) {
    return json({ error: { code: "bad_request", message: "Invalid usage vitals event." } }, 400, cors);
  }
  const payload = parsedBody.value;
  const isArray = Array.isArray(payload);
  const items = isArray ? payload : (isPlainObject(payload) ? [payload] : []);
  if (!items.length || items.length > 50) {
    return json({ error: { code: "bad_request", message: "Invalid usage vitals event." } }, 400, cors);
  }

  const rawUserAgent = request.headers.get("user-agent") || "";
  if (isLikelyBotUserAgent(rawUserAgent)) {
    return json({ ok: true, ignored: true }, 202, cors);
  }
  const userAgentFamily = userAgentFamilyFrom(rawUserAgent);
  const now = new Date().toISOString();
  const statements = [];

  for (const item of items) {
    if (!item || typeof item !== "object") continue;
    const metricName = normalizeWebVitalMetricName(item.metricName || item.metric || item.name);
    const metricValue = normalizeWebVitalValue(item.value);
    const path = normalizeUsagePath(item.path);
    if (!metricName || metricValue === null || !path) {
      if (!isArray) {
        return json({ error: { code: "bad_request", message: "Invalid usage vitals event." } }, 400, cors);
      }
      continue;
    }
    if (!isTrackableTelemetryPath(path)) {
      continue;
    }

    statements.push(
      env.DB.prepare(`
        INSERT INTO web_vital_events (
          id, metric_name, metric_value, metric_rating, path,
          device_type, navigation_type, user_agent_family, created_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
      `).bind(
        `vit_${cryptoRandomId(24)}`,
        metricName,
        metricValue,
        normalizeWebVitalRating(item.rating),
        path,
        normalizeDeviceType(item.deviceType),
        normalizeNavigationType(item.navigationType),
        userAgentFamily,
        now,
      ),
    );
  }

  if (statements.length === 0) {
    if (items.every((it) => it && typeof it === "object" && normalizeUsagePath(it.path) && !isTrackableTelemetryPath(normalizeUsagePath(it.path)))) {
      return json({ ok: true, ignored: true }, 202, cors);
    }
    return json({ error: { code: "bad_request", message: "Invalid usage vitals event." } }, 400, cors);
  }

  if (typeof env.DB.batch === "function") {
    await env.DB.batch(statements);
  } else {
    for (const stmt of statements) {
      await stmt.run();
    }
  }

  return json({ ok: true }, 202, cors);
}

async function handleErrorReport(request, env, cors) {
  const secret = errorReportSecret(env);
  if (!(await hasBearerSecret(request, secret))) {
    return json({ error: { code: "unauthorized", message: "Unauthorized." } }, 401, cors);
  }

  if (!isAllowedOrigin(request, env)) {
    return json({ error: { code: "origin_not_allowed", message: "Error reporting is not available from this origin." } }, 403, cors);
  }
  assertUsageBindings(env);

  const rateLimit = await checkErrorReportRateLimit(request, env, true);
  if (!rateLimit.ok) {
    return json(
      { error: { code: "rate_limited", message: "Error report rate limit reached." } },
      429,
      { ...cors, "retry-after": String(rateLimit.retryAfterSeconds) },
    );
  }

  const parsedBody = await readJsonBody(request);
  if (!parsedBody.ok) {
    return json({ error: { code: "bad_request", message: "Invalid error report." } }, 400, cors);
  }
  const payload = parsedBody.value;
  const path = normalizeUsagePath(payload.path);
  if (!path) {
    return json({ error: { code: "bad_request", message: "Invalid error report." } }, 400, cors);
  }
  const rawUserAgent = request.headers.get("user-agent") || "";
  if (isLikelyBotUserAgent(rawUserAgent) || !isTrackableTelemetryPath(path)) {
    return json({ ok: true, ignored: true }, 202, cors);
  }

  const now = new Date().toISOString();
  await env.DB.prepare(`
    INSERT INTO app_error_events (
      id, source, event_type, path, digest, app_version,
      browser_class, user_agent_family, created_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).bind(
    `err_${cryptoRandomId(24)}`,
    normalizeErrorSource(payload.source),
    normalizeErrorEventType(payload.eventType),
    path,
    normalizeErrorDigest(payload.digest),
    cleanString(payload.appVersion, 64),
    normalizeBrowserClass(payload.browserClass),
    userAgentFamilyFrom(request.headers.get("user-agent") || ""),
    now,
  ).run();

  return json({ ok: true }, 202, cors);
}

async function importDemandSummary(env, now) {
  const fifteenAgo = new Date(now.getTime() - 15 * 60 * 1000).toISOString();
  const hourAgo = new Date(now.getTime() - 60 * 60 * 1000).toISOString();
  const dayAgo = new Date(now.getTime() - 24 * 60 * 60 * 1000).toISOString();
  const weekAgo = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000).toISOString();
  const row = await env.DB.prepare(`
    SELECT
      COUNT(CASE WHEN created_at >= ? THEN 1 ELSE NULL END) AS jobs_last_24h,
      COUNT(CASE WHEN created_at >= ? THEN 1 ELSE NULL END) AS jobs_last_7d,
      COUNT(DISTINCT CASE WHEN created_at >= ? THEN requester_fingerprint ELSE NULL END) AS active_import_users_15m,
      COUNT(DISTINCT CASE WHEN created_at >= ? THEN requester_fingerprint ELSE NULL END) AS active_import_users_1h,
      COUNT(DISTINCT CASE WHEN created_at >= ? THEN requester_fingerprint ELSE NULL END) AS unique_import_users_24h,
      COUNT(DISTINCT CASE WHEN created_at >= ? THEN requester_fingerprint ELSE NULL END) AS unique_import_users_7d,
      COUNT(DISTINCT requester_fingerprint) AS unique_import_users_all_time,
      COUNT(DISTINCT CASE WHEN created_at >= ? THEN target_hash_fingerprint ELSE NULL END) AS unique_characters_24h,
      COUNT(DISTINCT CASE WHEN created_at >= ? THEN target_hash_fingerprint ELSE NULL END) AS unique_characters_7d,
      COUNT(DISTINCT target_hash_fingerprint) AS unique_characters_all_time
    FROM import_jobs
  `).bind(dayAgo, weekAgo, fifteenAgo, hourAgo, dayAgo, weekAgo, dayAgo, weekAgo).first().catch(() => null);

  const eventHistory = await env.DB.prepare(`
    SELECT
      COUNT(CASE WHEN created_at >= ? AND event_type = 'queued' THEN 1 ELSE NULL END) AS jobs_last_24h,
      COUNT(CASE WHEN created_at >= ? AND event_type = 'queued' THEN 1 ELSE NULL END) AS jobs_last_7d,
      COUNT(DISTINCT CASE WHEN created_at >= ? AND requester_fingerprint != '' THEN requester_fingerprint ELSE NULL END) AS unique_import_users_24h,
      COUNT(DISTINCT CASE WHEN created_at >= ? AND requester_fingerprint != '' THEN requester_fingerprint ELSE NULL END) AS unique_import_users_7d,
      COUNT(DISTINCT CASE WHEN requester_fingerprint != '' THEN requester_fingerprint ELSE NULL END) AS unique_import_users_all_time,
      COUNT(DISTINCT CASE WHEN created_at >= ? AND target_hash_fingerprint != '' THEN target_hash_fingerprint ELSE NULL END) AS unique_characters_24h,
      COUNT(DISTINCT CASE WHEN created_at >= ? AND target_hash_fingerprint != '' THEN target_hash_fingerprint ELSE NULL END) AS unique_characters_7d,
      COUNT(DISTINCT CASE WHEN target_hash_fingerprint != '' THEN target_hash_fingerprint ELSE NULL END) AS unique_characters_all_time
    FROM import_events
  `).bind(dayAgo, weekAgo, dayAgo, weekAgo, dayAgo, weekAgo).first().catch(() => null);

  const hasEvents = Number(eventHistory?.jobs_last_24h || 0) > 0 ||
                    Number(eventHistory?.jobs_last_7d || 0) > 0 ||
                    Number(eventHistory?.unique_characters_all_time || 0) > 0;

  return {
    jobsLast24h: hasEvents ? Number(eventHistory?.jobs_last_24h || 0) : Number(row?.jobs_last_24h || 0),
    jobsLast7d: hasEvents ? Number(eventHistory?.jobs_last_7d || 0) : Number(row?.jobs_last_7d || 0),
    activeImportUsers15m: Number(row?.active_import_users_15m || 0),
    activeImportUsers1h: Number(row?.active_import_users_1h || 0),
    uniqueImportUsers24h: hasEvents ? Number(eventHistory?.unique_import_users_24h || 0) : Number(row?.unique_import_users_24h || 0),
    uniqueImportUsers7d: hasEvents ? Number(eventHistory?.unique_import_users_7d || 0) : Number(row?.unique_import_users_7d || 0),
    uniqueImportUsersAllTime: hasEvents ? Number(eventHistory?.unique_import_users_all_time || 0) : Number(row?.unique_import_users_all_time || 0),
    uniqueCharacters24h: hasEvents ? Number(eventHistory?.unique_characters_24h || 0) : Number(row?.unique_characters_24h || 0),
    uniqueCharacters7d: hasEvents ? Number(eventHistory?.unique_characters_7d || 0) : Number(row?.unique_characters_7d || 0),
    uniqueCharactersAllTime: hasEvents ? Number(eventHistory?.unique_characters_all_time || 0) : Number(row?.unique_characters_all_time || 0),
  };
}

async function countUsageVisitors(env, since = null, engagedOnly = false) {
  try {
    const conditions = [];
    const params = [];
    if (since) {
      conditions.push("last_seen_at >= ?");
      params.push(since);
    }
    if (engagedOnly) {
      conditions.push("(total_pageviews >= 2 OR total_events >= 2)");
    }
    const whereSql = conditions.length > 0 ? ` WHERE ${conditions.join(" AND ")}` : "";
    const stmt = params.length > 0
      ? env.DB.prepare(`SELECT COUNT(*) AS count FROM usage_visitors${whereSql}`).bind(...params)
      : env.DB.prepare(`SELECT COUNT(*) AS count FROM usage_visitors${whereSql}`);
    const result = await stmt.first();
    if (result) {
      const val = result.count ?? result["count(*)"] ?? result["COUNT(*)"] ?? Object.values(result)[0];
      if (val !== undefined && val !== null && !isNaN(Number(val))) {
        return Number(val);
      }
    }
  } catch {
    return null;
  }
  return null;
}

async function usageSummary(env, now) {
  const fifteenAgo = new Date(now.getTime() - 15 * 60 * 1000).toISOString();
  const hourAgo = new Date(now.getTime() - 60 * 60 * 1000).toISOString();
  const dayAgo = new Date(now.getTime() - 24 * 60 * 60 * 1000).toISOString();
  const weekAgo = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000).toISOString();
  const monthAgo = new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000).toISOString();

  const [
    visitors15m,
    visitors1h,
    visitors24h,
    visitors7d,
    visitors30d,
    visitorsAllTime,
    engaged15m,
    engaged1h,
    engaged24h,
    engaged7d,
    engaged30d,
    engagedAllTime,
  ] = await Promise.all([
    countUsageVisitors(env, fifteenAgo),
    countUsageVisitors(env, hourAgo),
    countUsageVisitors(env, dayAgo),
    countUsageVisitors(env, weekAgo),
    countUsageVisitors(env, monthAgo),
    countUsageVisitors(env, null),
    countUsageVisitors(env, fifteenAgo, true),
    countUsageVisitors(env, hourAgo, true),
    countUsageVisitors(env, dayAgo, true),
    countUsageVisitors(env, weekAgo, true),
    countUsageVisitors(env, monthAgo, true),
    countUsageVisitors(env, null, true),
  ]);
  const hasVisitorsRegistry = typeof visitors15m === "number" && typeof visitorsAllTime === "number";

  const overview = hasVisitorsRegistry
    ? await env.DB.prepare(`
        SELECT
          COUNT(CASE WHEN created_at >= ? THEN 1 ELSE NULL END) AS events_24h,
          COUNT(CASE WHEN event_type = 'pageview' AND created_at >= ? THEN 1 ELSE NULL END) AS pageviews_24h,
          COUNT(DISTINCT CASE WHEN created_at >= ? THEN session_fingerprint ELSE NULL END) AS sessions_24h,
          COUNT(DISTINCT CASE WHEN created_at >= ? THEN session_fingerprint ELSE NULL END) AS sessions_7d,
          COUNT(DISTINCT session_fingerprint) AS sessions_30d
        FROM usage_events
        WHERE created_at >= ?
      `).bind(dayAgo, dayAgo, dayAgo, weekAgo, monthAgo).first().catch(() => null)
    : await env.DB.prepare(`
        SELECT
          COUNT(CASE WHEN created_at >= ? THEN 1 ELSE NULL END) AS events_24h,
          COUNT(CASE WHEN event_type = 'pageview' AND created_at >= ? THEN 1 ELSE NULL END) AS pageviews_24h,
          COUNT(DISTINCT CASE WHEN created_at >= ? THEN visitor_fingerprint ELSE NULL END) AS active_users_15m,
          COUNT(DISTINCT CASE WHEN created_at >= ? THEN visitor_fingerprint ELSE NULL END) AS active_users_1h,
          COUNT(DISTINCT CASE WHEN created_at >= ? THEN visitor_fingerprint ELSE NULL END) AS unique_users_24h,
          COUNT(DISTINCT CASE WHEN created_at >= ? THEN visitor_fingerprint ELSE NULL END) AS unique_users_7d,
          COUNT(DISTINCT visitor_fingerprint) AS unique_users_30d,
          COUNT(DISTINCT CASE WHEN created_at >= ? THEN session_fingerprint ELSE NULL END) AS sessions_24h,
          COUNT(DISTINCT CASE WHEN created_at >= ? THEN session_fingerprint ELSE NULL END) AS sessions_7d,
          COUNT(DISTINCT session_fingerprint) AS sessions_30d
        FROM usage_events
        WHERE created_at >= ?
      `).bind(dayAgo, dayAgo, fifteenAgo, hourAgo, dayAgo, weekAgo, dayAgo, weekAgo, monthAgo).first().catch(() => null);

  const topPages = await env.DB.prepare(`
    SELECT path, COUNT(*) AS views, COUNT(DISTINCT visitor_fingerprint) AS users
    FROM usage_events
    WHERE event_type = 'pageview' AND created_at >= ?
    GROUP BY path
    ORDER BY views DESC
    LIMIT 12
  `).bind(monthAgo).all().catch(() => ({ results: [] }));

  const deviceRows = await env.DB.prepare(`
    SELECT device_type, COUNT(DISTINCT visitor_fingerprint) AS users
    FROM usage_events
    WHERE created_at >= ?
    GROUP BY device_type
    ORDER BY users DESC
  `).bind(monthAgo).all().catch(() => ({ results: [] }));

  const referrerRows = await env.DB.prepare(`
    SELECT referrer_host, COUNT(DISTINCT visitor_fingerprint) AS users
    FROM usage_events
    WHERE created_at >= ? AND referrer_host != ''
    GROUP BY referrer_host
    ORDER BY users DESC
    LIMIT 12
  `).bind(monthAgo).all().catch(() => ({ results: [] }));

  const countryRows = await env.DB.prepare(`
    SELECT country, COUNT(DISTINCT visitor_fingerprint) AS users, COUNT(*) AS events
    FROM usage_events
    WHERE created_at >= ? AND country != ''
    GROUP BY country
    ORDER BY users DESC, events DESC
    LIMIT 16
  `).bind(monthAgo).all().catch(() => ({ results: [] }));

  const browserRows = await env.DB.prepare(`
    SELECT user_agent_family, COUNT(DISTINCT visitor_fingerprint) AS users
    FROM usage_events
    WHERE created_at >= ?
    GROUP BY user_agent_family
    ORDER BY users DESC
    LIMIT 10
  `).bind(monthAgo).all().catch(() => ({ results: [] }));

  const timezoneRows = await env.DB.prepare(`
    SELECT timezone, COUNT(DISTINCT visitor_fingerprint) AS users
    FROM usage_events
    WHERE created_at >= ? AND timezone != ''
    GROUP BY timezone
    ORDER BY users DESC
    LIMIT 12
  `).bind(monthAgo).all().catch(() => ({ results: [] }));

  const dailyRows = await env.DB.prepare(`
    SELECT
      substr(created_at, 1, 10) AS day,
      COUNT(*) AS events,
      SUM(CASE WHEN event_type = 'pageview' THEN 1 ELSE 0 END) AS pageviews,
      COUNT(DISTINCT visitor_fingerprint) AS users,
      COUNT(DISTINCT session_fingerprint) AS sessions
    FROM usage_events
    WHERE created_at >= ?
    GROUP BY day
    ORDER BY day ASC
  `).bind(monthAgo).all().catch(() => ({ results: [] }));

  const hourlyRows = await env.DB.prepare(`
    SELECT
      substr(created_at, 1, 13) || ':00:00Z' AS hour,
      COUNT(*) AS events,
      SUM(CASE WHEN event_type = 'pageview' THEN 1 ELSE 0 END) AS pageviews,
      COUNT(DISTINCT visitor_fingerprint) AS users,
      COUNT(DISTINCT session_fingerprint) AS sessions
    FROM usage_events
    WHERE created_at >= ?
    GROUP BY hour
    ORDER BY hour ASC
  `).bind(dayAgo).all().catch(() => ({ results: [] }));

  const knownVisitorCounts = hasVisitorsRegistry
    ? {
        "15m": visitors15m,
        "1h": visitors1h,
        "24h": visitors24h,
        "7d": visitors7d,
        "30d": visitors30d,
        "all": visitorsAllTime,
      }
    : null;
  const knownEngagedCounts = hasVisitorsRegistry
    ? {
        "15m": engaged15m ?? 0,
        "1h": engaged1h ?? 0,
        "24h": engaged24h ?? 0,
        "7d": engaged7d ?? 0,
        "30d": engaged30d ?? 0,
        "all": engagedAllTime ?? 0,
      }
    : null;

  const timeframes = await Promise.all(
    ADMIN_TIMEFRAMES.map((frame) => {
      const known = hasVisitorsRegistry ? (knownVisitorCounts?.[frame.key] ?? undefined) : null;
      const knownEngaged = hasVisitorsRegistry ? (knownEngagedCounts?.[frame.key] ?? undefined) : null;
      return usageFrameSummary(env, now, frame, known, knownEngaged);
    }),
  );

  const pageviews24h = Number(overview?.pageviews_24h || 0);
  const sessions24h = Number(overview?.sessions_24h || 0);
  return {
    activeUsers15m: hasVisitorsRegistry ? (visitors15m ?? 0) : Number(overview?.active_users_15m || 0),
    activeUsers1h: hasVisitorsRegistry ? (visitors1h ?? 0) : Number(overview?.active_users_1h || 0),
    uniqueUsers24h: hasVisitorsRegistry ? (visitors24h ?? 0) : Number(overview?.unique_users_24h || 0),
    uniqueUsers7d: hasVisitorsRegistry ? (visitors7d ?? 0) : Number(overview?.unique_users_7d || 0),
    uniqueUsers30d: hasVisitorsRegistry ? (visitors30d ?? 0) : Number(overview?.unique_users_30d || 0),
    uniqueUsersAllTime: hasVisitorsRegistry
      ? (visitorsAllTime ?? 0)
      : Number(overview?.unique_users_all_time || timeframes.find((frame) => frame.key === "all")?.users || overview?.unique_users_30d || 0),
    engagedUsers15m: hasVisitorsRegistry ? (engaged15m ?? 0) : Number(overview?.active_users_15m || 0),
    engagedUsers1h: hasVisitorsRegistry ? (engaged1h ?? 0) : Number(overview?.active_users_1h || 0),
    engagedUsers24h: hasVisitorsRegistry ? (engaged24h ?? 0) : Number(overview?.unique_users_24h || 0),
    engagedUsers7d: hasVisitorsRegistry ? (engaged7d ?? 0) : Number(overview?.unique_users_7d || 0),
    engagedUsers30d: hasVisitorsRegistry ? (engaged30d ?? 0) : Number(overview?.unique_users_30d || 0),
    engagedUsersAllTime: hasVisitorsRegistry
      ? (engagedAllTime ?? 0)
      : Number(overview?.unique_users_all_time || timeframes.find((frame) => frame.key === "all")?.users || overview?.unique_users_30d || 0),
    sessions24h,
    sessions7d: Number(overview?.sessions_7d || 0),
    sessions30d: Number(overview?.sessions_30d || 0),
    events24h: Number(overview?.events_24h || 0),
    pageviews24h,
    pageviewsPerSession24h: sessions24h ? roundMetric(pageviews24h / sessions24h) : 0,
    timeframes,
    daily: (dailyRows.results || []).map((row) => ({
      day: row.day,
      events: Number(row.events || 0),
      pageviews: Number(row.pageviews || 0),
      users: Number(row.users || 0),
      sessions: Number(row.sessions || 0),
    })),
    hourly: (hourlyRows.results || []).map((row) => ({
      hour: row.hour,
      events: Number(row.events || 0),
      pageviews: Number(row.pageviews || 0),
      users: Number(row.users || 0),
      sessions: Number(row.sessions || 0),
    })),
    topPages: (topPages.results || []).map((row) => ({
      path: cleanString(row.path, 120),
      views: Number(row.views || 0),
      users: Number(row.users || 0),
    })),
    devices: (deviceRows.results || []).map((row) => ({
      type: cleanString(row.device_type || "unknown", 24),
      users: Number(row.users || 0),
    })),
    referrers: (referrerRows.results || []).map((row) => ({
      host: cleanString(row.referrer_host, 120),
      users: Number(row.users || 0),
    })),
    countries: (countryRows.results || []).map((row) => ({
      country: cleanString(row.country || "unknown", 8),
      users: Number(row.users || 0),
      events: Number(row.events || 0),
    })),
    browsers: (browserRows.results || []).map((row) => ({
      family: cleanString(row.user_agent_family || "unknown", 32),
      users: Number(row.users || 0),
    })),
    timezones: (timezoneRows.results || []).map((row) => ({
      timezone: cleanString(row.timezone || "unknown", 64),
      users: Number(row.users || 0),
    })),
  };
}

async function usageFrameSummary(env, now, frame, knownVisitorCount = undefined, knownEngagedCount = undefined) {
  const since = frame.ms === null ? null : new Date(now.getTime() - frame.ms).toISOString();
  const visitorCount = knownVisitorCount !== undefined ? knownVisitorCount : await countUsageVisitors(env, since);
  const engagedCount = knownEngagedCount !== undefined ? knownEngagedCount : (visitorCount !== null ? await countUsageVisitors(env, since, true) : null);

  let result;
  if (visitorCount !== null) {
    const row = since
      ? env.DB.prepare(`
          SELECT
            COUNT(*) AS events,
            SUM(CASE WHEN event_type = 'pageview' THEN 1 ELSE 0 END) AS pageviews,
            SUM(CASE WHEN event_type = 'heartbeat' THEN 1 ELSE 0 END) AS heartbeats,
            COUNT(DISTINCT session_fingerprint) AS sessions
          FROM usage_events
          WHERE created_at >= ?
        `).bind(since)
      : env.DB.prepare(`
          SELECT
            COUNT(*) AS events,
            SUM(CASE WHEN event_type = 'pageview' THEN 1 ELSE 0 END) AS pageviews,
            SUM(CASE WHEN event_type = 'heartbeat' THEN 1 ELSE 0 END) AS heartbeats,
            COUNT(DISTINCT session_fingerprint) AS sessions
          FROM usage_events
        `);
    result = await row.first().catch(() => null);
  } else {
    const row = since
      ? env.DB.prepare(`
          SELECT
            COUNT(*) AS events,
            SUM(CASE WHEN event_type = 'pageview' THEN 1 ELSE 0 END) AS pageviews,
            SUM(CASE WHEN event_type = 'heartbeat' THEN 1 ELSE 0 END) AS heartbeats,
            COUNT(DISTINCT visitor_fingerprint) AS users,
            COUNT(DISTINCT session_fingerprint) AS sessions
          FROM usage_events
          WHERE created_at >= ?
        `).bind(since)
      : env.DB.prepare(`
          SELECT
            COUNT(*) AS events,
            SUM(CASE WHEN event_type = 'pageview' THEN 1 ELSE 0 END) AS pageviews,
            SUM(CASE WHEN event_type = 'heartbeat' THEN 1 ELSE 0 END) AS heartbeats,
            COUNT(DISTINCT visitor_fingerprint) AS users,
            COUNT(DISTINCT session_fingerprint) AS sessions
          FROM usage_events
        `);
    result = await row.first().catch(() => null);
  }

  const pageviews = Number(result?.pageviews || 0);
  const sessions = Number(result?.sessions || 0);
  return {
    key: frame.key,
    label: frame.label,
    events: Number(result?.events || 0),
    pageviews,
    heartbeats: Number(result?.heartbeats || 0),
    users: visitorCount !== null ? visitorCount : Number(result?.users || 0),
    engagedUsers: engagedCount !== null ? engagedCount : Number(result?.users || 0),
    sessions,
    pageviewsPerSession: sessions ? roundMetric(pageviews / sessions) : 0,
  };
}

async function webVitalsSummary(env, now) {
  const empty = {
    events24h: 0,
    events7d: 0,
    events30d: 0,
    poor24h: 0,
    poor30d: 0,
    poorRate30d: 0,
    metrics: [],
    topPaths: [],
    devices: [],
  };
  const dayAgo = new Date(now.getTime() - 24 * 60 * 60 * 1000).toISOString();
  const weekAgo = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000).toISOString();
  const monthAgo = new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000).toISOString();

  const overview = await env.DB.prepare(`
    SELECT
      COUNT(CASE WHEN created_at >= ? THEN 1 ELSE NULL END) AS events_24h,
      COUNT(CASE WHEN created_at >= ? THEN 1 ELSE NULL END) AS events_7d,
      COUNT(*) AS events_30d,
      SUM(CASE WHEN metric_rating = 'poor' AND created_at >= ? THEN 1 ELSE 0 END) AS poor_24h,
      SUM(CASE WHEN metric_rating = 'poor' THEN 1 ELSE 0 END) AS poor_30d
    FROM web_vital_events
    WHERE created_at >= ?
  `).bind(dayAgo, weekAgo, dayAgo, monthAgo).first().catch(() => null);

  if (!overview) return empty;

  const metricRows = await env.DB.prepare(`
    SELECT
      metric_name,
      COUNT(*) AS events,
      SUM(CASE WHEN metric_rating = 'poor' THEN 1 ELSE 0 END) AS poor,
      AVG(metric_value) AS avg_value,
      MAX(metric_value) AS max_value
    FROM web_vital_events
    WHERE created_at >= ?
    GROUP BY metric_name
    ORDER BY metric_name ASC
  `).bind(monthAgo).all().catch(() => ({ results: [] }));

  const p75Rows = await env.DB.prepare(`
    SELECT metric_name, metric_value
    FROM web_vital_events
    WHERE created_at >= ?
    ORDER BY created_at DESC
    LIMIT 10000
  `).bind(monthAgo).all().catch(() => ({ results: [] }));

  const p75ByMetric = new Map();
  for (const row of p75Rows.results || []) {
    const key = cleanString(row.metric_name, 12);
    const value = Number(row.metric_value);
    if (!key || !Number.isFinite(value)) continue;
    const values = p75ByMetric.get(key) || [];
    values.push(value);
    p75ByMetric.set(key, values);
  }

  const topPaths = await env.DB.prepare(`
    SELECT
      path,
      metric_name,
      COUNT(*) AS events,
      SUM(CASE WHEN metric_rating = 'poor' THEN 1 ELSE 0 END) AS poor
    FROM web_vital_events
    WHERE created_at >= ?
    GROUP BY path, metric_name
    ORDER BY poor DESC, events DESC
    LIMIT 10
  `).bind(monthAgo).all().catch(() => ({ results: [] }));

  const deviceRows = await env.DB.prepare(`
    SELECT
      device_type,
      COUNT(*) AS events,
      SUM(CASE WHEN metric_rating = 'poor' THEN 1 ELSE 0 END) AS poor
    FROM web_vital_events
    WHERE created_at >= ?
    GROUP BY device_type
    ORDER BY poor DESC, events DESC
  `).bind(monthAgo).all().catch(() => ({ results: [] }));

  const events30d = Number(overview.events_30d || 0);
  const poor30d = Number(overview.poor_30d || 0);
  return {
    events24h: Number(overview.events_24h || 0),
    events7d: Number(overview.events_7d || 0),
    events30d,
    poor24h: Number(overview.poor_24h || 0),
    poor30d,
    poorRate30d: percentage(poor30d, events30d),
    metrics: (metricRows.results || []).map((row) => {
      const name = cleanString(row.metric_name, 12);
      const events = Number(row.events || 0);
      const poor = Number(row.poor || 0);
      return {
        name,
        events,
        poor,
        poorRate: percentage(poor, events),
        avgValue: roundWebVitalMetric(row.avg_value),
        p75Value: percentile75(p75ByMetric.get(name) || []),
        maxValue: roundWebVitalMetric(row.max_value),
      };
    }),
    topPaths: (topPaths.results || []).map((row) => {
      const events = Number(row.events || 0);
      const poor = Number(row.poor || 0);
      return {
        path: cleanString(row.path, 120),
        metricName: cleanString(row.metric_name, 12),
        events,
        poor,
        poorRate: percentage(poor, events),
      };
    }),
    devices: (deviceRows.results || []).map((row) => {
      const events = Number(row.events || 0);
      const poor = Number(row.poor || 0);
      return {
        type: cleanString(row.device_type || "unknown", 24),
        events,
        poor,
        poorRate: percentage(poor, events),
      };
    }),
  };
}

async function appErrorSummary(env, now) {
  const empty = {
    events24h: 0,
    events7d: 0,
    events30d: 0,
    uniqueDigests24h: 0,
    topPaths: [],
    topDigests: [],
    browsers: [],
    recentEvents: [],
  };
  const dayAgo = new Date(now.getTime() - 24 * 60 * 60 * 1000).toISOString();
  const weekAgo = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000).toISOString();
  const monthAgo = new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000).toISOString();

  const overview = await env.DB.prepare(`
    SELECT
      COUNT(CASE WHEN created_at >= ? THEN 1 ELSE NULL END) AS events_24h,
      COUNT(CASE WHEN created_at >= ? THEN 1 ELSE NULL END) AS events_7d,
      COUNT(*) AS events_30d,
      COUNT(DISTINCT CASE WHEN created_at >= ? AND digest != '' THEN digest ELSE NULL END) AS unique_digests_24h
    FROM app_error_events
    WHERE created_at >= ?
  `).bind(dayAgo, weekAgo, dayAgo, monthAgo).first().catch(() => null);

  if (!overview) return empty;

  const topPaths = await env.DB.prepare(`
    SELECT path, COUNT(*) AS events, COUNT(DISTINCT digest) AS digests
    FROM app_error_events
    WHERE created_at >= ?
    GROUP BY path
    ORDER BY events DESC
    LIMIT 10
  `).bind(monthAgo).all().catch(() => ({ results: [] }));

  const topDigests = await env.DB.prepare(`
    SELECT digest, COUNT(*) AS events, COUNT(DISTINCT path) AS paths, MAX(created_at) AS last_seen_at
    FROM app_error_events
    WHERE created_at >= ? AND digest != ''
    GROUP BY digest
    ORDER BY events DESC
    LIMIT 10
  `).bind(monthAgo).all().catch(() => ({ results: [] }));

  const browserRows = await env.DB.prepare(`
    SELECT browser_class, COUNT(*) AS events
    FROM app_error_events
    WHERE created_at >= ?
    GROUP BY browser_class
    ORDER BY events DESC
    LIMIT 8
  `).bind(monthAgo).all().catch(() => ({ results: [] }));

  const recentRows = await env.DB.prepare(`
    SELECT event_type, path, digest, app_version, browser_class, created_at
    FROM app_error_events
    ORDER BY created_at DESC
    LIMIT 10
  `).all().catch(() => ({ results: [] }));

  return {
    events24h: Number(overview.events_24h || 0),
    events7d: Number(overview.events_7d || 0),
    events30d: Number(overview.events_30d || 0),
    uniqueDigests24h: Number(overview.unique_digests_24h || 0),
    topPaths: (topPaths.results || []).map((row) => ({
      path: cleanString(row.path, 120),
      events: Number(row.events || 0),
      digests: Number(row.digests || 0),
    })),
    topDigests: (topDigests.results || []).map((row) => ({
      digest: cleanString(row.digest, 128),
      events: Number(row.events || 0),
      paths: Number(row.paths || 0),
      lastSeenAt: cleanIso(row.last_seen_at),
    })),
    browsers: (browserRows.results || []).map((row) => ({
      family: cleanString(row.browser_class || "unknown", 24),
      events: Number(row.events || 0),
    })),
    recentEvents: (recentRows.results || []).map((row) => ({
      eventType: cleanString(row.event_type || "unknown", 32),
      path: cleanString(row.path, 120),
      digest: cleanString(row.digest, 128),
      appVersion: cleanString(row.app_version, 64),
      browserClass: cleanString(row.browser_class || "unknown", 24),
      createdAt: cleanIso(row.created_at),
    })),
  };
}

async function importAnalyticsSummary(env, now) {
  const monthAgo = new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000).toISOString();
  const timeframes = await Promise.all(ADMIN_TIMEFRAMES.map((frame) => importFrameSummary(env, now, frame)));
  const dailyRows = await env.DB.prepare(`
    SELECT
      substr(created_at, 1, 10) AS day,
      COUNT(*) AS events,
      SUM(CASE WHEN event_type IN ('queued', 'cooldown', 'queue_busy', 'turnstile_failed') THEN 1 ELSE 0 END) AS attempts,
      SUM(CASE WHEN event_type = 'complete' THEN 1 ELSE 0 END) AS completed,
      SUM(CASE WHEN event_type = 'failed' THEN 1 ELSE 0 END) AS failed,
      SUM(CASE WHEN event_type = 'waiting_for_budget' THEN 1 ELSE 0 END) AS waiting_for_budget,
      SUM(CASE WHEN error_code = 'rate_limited' THEN 1 ELSE 0 END) AS rate_limited,
      COUNT(DISTINCT requester_fingerprint) AS users,
      COUNT(DISTINCT target_hash_fingerprint) AS characters,
      AVG(CASE WHEN event_type = 'complete' THEN duration_seconds ELSE NULL END) AS avg_duration_seconds
    FROM import_events
    WHERE created_at >= ?
    GROUP BY day
    ORDER BY day ASC
  `).bind(monthAgo).all().catch(() => ({ results: [] }));
  const hourlyRows = await env.DB.prepare(`
    SELECT
      substr(created_at, 1, 13) || ':00:00Z' AS hour,
      COUNT(*) AS events,
      SUM(CASE WHEN event_type IN ('queued', 'cooldown', 'queue_busy', 'turnstile_failed') THEN 1 ELSE 0 END) AS attempts,
      SUM(CASE WHEN event_type = 'complete' THEN 1 ELSE 0 END) AS completed,
      SUM(CASE WHEN event_type = 'failed' THEN 1 ELSE 0 END) AS failed,
      SUM(CASE WHEN event_type = 'waiting_for_budget' THEN 1 ELSE 0 END) AS waiting_for_budget,
      SUM(CASE WHEN error_code = 'rate_limited' THEN 1 ELSE 0 END) AS rate_limited,
      COUNT(DISTINCT requester_fingerprint) AS users
    FROM import_events
    WHERE created_at >= ?
    GROUP BY hour
    ORDER BY hour ASC
  `).bind(new Date(now.getTime() - 24 * 60 * 60 * 1000).toISOString()).all().catch(() => ({ results: [] }));
  const errorRows = await env.DB.prepare(`
    SELECT error_code, COUNT(*) AS count
    FROM import_events
    WHERE created_at >= ? AND error_code != ''
    GROUP BY error_code
    ORDER BY count DESC
    LIMIT 12
  `).bind(monthAgo).all().catch(() => ({ results: [] }));
  const budgetRows = await env.DB.prepare(`
    SELECT budget_mode, COUNT(*) AS events
    FROM import_events
    WHERE created_at >= ?
    GROUP BY budget_mode
    ORDER BY events DESC
  `).bind(monthAgo).all().catch(() => ({ results: [] }));
  const busiestTargets = await env.DB.prepare(`
    SELECT target_hash_fingerprint, COUNT(*) AS events, COUNT(DISTINCT requester_fingerprint) AS users
    FROM import_events
    WHERE created_at >= ? AND target_hash_fingerprint != ''
    GROUP BY target_hash_fingerprint
    ORDER BY events DESC
    LIMIT 8
  `).bind(monthAgo).all().catch(() => ({ results: [] }));
  const recentEvents = await env.DB.prepare(`
    SELECT event_type, status, error_code, budget_mode, request_count, retry_count, duration_seconds, created_at
    FROM import_events
    ORDER BY created_at DESC
    LIMIT 20
  `).all().catch(() => ({ results: [] }));

  return {
    timeframes,
    daily: (dailyRows.results || []).map((row) => ({
      day: row.day,
      events: Number(row.events || 0),
      attempts: Number(row.attempts || 0),
      completed: Number(row.completed || 0),
      failed: Number(row.failed || 0),
      waitingForBudget: Number(row.waiting_for_budget || 0),
      rateLimited: Number(row.rate_limited || 0),
      users: Number(row.users || 0),
      characters: Number(row.characters || 0),
      avgDurationSeconds: roundMetric(row.avg_duration_seconds),
    })),
    hourly: (hourlyRows.results || []).map((row) => ({
      hour: row.hour,
      events: Number(row.events || 0),
      attempts: Number(row.attempts || 0),
      completed: Number(row.completed || 0),
      failed: Number(row.failed || 0),
      waitingForBudget: Number(row.waiting_for_budget || 0),
      rateLimited: Number(row.rate_limited || 0),
      users: Number(row.users || 0),
    })),
    errors: (errorRows.results || []).map((row) => ({
      code: cleanString(row.error_code || "unknown", 64),
      count: Number(row.count || 0),
    })),
    budgets: (budgetRows.results || []).map((row) => ({
      mode: cleanString(row.budget_mode || "unknown", 32),
      events: Number(row.events || 0),
    })),
    busiestTargets: (busiestTargets.results || []).map((row) => ({
      fingerprintTail: cleanString(row.target_hash_fingerprint || "", 80).slice(-10),
      events: Number(row.events || 0),
      users: Number(row.users || 0),
    })),
    recentEvents: (recentEvents.results || []).map((row) => ({
      eventType: cleanString(row.event_type || "unknown", 32),
      status: cleanString(row.status || "", 32),
      errorCode: cleanString(row.error_code || "", 64),
      budgetMode: cleanString(row.budget_mode || "unknown", 32),
      requestCount: Number(row.request_count || 0),
      retryCount: Number(row.retry_count || 0),
      durationSeconds: roundMetric(row.duration_seconds),
      createdAt: cleanIso(row.created_at),
    })),
  };
}

async function importFrameSummary(env, now, frame) {
  const since = frame.ms === null ? null : new Date(now.getTime() - frame.ms).toISOString();
  const where = since ? "WHERE created_at >= ?" : "";
  const statement = env.DB.prepare(`
    SELECT
      COUNT(*) AS events,
      SUM(CASE WHEN event_type IN ('queued', 'cooldown', 'queue_busy', 'turnstile_failed') THEN 1 ELSE 0 END) AS attempts,
      SUM(CASE WHEN event_type = 'queued' THEN 1 ELSE 0 END) AS queued,
      SUM(CASE WHEN event_type = 'complete' THEN 1 ELSE 0 END) AS completed,
      SUM(CASE WHEN event_type = 'failed' THEN 1 ELSE 0 END) AS failed,
      SUM(CASE WHEN event_type = 'expired' THEN 1 ELSE 0 END) AS expired,
      SUM(CASE WHEN event_type = 'waiting_for_budget' THEN 1 ELSE 0 END) AS waiting_for_budget,
      SUM(CASE WHEN event_type = 'queue_busy' THEN 1 ELSE 0 END) AS queue_busy,
      SUM(CASE WHEN event_type = 'cooldown' THEN 1 ELSE 0 END) AS cooldown,
      SUM(CASE WHEN event_type = 'turnstile_failed' THEN 1 ELSE 0 END) AS turnstile_failed,
      SUM(CASE WHEN error_code = 'rate_limited' THEN 1 ELSE 0 END) AS rate_limited,
      COUNT(DISTINCT requester_fingerprint) AS users,
      COUNT(DISTINCT target_hash_fingerprint) AS characters,
      AVG(CASE WHEN event_type = 'complete' THEN duration_seconds ELSE NULL END) AS avg_duration_seconds,
      MAX(CASE WHEN event_type = 'complete' THEN duration_seconds ELSE NULL END) AS max_duration_seconds,
      AVG(CASE WHEN event_type = 'complete' THEN request_count ELSE NULL END) AS avg_request_count,
      AVG(CASE WHEN event_type = 'complete' THEN retry_count ELSE NULL END) AS avg_retry_count
    FROM import_events
    ${where}
  `);
  const row = since ? await statement.bind(since).first().catch(() => null) : await statement.first().catch(() => null);
  const attempts = Number(row?.attempts || 0);
  const completed = Number(row?.completed || 0);
  const failed = Number(row?.failed || 0);
  return {
    key: frame.key,
    label: frame.label,
    events: Number(row?.events || 0),
    attempts,
    queued: Number(row?.queued || 0),
    completed,
    failed,
    expired: Number(row?.expired || 0),
    waitingForBudget: Number(row?.waiting_for_budget || 0),
    queueBusy: Number(row?.queue_busy || 0),
    cooldown: Number(row?.cooldown || 0),
    turnstileFailed: Number(row?.turnstile_failed || 0),
    rateLimited: Number(row?.rate_limited || 0),
    users: Number(row?.users || 0),
    characters: Number(row?.characters || 0),
    avgDurationSeconds: roundMetric(row?.avg_duration_seconds),
    maxDurationSeconds: roundMetric(row?.max_duration_seconds),
    avgRequestCount: roundMetric(row?.avg_request_count),
    avgRetryCount: roundMetric(row?.avg_retry_count),
    completionRate: percentage(completed, attempts),
    failureRate: percentage(failed, attempts),
  };
}

async function countJobsSince(env, createdAfter) {
  const row = await env.DB.prepare(`
    SELECT COUNT(*) AS count
    FROM import_jobs
    WHERE created_at >= ?
  `).bind(createdAfter).first();
  return Number(row?.count || 0);
}

async function queuePressure(env, now) {
  const row = await env.DB.prepare(`
    SELECT
      MIN(CASE WHEN status = 'queued' THEN created_at ELSE NULL END) AS oldest_queued_at,
      MIN(CASE WHEN status IN ('running', 'waiting_for_budget') THEN updated_at ELSE NULL END) AS oldest_running_at
    FROM import_jobs
    WHERE expires_at > ?
  `).bind(now.toISOString()).first();

  return {
    oldestQueuedSeconds: secondsSince(row?.oldest_queued_at, now),
    oldestRunningSeconds: secondsSince(row?.oldest_running_at, now),
  };
}

async function handleScraperStatus(request, env, cors) {
  if (!(await hasBearerSecret(request, env.SCRAPER_COORDINATOR_SECRET))) {
    return json({ error: { code: "unauthorized", message: "Unauthorized." } }, 401, cors);
  }

  const parsedBody = await readJsonBody(request);
  if (!parsedBody.ok) {
    return json({ error: { code: "bad_request", message: "Invalid scraper status payload." } }, 400, cors);
  }
  const payload = parsedBody.value;
  const status = cleanString(payload.status, 24);
  const source = cleanString(payload.source, 80);
  const runId = cleanString(payload.runId, 80);
  const now = new Date();

  if (!["started", "finished", "failed"].includes(status) || !source || !runId) {
    return json({ error: { code: "bad_request", message: "Invalid scraper status payload." } }, 400, cors);
  }

  const previous = status === "started"
    ? null
    : safeParseJson(await env.ZENITH_COORDINATOR.get(coordinatorKey(source)));
  const startedAt = cleanIso(payload.startedAt) || cleanIso(previous?.startedAt) || now.toISOString();
  const finishedAt = status === "started"
    ? ""
    : cleanIso(payload.finishedAt) || now.toISOString();

  const record = {
    active: status === "started",
    status,
    source,
    runId,
    startedAt,
    ...(finishedAt ? { finishedAt } : {}),
    lastSeenAt: now.toISOString(),
    expiresAt: new Date(now.getTime() + COORDINATOR_TTL_SECONDS * 1000).toISOString(),
  };

  await env.ZENITH_COORDINATOR.put(coordinatorKey(source), JSON.stringify(record), {
    expirationTtl: COORDINATOR_TTL_SECONDS,
  });

  return json({ ok: true, state: record.active ? "active" : "idle" }, 200, cors);
}

async function recordImportEvent(env, event) {
  if (!env.DB) return;
  try {
    await env.DB.prepare(`
      INSERT INTO import_events (
        id, event_type, job_id, requester_fingerprint, target_hash_fingerprint,
        status, error_code, budget_mode, request_count, retry_count, duration_seconds, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).bind(
      `iev_${cryptoRandomId(24)}`,
      cleanString(event.eventType || "unknown", 32),
      cleanString(event.jobId || "", 80),
      cleanString(event.requesterFingerprint || "", 128),
      cleanString(event.targetHashFingerprint || "", 128),
      cleanString(event.status || "", 32),
      cleanString(event.errorCode || "", 64),
      cleanString(event.budgetMode || "unknown", 32),
      Math.max(0, Math.round(Number(event.requestCount || 0))),
      Math.max(0, Math.round(Number(event.retryCount || 0))),
      Number.isFinite(Number(event.durationSeconds)) ? Math.max(0, Number(event.durationSeconds)) : null,
      cleanIso(event.createdAt) || new Date().toISOString(),
    ).run();
  } catch {
    // Analytics must never block profile imports.
  }
}

async function handleStartImport(request, env, cors, ctx = {}) {
  if (!isAllowedOrigin(request, env)) {
    return json({ error: { code: "origin_not_allowed", message: "Profile imports are not available from this origin." } }, 403, cors);
  }

  assertBindings(env);
  assertImportSecrets(env);

  const parsedBody = await readJsonBody(request);
  if (!parsedBody.ok) {
    return json({ error: { code: "bad_request", message: "Profile import request must be valid JSON." } }, 400, cors);
  }
  const payload = parsedBody.value;
  const characterHash = cleanString(payload.characterHash, 100);
  if (!HASH_PATTERN.test(characterHash)) {
    return json({ error: { code: "invalid_hash", message: "Paste only the character hashed ID." } }, 400, cors);
  }

  const now = new Date();
  const isTrusted = await isTrustedProxyRequest(request, env);
  const requesterFingerprint = await fingerprint(requesterKey(request, isTrusted), env.IMPORT_SIGNING_SECRET);
  const hashFingerprint = await fingerprint(characterHash, env.IMPORT_SIGNING_SECRET);

  const forceRefresh = payload.forceRefresh === true;
  const includeVisibleAlts = payload.includeVisibleAlts !== false;
  const includeMuseum = payload.includeMuseum !== false;
  const knownMuseums = sanitizeKnownMuseums(payload.knownMuseums);

  const jobOptionsCoverRequest = (rawOptions) => {
    const parsed = safeParseJson(rawOptions) || {};
    if (includeVisibleAlts && parsed.includeVisibleAlts === false) return false;
    if (includeMuseum && parsed.includeMuseum === false) return false;
    return true;
  };

  const cachedResultSatisfiesRequest = (parsedResult) => {
    if (!parsedResult || !Array.isArray(parsedResult.characters) || !parsedResult.characters.length) return false;
    return parsedResult.characters.every((entry) => {
      const m = entry?.draft?.museum;
      if (!m || m.status !== "unchanged") return true;
      const tail = cleanString(m.sourceHashTail, 12).toLowerCase();
      const known = tail ? knownMuseums[tail] : null;
      return Boolean(
        known &&
        m.endpointUpdatedAt &&
        known.endpointUpdatedAt === m.endpointUpdatedAt &&
        Number(known.total) === Number(m.pagination?.total) &&
        Number(known.lastPage) === Number(m.pagination?.lastPage),
      );
    });
  };

  if (env.TURNSTILE_SECRET_KEY) {
    const turnstileResult = await verifyTurnstile(env, payload.turnstileToken, request);
    if (!turnstileResult.ok) {
      await recordImportEvent(env, {
        eventType: "turnstile_failed",
        requesterFingerprint,
        targetHashFingerprint: hashFingerprint,
        status: "blocked",
        errorCode: "turnstile_failed",
        createdAt: now.toISOString(),
      });
      return json({ error: { code: "turnstile_failed", message: "Quick check failed. Try again." } }, 403, cors);
    }
  }

  const expiresAt = new Date(now.getTime() + JOB_TTL_MS).toISOString();

  // Edge D1 Completed Job Cache: reuse fresh completed scrapes (default: 30 mins TTL) unless forceRefresh is set
  if (!forceRefresh) {
    const cacheTtlMs = readPositiveInt(env.IMPORT_CACHE_TTL_MS, 30 * 60 * 1000);
    const cacheThreshold = new Date(now.getTime() - cacheTtlMs).toISOString();

    const cachedRows = await env.DB.prepare(`
      SELECT id, status, result_json, request_count, requested_options_json, created_at, updated_at, expires_at
      FROM import_jobs
      WHERE target_hash_fingerprint = ?
        AND status = 'complete'
        AND updated_at >= ?
        AND expires_at > ?
      ORDER BY updated_at DESC
      LIMIT 10
    `).bind(hashFingerprint, cacheThreshold, now.toISOString()).all();

    const cachedJob = (cachedRows?.results || []).find((row) => {
      if (!row || !row.result_json || !jobOptionsCoverRequest(row.requested_options_json)) return false;
      const parsed = safeParseJson(row.result_json);
      return cachedResultSatisfiesRequest(parsed);
    });

    if (cachedJob && cachedJob.result_json) {
      const parsedResult = safeParseJson(cachedJob.result_json);
      if (parsedResult && Array.isArray(parsedResult.characters) && parsedResult.characters.length > 0) {
        await recordImportEvent(env, {
          eventType: "cache_hit",
          jobId: cachedJob.id,
          requesterFingerprint,
          targetHashFingerprint: hashFingerprint,
          status: "complete",
          createdAt: now.toISOString(),
        });

        const cacheAgeSeconds = Math.max(0, Math.round((now.getTime() - new Date(cachedJob.updated_at).getTime()) / 1000));
        return json({
          jobId: cachedJob.id,
          status: "done",
          cached: true,
          cachedAt: cachedJob.updated_at,
          cacheAgeSeconds,
          result: parsedResult,
          durationMs: secondsBetween(cachedJob.created_at, cachedJob.updated_at) * 1000,
          requestCount: cachedJob.request_count,
        }, 200, cors);
      }
    }
  }

  const existingJobs = await env.DB.prepare(`
    SELECT id, status, requested_options_json
    FROM import_jobs
    WHERE target_hash_fingerprint = ? AND status IN ('queued', 'running', 'waiting_for_budget') AND expires_at > ?
    ORDER BY created_at DESC
    LIMIT 10
  `).bind(hashFingerprint, now.toISOString()).all();

  const existingJob = (existingJobs?.results || []).find(
    (row) => row && jobOptionsCoverRequest(row.requested_options_json),
  );

  if (existingJob) {
    if (typeof ctx?.waitUntil === "function") {
      ctx.waitUntil(processNextImportJob(env).catch(() => {}));
    }
    const budget = await importBudgetMode(env);
    return json({
      jobId: existingJob.id,
      status: existingJob.status,
      pollAfterMs: budget.pollAfterMs,
    }, 202, cors);
  }

  const cooldown = await activeCooldown(env, "hash", hashFingerprint, now)
    || await activeCooldown(env, "ip", requesterFingerprint, now)
    || await activeCooldown(env, "global", "global", now);
  if (cooldown) {
    await recordImportEvent(env, {
      eventType: "cooldown",
      requesterFingerprint,
      targetHashFingerprint: hashFingerprint,
      status: "blocked",
      errorCode: "cooldown",
      createdAt: now.toISOString(),
    });
    return json({
      error: {
        code: "cooldown",
        message: cooldown.reason || "You imported recently. Try again later.",
      },
      retryAfterMs: Math.max(10000, new Date(cooldown.until_at).getTime() - now.getTime()),
    }, 429, cors);
  }

  const maxPending = readPositiveInt(env.IMPORT_MAX_PENDING, 25);
  const maxConcurrent = readPositiveInt(env.IMPORT_MAX_CONCURRENT, 1);
  const queue = await queueCounts(env);
  if (queue.pending >= maxPending) {
    const budget = await importBudgetMode(env);
    const retryAfterMs = estimateQueueRetryAfterMs(queue, maxConcurrent, env, budget);
    await recordImportEvent(env, {
      eventType: "queue_busy",
      requesterFingerprint,
      targetHashFingerprint: hashFingerprint,
      status: "blocked",
      errorCode: "queue_busy",
      budgetMode: budget.mode,
      createdAt: now.toISOString(),
    });
    return json({
      error: {
        code: "queue_busy",
        message: `Imports are temporarily busy. This protects the shared API limit. Please try again in about ${formatRetryWait(retryAfterMs)}.`,
      },
      retryAfterMs,
      pollAfterMs: 10000,
    }, 429, cors);
  }

  const budget = await importBudgetMode(env);
  const encryptedHash = await encryptText(characterHash, env.IMPORT_ENCRYPTION_SECRET);
  const jobId = `imp_${cryptoRandomId(28)}`;
  const requestCap = readPositiveInt(env.IMPORT_BASELINE_REQUEST_CAP, DEFAULT_BASELINE_REQUEST_CAP);
  const options = {
    baselineOnly: true,
    includeVisibleAlts,
    includeMuseum,
    includeEffects: false,
    includeCurrentAction: false,
    forceRefresh: forceRefresh || undefined,
    ...(Object.keys(knownMuseums).length ? { knownMuseums } : {}),
    requestCap,
    museumMaxPagesPerCharacter: readPositiveInt(env.IMPORT_MUSEUM_MAX_PAGES_PER_CHARACTER, DEFAULT_MUSEUM_MAX_PAGES_PER_CHARACTER),
  };

  await env.DB.prepare(`
    INSERT INTO import_jobs (
      id, status, target_hash_encrypted, target_hash_fingerprint, requester_fingerprint,
      requested_options_json, budget_mode, created_at, updated_at, expires_at
    ) VALUES (?, 'queued', ?, ?, ?, ?, ?, ?, ?, ?)
  `).bind(
    jobId,
    encryptedHash,
    hashFingerprint,
    requesterFingerprint,
    JSON.stringify(options),
    budget.mode,
    now.toISOString(),
    now.toISOString(),
    expiresAt,
  ).run();

  if (forceRefresh) {
    // Only apply short IP burst guard on enqueue; hash cooldown starts after a completed refresh.
    const ipCooldownMs = readPositiveInt(env.IMPORT_IP_COOLDOWN_MS, DEFAULT_IP_COOLDOWN_MS);
    await setCooldown(env, "ip", requesterFingerprint, ipCooldownMs, "Please wait a moment before starting another forced refresh.");
  }

  await recordImportEvent(env, {
    eventType: "queued",
    jobId,
    requesterFingerprint,
    targetHashFingerprint: hashFingerprint,
    status: "queued",
    budgetMode: budget.mode,
    createdAt: now.toISOString(),
  });

  if (typeof ctx?.waitUntil === "function") {
    ctx.waitUntil(advanceJobStep(env, jobId).catch(() => {}));
  } else if (env.__syncAdvance) {
    await advanceJobStep(env, jobId).catch(() => {});
  }

  return json({
    jobId,
    status: "queued",
    budgetMode: budget.mode,
    pollAfterMs: budget.pollAfterMs,
    estimatedDurationMs: estimateImportDurationMs(requestCap, env, budget),
  }, 202, cors);
}

async function handleImportStatus(first, second, third, fourth, fifth) {
  let request = null;
  let jobId = "";
  let env = null;
  let cors = {};
  let ctx = null;

  if (typeof first === "string") {
    jobId = first;
    env = second;
    cors = third;
    request = fourth || null;
    ctx = fifth || null;
  } else {
    request = first;
    jobId = second;
    env = third;
    cors = fourth;
    ctx = fifth || null;
  }

  if (!JOB_ID_PATTERN.test(jobId)) {
    return json({ error: { code: "not_found", message: "Import job was not found." } }, 404, {
      ...cors,
      "cache-control": NOT_FOUND_STATUS_CACHE_CONTROL,
    });
  }
  assertBindings(env);

  const rateLimit = await checkImportStatusRateLimit(request, env);
  if (!rateLimit.ok) {
    return json(
      { error: { code: "rate_limited", message: "Too many status requests. Please slow down." } },
      429,
      {
        ...cors,
        "retry-after": String(rateLimit.retryAfterSeconds),
        "cache-control": "no-store",
      },
    );
  }

  const row = await env.DB.prepare(`
    SELECT id, status, result_json, request_count, retry_count, error_code, error_message,
           budget_mode, requested_options_json, created_at, updated_at, expires_at,
           current_step, step_status, step_data_json, lease_expires_at, lease_token
    FROM import_jobs
    WHERE id = ?
  `).bind(jobId).first();

  if (!row) {
    return json({ error: { code: "not_found", message: "Import job was not found." } }, 404, {
      ...cors,
      "cache-control": NOT_FOUND_STATUS_CACHE_CONTROL,
    });
  }

  if (new Date(row.expires_at).getTime() <= Date.now()) {
    return json({
      jobId,
      status: "expired",
      error: { code: "expired", message: "This import expired. Start a new import if needed." },
    }, 410, {
      ...cors,
      "cache-control": TERMINAL_STATUS_CACHE_CONTROL,
    });
  }

  if (row.status === "complete") {
    return json({
      jobId,
      status: "done",
      result: safeParseJson(row.result_json) || {
        characters: [],
        warnings: ["Import processing is not enabled in this scaffold yet."],
      },
      expiresAt: row.expires_at,
    }, 200, {
      ...cors,
      "cache-control": TERMINAL_STATUS_CACHE_CONTROL,
    });
  }

  if (row.status === "failed") {
    const cooldown = await activeCooldown(env, "global", "global", new Date());
    const retryAfterMs = cooldown
      ? Math.max(10000, new Date(cooldown.until_at).getTime() - Date.now())
      : null;
    return json({
      jobId,
      status: "error",
      error: {
        code: row.error_code || "import_failed",
        message: row.error_message || "Import failed.",
      },
      retryAfterMs,
      pollAfterMs: 10000,
    }, 200, {
      ...cors,
      "cache-control": TERMINAL_STATUS_CACHE_CONTROL,
    });
  }

  // Active or queued job: trigger background step execution if eligible
  const nowMs = Date.now();
  const isLeaseExpired = !row.lease_expires_at || new Date(row.lease_expires_at).getTime() <= nowMs;
  const isStepPending = row.step_status === "pending" || isLeaseExpired;
  const canAdvance = ["queued", "running", "waiting_for_budget"].includes(row.status) && isStepPending;

  if (canAdvance) {
    if (typeof ctx?.waitUntil === "function") {
      ctx.waitUntil(advanceJobStep(env, jobId).catch(() => {}));
    } else if (env.__syncAdvance) {
      await advanceJobStep(env, jobId).catch(() => {});
    }
  }

  const budget = await importBudgetMode(env);
  const currentStep = row.current_step || "root_baseline";
  const stepStatus = row.step_status || "pending";
  const stepMeta = STEP_METADATA[currentStep] || STEP_METADATA.root_baseline;
  const stepData = safeParseJson(row.step_data_json);

  let stepLabel = stepMeta.label;
  if (currentStep === "alt_characters" && stepData?.visibleAlts?.length) {
    const currentAlt = Math.min((stepData.currentAltIndex || 0) + 1, stepData.visibleAlts.length);
    stepLabel = `Importing Alt ${currentAlt}/${stepData.visibleAlts.length}`;
  } else if (currentStep === "account_museum" && stepData?.accountMuseum?.snapshot?.pagination?.currentPage) {
    const p = stepData.accountMuseum.snapshot.pagination;
    stepLabel = `Scanning museum (Page ${p.currentPage} of ${p.lastPage || 1})`;
  }

  const cooldown = await activeCooldown(env, "global", "global", new Date());
  const retryAfterMs = cooldown
    ? Math.max(10000, new Date(cooldown.until_at).getTime() - Date.now())
    : null;
  const requestedOptions = safeParseJson(row.requested_options_json) || {};
  const jobRequestCap = readPositiveInt(
    requestedOptions.requestCap,
    readPositiveInt(env.IMPORT_BASELINE_REQUEST_CAP, DEFAULT_BASELINE_REQUEST_CAP),
  );

  return json({
    jobId,
    status: row.status,
    currentStep,
    stepStatus,
    budgetMode: budget.mode,
    progress: {
      current: Number(row.request_count || 0),
      total: jobRequestCap,
      label: importProgressLabel(row.status, budget, currentStep, stepLabel),
      step: currentStep,
      stepIndex: stepMeta.index,
      stepTotal: stepMeta.total,
      stepLabel,
      estimatedRemainingMs: estimateImportDurationMs(
        Math.max(0, jobRequestCap - Number(row.request_count || 0)),
        env,
        budget,
      ),
    },
    pollAfterMs: row.status === "waiting_for_budget" ? 10000 : budget.pollAfterMs,
    retryAfterMs,
    expiresAt: row.expires_at,
  }, 200, {
    ...cors,
    "cache-control": "no-store",
  });
}

function estimateImportDurationMs(requestCount, env, budget = null) {
  const delayMs = budget ? importDelayMsForBudget(env, budget) : readNonNegativeInt(env.IDLEMMO_IMPORT_DELAY_MS, 1800);
  return Math.max(15000, Math.ceil(Number(requestCount || 0) * delayMs + 12000));
}

function estimateQueueRetryAfterMs(queue, maxConcurrent, env, budget = null) {
  const requestCap = readPositiveInt(env.IMPORT_BASELINE_REQUEST_CAP, DEFAULT_BASELINE_REQUEST_CAP);
  const averageImportMs = estimateImportDurationMs(requestCap, env, budget);
  const activeSlots = Math.max(1, Number(maxConcurrent || 1));
  const queueAhead = Math.max(1, Number(queue?.running || 0) + Number(queue?.pending || 0) - activeSlots + 1);
  return Math.min(30 * 60 * 1000, Math.max(60 * 1000, Math.ceil(queueAhead / activeSlots) * averageImportMs));
}

function formatRetryWait(ms) {
  const seconds = Math.ceil(Number(ms || 0) / 1000);
  if (seconds < 90) return `${Math.max(1, seconds)} seconds`;
  return `${Math.ceil(seconds / 60)} minutes`;
}

function importProgressLabel(status, budget = null, currentStep = null, stepLabel = null) {
  if (status === "waiting_for_budget") return "Waiting for the shared safe request budget";
  if (status === "running" && budget?.mode === "github-active") return "Importing slowly while the public scraper is running";
  if (stepLabel) return stepLabel;
  if (status === "running") return "Importing visible character sections";
  return "Waiting to start import";
}

export async function importBudgetMode(env) {
  const stateList = await readCoordinatorStates(env);
  if (stateList.some((state) => state.active && !isExpiredIso(state.expiresAt))) {
    // Shared scraper uses ~60 req/min on an 80 req/min key; 12 req/min keeps 8 req/min margin.
    return { mode: "github-active", requestsPerMinute: 12, pollAfterMs: 6000 };
  }
  return { mode: "github-idle", requestsPerMinute: 35, pollAfterMs: DEFAULT_POLL_MS };
}

function importDelayMsForBudget(env, budget) {
  const configuredDelayMs = readNonNegativeInt(env.IDLEMMO_IMPORT_DELAY_MS, 1800);
  if (configuredDelayMs === 0) return 0;
  return Math.max(configuredDelayMs, delayMsForRequestsPerMinute(budget?.requestsPerMinute || 12));
}

function delayMsForRequestsPerMinute(requestsPerMinute) {
  const parsed = Number(requestsPerMinute);
  if (!Number.isFinite(parsed) || parsed <= 0) return 5000;
  return Math.ceil(60000 / Math.min(parsed, 55));
}

async function runScheduledWork(env) {
  const nowMs = Date.now();
  const lastCleanupAt = Number(env.__lastScheduledCleanupAt || 0);
  if (!lastCleanupAt || nowMs - lastCleanupAt >= SCHEDULED_CLEANUP_INTERVAL_MS) {
    env.__lastScheduledCleanupAt = nowMs;
    await cleanExpiredRows(env);
  }
  await processNextImportJob(env);
}

export async function processNextImportJob(env, options = {}) {
  assertBindings(env);
  assertImportSecrets(env);

  const globalCooldown = await activeCooldown(env, "global", "global", new Date());
  if (globalCooldown) {
    return {
      status: "cooling_down",
      retryAfterMs: Math.max(10000, new Date(globalCooldown.until_at).getTime() - Date.now()),
    };
  }

  const staleThreshold = new Date(Date.now() - STALE_RUNNING_JOB_TIMEOUT_MS).toISOString();
  await env.DB.prepare(`
    UPDATE import_jobs
    SET status = 'failed', error_code = 'timeout', error_message = ?, updated_at = ?
    WHERE status = 'running' AND updated_at < ?
  `).bind(publicImportErrorMessage("timeout"), new Date().toISOString(), staleThreshold).run();

  const budget = await importBudgetMode(env);
  const nowIso = new Date().toISOString();

  const runningJob = await env.DB.prepare(`
    SELECT id, lease_expires_at
    FROM import_jobs
    WHERE status = 'running' AND expires_at > ?
    ORDER BY updated_at DESC
    LIMIT 1
  `).bind(nowIso).first();

  if (runningJob) {
    const leaseActive = Boolean(runningJob.lease_expires_at && runningJob.lease_expires_at > nowIso);
    if (leaseActive) {
      return {
        status: "busy",
        activeJobId: runningJob.id,
        pollAfterMs: budget.pollAfterMs,
      };
    }
    if (options.singleStep) {
      return await advanceJobStep(env, runningJob.id, options);
    }
    let lastResult = null;
    const maxSteps = 15;
    for (let i = 0; i < maxSteps; i++) {
      lastResult = await advanceJobStep(env, runningJob.id, options);
      if (!lastResult || lastResult.status === "complete" || lastResult.status === "failed" || lastResult.status === "waiting_for_budget" || lastResult.status === "cooling_down" || lastResult.busy) {
        break;
      }
    }
    return lastResult || { status: "idle" };
  }

  const job = await env.DB.prepare(`
    SELECT id, target_hash_encrypted, target_hash_fingerprint, requester_fingerprint,
           requested_options_json, request_count, retry_count, created_at, status, current_step, step_status
    FROM import_jobs
    WHERE status IN ('queued', 'waiting_for_budget') AND expires_at > ?
    ORDER BY created_at ASC
    LIMIT 1
  `).bind(nowIso).first();

  if (!job) return { status: "idle" };

  // For compatibility with claim collision tests:
  // If no claim has been made, attempt initial job claim
  if (job.status === "queued" || job.status === "waiting_for_budget") {
    const claimResult = await env.DB.prepare(`
      UPDATE import_jobs
      SET status = 'running', budget_mode = ?, updated_at = ?
      WHERE id = ? AND status IN ('queued', 'waiting_for_budget')
    `).bind(budget.mode, nowIso, job.id).run();

    const claimed = (claimResult?.meta?.changes ?? claimResult?.changes ?? 0) > 0;
    if (!claimed) {
      return {
        status: "busy",
        pollAfterMs: budget.pollAfterMs,
      };
    }
  }

  if (options.singleStep) {
    return await advanceJobStep(env, job.id, options);
  }

  let lastResult = null;
  const maxSteps = 15;
  for (let i = 0; i < maxSteps; i++) {
    lastResult = await advanceJobStep(env, job.id, options);
    if (!lastResult || lastResult.status === "complete" || lastResult.status === "failed" || lastResult.status === "waiting_for_budget" || lastResult.status === "cooling_down" || lastResult.busy) {
      break;
    }
  }
  return lastResult || { status: "idle" };
}

export async function advanceJobStep(env, jobId, options = {}) {
  assertBindings(env);
  assertImportSecrets(env);

  const budget = await importBudgetMode(env);
  const now = new Date();
  const nowIso = now.toISOString();

  const globalCooldown = await activeCooldown(env, "global", "global", now);
  if (globalCooldown) {
    return {
      status: "cooling_down",
      retryAfterMs: Math.max(10000, new Date(globalCooldown.until_at).getTime() - Date.now()),
    };
  }

  // Atomic step lease acquisition: ensures concurrency guard and recovers stale leases
  const leaseToken = cryptoRandomId(24);
  const leaseExpiresAt = new Date(now.getTime() + STEP_LEASE_MS).toISOString();

  const leaseResult = await env.DB.prepare(`
    UPDATE import_jobs
    SET step_status = 'running',
        lease_expires_at = ?,
        lease_token = ?,
        status = 'running',
        budget_mode = ?,
        updated_at = ?
    WHERE id = ?
      AND status IN ('queued', 'running', 'waiting_for_budget')
      AND (
        step_status = 'pending'
        OR lease_expires_at IS NULL
        OR lease_expires_at <= ?
      )
  `).bind(leaseExpiresAt, leaseToken, budget.mode, nowIso, jobId, nowIso).run();

  const claimed = (leaseResult?.meta?.changes ?? leaseResult?.changes ?? 0) > 0;
  if (!claimed) {
    return {
      status: "busy",
      busy: true,
      pollAfterMs: budget.pollAfterMs,
    };
  }

  const job = await env.DB.prepare(`
    SELECT id, status, current_step, step_status, step_data_json, target_hash_encrypted,
           target_hash_fingerprint, requester_fingerprint, requested_options_json,
           request_count, retry_count, lease_token, created_at, expires_at
    FROM import_jobs
    WHERE id = ?
  `).bind(jobId).first();

  if (!job || job.lease_token !== leaseToken) {
    return { status: "busy", busy: true, pollAfterMs: budget.pollAfterMs };
  }

  const step = job.current_step || IMPORT_STEPS.ROOT_BASELINE;
  const stepData = safeParseJson(job.step_data_json) || {};
  const requestedOptions = safeParseJson(job.requested_options_json) || {};

  try {
    if (step === IMPORT_STEPS.ROOT_BASELINE) {
      return await executeStepRootBaseline(job, stepData, requestedOptions, env, budget, leaseToken);
    }
    if (step === IMPORT_STEPS.ACCOUNT_MUSEUM) {
      return await executeStepAccountMuseum(job, stepData, requestedOptions, env, budget, leaseToken);
    }
    if (step === IMPORT_STEPS.ALT_CHARACTERS) {
      return await executeStepAltCharacters(job, stepData, requestedOptions, env, budget, leaseToken);
    }
    if (step === IMPORT_STEPS.FINAL_ASSEMBLY) {
      return await executeStepFinalAssembly(job, stepData, requestedOptions, env, budget, leaseToken);
    }
    throw new Error(`Unknown import step: ${step}`);
  } catch (error) {
    return await handleStepFailure(job, error, env, budget, leaseToken);
  }
}

async function executeStepRootBaseline(job, stepData, requestedOptions, env, budget, leaseToken) {
  const stepStart = Date.now();
  const characterHash = await decryptText(job.target_hash_encrypted, env.IMPORT_ENCRYPTION_SECRET);
  const importedAt = stepData.importedAt || new Date().toISOString();
  const requestCap = readPositiveInt(requestedOptions.requestCap, readPositiveInt(env.IMPORT_BASELINE_REQUEST_CAP, DEFAULT_BASELINE_REQUEST_CAP));
  const includeVisibleAlts = requestedOptions.includeVisibleAlts !== false;
  const includeMuseum = requestedOptions.includeMuseum !== false;
  const tracker = { requestCount: Number(job.request_count || 0), retryCount: 0 };
  const delayMs = importDelayMsForBudget(env, budget);

  const root = await fetchCharacterBaseline(characterHash, "root", importedAt, env, tracker, {
    includeCharacters: includeVisibleAlts,
    includeMuseum: false, // Account museum is fetched once in account_museum step!
    requestCap,
    delayMs,
    jobId: job.id,
    leaseToken,
  });

  const visibleAlts = includeVisibleAlts ? extractVisibleAlts(root.charactersPayload) : [];
  const remainingRequests = Math.max(0, requestCap - tracker.requestCount);
  const minimumRequestsPerAlt = includeMuseum ? 4 : 3; // info, metrics, pets + museum (1 page min)
  const maxAltCount = Math.floor(remainingRequests / minimumRequestsPerAlt);
  const altsToFetch = visibleAlts.slice(0, maxAltCount);
  const warnings = [...(stepData.warnings || [])];
  if (visibleAlts.length > altsToFetch.length) {
    warnings.push(`${visibleAlts.length - altsToFetch.length} visible alt(s) skipped by the request cap.`);
  }

  const updatedStepData = {
    ...stepData,
    rootHash: characterHash,
    rootDraft: root.draft,
    charactersPayload: root.charactersPayload,
    visibleAlts: altsToFetch,
    completedAlts: [],
    currentAltIndex: 0,
    accountMuseum: null,
    stepDurationsMs: {
      ...(stepData.stepDurationsMs || {}),
      root_baseline: Date.now() - stepStart,
    },
    importedAt,
    requestCount: tracker.requestCount,
    warnings,
  };

  let nextStep = IMPORT_STEPS.FINAL_ASSEMBLY;
  if (includeMuseum) {
    nextStep = IMPORT_STEPS.ACCOUNT_MUSEUM;
  } else if (altsToFetch.length > 0) {
    nextStep = IMPORT_STEPS.ALT_CHARACTERS;
  }

  const nowIso = new Date().toISOString();
  await env.DB.prepare(`
    UPDATE import_jobs
    SET current_step = ?,
        step_status = 'pending',
        step_data_json = ?,
        request_count = ?,
        lease_expires_at = NULL,
        lease_token = NULL,
        updated_at = ?
    WHERE id = ? AND lease_token = ?
  `).bind(
    nextStep,
    JSON.stringify(updatedStepData),
    tracker.requestCount,
    nowIso,
    job.id,
    leaseToken,
  ).run();

  return {
    status: "running",
    jobId: job.id,
    currentStep: nextStep,
    stepStatus: "pending",
    requestCount: tracker.requestCount,
  };
}

async function executeStepAccountMuseum(job, stepData, requestedOptions, env, budget, leaseToken) {
  const stepStart = Date.now();
  const characterHash = stepData.rootHash || await decryptText(job.target_hash_encrypted, env.IMPORT_ENCRYPTION_SECRET);
  const importedAt = stepData.importedAt || new Date().toISOString();
  const requestCap = readPositiveInt(requestedOptions.requestCap, readPositiveInt(env.IMPORT_BASELINE_REQUEST_CAP, DEFAULT_BASELINE_REQUEST_CAP));
  const tracker = { requestCount: Number(job.request_count || 0), retryCount: 0 };
  const delayMs = importDelayMsForBudget(env, budget);

  const museumMaxPages = readPositiveInt(
    requestedOptions.museumMaxPagesPerCharacter,
    readPositiveInt(env.IMPORT_MUSEUM_MAX_PAGES_PER_CHARACTER, DEFAULT_MUSEUM_MAX_PAGES_PER_CHARACTER),
  );

  const museumResult = await fetchCharacterMuseum(characterHash, importedAt, env, tracker, {
    museumMaxPagesPerCharacter: museumMaxPages,
    knownMuseums: requestedOptions.knownMuseums,
    requestCap,
    delayMs,
    jobId: job.id,
    leaseToken,
  }, "");

  const updatedStepData = {
    ...stepData,
    accountMuseum: museumResult,
    stepDurationsMs: {
      ...(stepData.stepDurationsMs || {}),
      account_museum: Date.now() - stepStart,
    },
    requestCount: tracker.requestCount,
  };

  let nextStep = IMPORT_STEPS.FINAL_ASSEMBLY;
  if (updatedStepData.visibleAlts && updatedStepData.visibleAlts.length > 0) {
    nextStep = IMPORT_STEPS.ALT_CHARACTERS;
  }

  const nowIso = new Date().toISOString();
  await env.DB.prepare(`
    UPDATE import_jobs
    SET current_step = ?,
        step_status = 'pending',
        step_data_json = ?,
        request_count = ?,
        lease_expires_at = NULL,
        lease_token = NULL,
        updated_at = ?
    WHERE id = ? AND lease_token = ?
  `).bind(
    nextStep,
    JSON.stringify(updatedStepData),
    tracker.requestCount,
    nowIso,
    job.id,
    leaseToken,
  ).run();

  return {
    status: "running",
    jobId: job.id,
    currentStep: nextStep,
    stepStatus: "pending",
    requestCount: tracker.requestCount,
  };
}

async function executeStepAltCharacters(job, stepData, requestedOptions, env, budget, leaseToken) {
  const stepStart = Date.now();
  const importedAt = stepData.importedAt || new Date().toISOString();
  const requestCap = readPositiveInt(requestedOptions.requestCap, readPositiveInt(env.IMPORT_BASELINE_REQUEST_CAP, DEFAULT_BASELINE_REQUEST_CAP));
  const tracker = { requestCount: Number(job.request_count || 0), retryCount: 0 };
  const delayMs = importDelayMsForBudget(env, budget);

  const visibleAlts = stepData.visibleAlts || [];
  let currentIndex = Number(stepData.currentAltIndex || 0);
  const completedAlts = Array.isArray(stepData.completedAlts) ? [...stepData.completedAlts] : [];
  const warnings = [...(stepData.warnings || [])];

  const includeMuseum = requestedOptions.includeMuseum !== false;
  const museumMaxPages = readPositiveInt(
    requestedOptions.museumMaxPagesPerCharacter,
    readPositiveInt(env.IMPORT_MUSEUM_MAX_PAGES_PER_CHARACTER, DEFAULT_MUSEUM_MAX_PAGES_PER_CHARACTER),
  );

  // Process slice: in test/0-delay mode process all; otherwise 1 alt per slice to remain safely within the 25s lease window
  const sliceSize = delayMs === 0 ? visibleAlts.length : 1;
  const endIndex = Math.min(visibleAlts.length, currentIndex + sliceSize);
  let hitRequestCap = false;
  let completedThisSlice = 0;

  while (currentIndex < endIndex) {
    if (tracker.requestCount >= requestCap) {
      hitRequestCap = true;
      break;
    }
    const altIndexBefore = currentIndex;
    const alt = visibleAlts[currentIndex];
    currentIndex += 1;
    const altHash = cleanString(alt?.hashed_id || alt?.hash || alt?.hashedId, 100);
    if (!HASH_PATTERN.test(altHash) || altHash === stepData.rootHash) continue;

    try {
      // Fetch alt baseline and personal museum directly for this alt
      const imported = await fetchCharacterBaseline(altHash, "visible_alt", importedAt, env, tracker, {
        includeCharacters: false,
        includeMuseum,
        museumMaxPagesPerCharacter: museumMaxPages,
        knownMuseums: requestedOptions.knownMuseums,
        requestCap,
        delayMs,
        jobId: job.id,
        leaseToken,
      });
      completedAlts.push({ role: "visible_alt", draft: imported.draft });
      completedThisSlice += 1;
    } catch (error) {
      if (error?.code === "request_cap_reached") {
        hitRequestCap = true;
        break;
      }
      if (error?.code === "rate_limited" && completedThisSlice > 0) {
        const checkpointData = {
          ...stepData,
          completedAlts,
          currentAltIndex: altIndexBefore,
          warnings,
          stepDurationsMs: {
            ...(stepData.stepDurationsMs || {}),
            alt_characters: (stepData.stepDurationsMs?.alt_characters || 0) + (Date.now() - stepStart),
          },
          requestCount: tracker.requestCount,
        };
        await env.DB.prepare(`
          UPDATE import_jobs
          SET step_data_json = ?,
              request_count = ?,
              updated_at = ?
          WHERE id = ? AND lease_token = ?
        `).bind(
          JSON.stringify(checkpointData),
          tracker.requestCount,
          new Date().toISOString(),
          job.id,
          leaseToken,
        ).run();
      }
      throw error;
    }
  }

  if (hitRequestCap) {
    warnings.push("Remaining visible alt(s) skipped after reaching the safe request cap.");
  }

  const isAllAltsDone = hitRequestCap || currentIndex >= visibleAlts.length;
  const nextStep = isAllAltsDone ? IMPORT_STEPS.FINAL_ASSEMBLY : IMPORT_STEPS.ALT_CHARACTERS;

  const updatedStepData = {
    ...stepData,
    completedAlts,
    currentAltIndex: currentIndex,
    warnings,
    stepDurationsMs: {
      ...(stepData.stepDurationsMs || {}),
      alt_characters: (stepData.stepDurationsMs?.alt_characters || 0) + (Date.now() - stepStart),
    },
    requestCount: tracker.requestCount,
  };

  const nowIso = new Date().toISOString();
  await env.DB.prepare(`
    UPDATE import_jobs
    SET current_step = ?,
        step_status = 'pending',
        step_data_json = ?,
        request_count = ?,
        lease_expires_at = NULL,
        lease_token = NULL,
        updated_at = ?
    WHERE id = ? AND lease_token = ?
  `).bind(
    nextStep,
    JSON.stringify(updatedStepData),
    tracker.requestCount,
    nowIso,
    job.id,
    leaseToken,
  ).run();

  return {
    status: "running",
    jobId: job.id,
    currentStep: nextStep,
    stepStatus: "pending",
    requestCount: tracker.requestCount,
  };
}

async function executeStepFinalAssembly(job, stepData, requestedOptions, env, budget, leaseToken) {
  const stepStart = Date.now();
  const rootDraft = { ...stepData.rootDraft };
  const museumSnapshot = stepData.accountMuseum?.snapshot;
  const museumMissing = stepData.accountMuseum?.missingOrPrivate || [];

  // Attach account museum snapshot to root character
  if (museumSnapshot) {
    rootDraft.museum = museumSnapshot;
    const rootImportSource = { ...(rootDraft.importSource || {}) };
    const importedSections = Array.isArray(rootImportSource.importedSections)
      ? [...rootImportSource.importedSections]
      : [];
    if (!importedSections.includes("museum")) importedSections.push("museum");
    rootImportSource.importedSections = importedSections;
    if (museumMissing.length) {
      rootImportSource.missingOrPrivate = [
        ...(rootImportSource.missingOrPrivate || []),
        ...museumMissing,
      ];
    }
    rootDraft.importSource = rootImportSource;
  }

  const characters = [{ role: "root", draft: rootDraft }];

  // IdleMMO museums are character-specific; alts do not inherit the root character's museum
  for (const alt of (stepData.completedAlts || [])) {
    characters.push({ role: alt.role || "visible_alt", draft: { ...alt.draft } });
  }
  characters.sort(compareCharactersByAgeAndId);

  const finalStepDurations = {
    ...(stepData.stepDurationsMs || {}),
    final_assembly: Date.now() - stepStart,
  };
  const totalDurationMs = Object.values(finalStepDurations).reduce((a, b) => a + Number(b || 0), 0);

  const publicResult = {
    rootHashTail: (stepData.rootHash || "").slice(-12),
    requestCount: Number(stepData.requestCount || job.request_count || 0),
    durationMs: totalDurationMs,
    characters,
    warnings: stepData.warnings || [],
  };

  const completedRetryCount = Number(job.retry_count || 0);
  const nowIso = new Date().toISOString();

  await env.DB.prepare(`
    UPDATE import_jobs
    SET status = 'complete',
        step_status = 'complete',
        current_step = 'final_assembly',
        result_json = ?,
        step_data_json = NULL,
        request_count = ?,
        retry_count = ?,
        lease_expires_at = NULL,
        lease_token = NULL,
        error_code = NULL,
        error_message = NULL,
        updated_at = ?
    WHERE id = ? AND lease_token = ?
  `).bind(
    JSON.stringify(publicResult),
    publicResult.requestCount,
    completedRetryCount,
    nowIso,
    job.id,
    leaseToken,
  ).run();

  if (requestedOptions.forceRefresh) {
    const hashCooldownMs = readPositiveInt(env.IMPORT_HASH_COOLDOWN_MS, DEFAULT_HASH_COOLDOWN_MS);
    await setCooldown(env, "hash", job.target_hash_fingerprint, hashCooldownMs, "This character was refreshed recently. Try again shortly.");
  }

  await recordImportEvent(env, {
    eventType: "complete",
    jobId: job.id,
    requesterFingerprint: job.requester_fingerprint,
    targetHashFingerprint: job.target_hash_fingerprint,
    status: "complete",
    budgetMode: budget.mode,
    requestCount: publicResult.requestCount,
    retryCount: completedRetryCount,
    durationSeconds: secondsBetween(job.created_at, new Date()),
  });

  return {
    status: "complete",
    jobId: job.id,
    requestCount: publicResult.requestCount,
    publicResult,
  };
}

async function handleStepFailure(job, error, env, budget, leaseToken) {
  const code = error?.code || "import_failed";
  const message = publicImportErrorMessage(code);
  const nowIso = new Date().toISOString();

  if (code === "rate_limited") {
    await setCooldown(env, "global", "global", 3 * 60 * 1000, "IdleMMO rate limit reached. Imports will continue shortly.");
    const currentRetries = Number(job.retry_count || 0);
    if (currentRetries >= MAX_IMPORT_RETRIES) {
      const failCode = "rate_limit_exhausted";
      const failMessage = publicImportErrorMessage(failCode);
      await env.DB.prepare(`
        UPDATE import_jobs
        SET status = 'failed',
            step_status = 'failed',
            lease_expires_at = NULL,
            lease_token = NULL,
            error_code = ?,
            error_message = ?,
            updated_at = ?
        WHERE id = ? AND lease_token = ?
      `).bind(failCode, failMessage, nowIso, job.id, leaseToken).run();

      await recordImportEvent(env, {
        eventType: "failed",
        jobId: job.id,
        requesterFingerprint: job.requester_fingerprint,
        targetHashFingerprint: job.target_hash_fingerprint,
        status: "failed",
        errorCode: failCode,
        budgetMode: budget.mode,
        requestCount: Number(job.request_count || 0),
        retryCount: currentRetries,
        durationSeconds: secondsBetween(job.created_at, new Date()),
      });
      return { status: "failed", jobId: job.id, code: failCode };
    }

    await env.DB.prepare(`
      UPDATE import_jobs
      SET status = 'waiting_for_budget',
          step_status = 'pending',
          lease_expires_at = NULL,
          lease_token = NULL,
          retry_count = retry_count + 1,
          error_code = ?,
          error_message = ?,
          updated_at = ?
      WHERE id = ? AND lease_token = ?
    `).bind(code, message, nowIso, job.id, leaseToken).run();

    await recordImportEvent(env, {
      eventType: "waiting_for_budget",
      jobId: job.id,
      requesterFingerprint: job.requester_fingerprint,
      targetHashFingerprint: job.target_hash_fingerprint,
      status: "waiting_for_budget",
      errorCode: code,
      budgetMode: budget.mode,
      requestCount: Number(job.request_count || 0),
      retryCount: currentRetries + 1,
      durationSeconds: secondsBetween(job.created_at, new Date()),
    });
    return { status: "waiting_for_budget", jobId: job.id, code };
  }

  await env.DB.prepare(`
    UPDATE import_jobs
    SET status = 'failed',
        step_status = 'failed',
        lease_expires_at = NULL,
        lease_token = NULL,
        error_code = ?,
        error_message = ?,
        updated_at = ?
    WHERE id = ? AND lease_token = ?
  `).bind(code, message, nowIso, job.id, leaseToken).run();

  await recordImportEvent(env, {
    eventType: "failed",
    jobId: job.id,
    requesterFingerprint: job.requester_fingerprint,
    targetHashFingerprint: job.target_hash_fingerprint,
    status: "failed",
    errorCode: code,
    budgetMode: budget.mode,
    requestCount: Number(job.request_count || 0),
    durationSeconds: secondsBetween(job.created_at, new Date()),
  });
  return { status: "failed", jobId: job.id, code };
}

async function fetchCharacterBaseline(hash, role, importedAt, env, tracker, options) {
  const sections = {};
  const missingOrPrivate = [];
  const prefix = role === "root" ? "" : `alt:${hash.slice(-12)}:`;

  sections.information = await fetchIdleMmoSection(hash, "information", env, tracker, options);
  if (!sections.information.ok) {
    throw Object.assign(new Error("Missing character information."), { code: sections.information.code || "information_unavailable" });
  }

  sections.metrics = await fetchIdleMmoSection(hash, "metrics", env, tracker, options);
  if (!sections.metrics.ok) missingOrPrivate.push(`${prefix}metrics`);

  sections.pets = await fetchIdleMmoSection(hash, "pets", env, tracker, options);
  if (!sections.pets.ok) missingOrPrivate.push(`${prefix}pets`);

  let charactersPayload = null;
  if (options.includeCharacters) {
    const characters = await fetchIdleMmoSection(hash, "characters", env, tracker, options);
    if (characters.ok) charactersPayload = characters.data;
    else missingOrPrivate.push("characters");
  }

  if (options.includeMuseum) {
    sections.museum = await fetchCharacterMuseum(hash, importedAt, env, tracker, options, prefix);
    missingOrPrivate.push(...sections.museum.missingOrPrivate);
  }

  const draft = normalizeIdleMmoProfileImport({
    hash,
    importedAt,
    information: sections.information.data,
    metrics: sections.metrics.ok ? sections.metrics.data : undefined,
    pets: sections.pets.ok ? sections.pets.data : undefined,
    museum: sections.museum?.snapshot,
  });
  draft.importSource = {
    ...draft.importSource,
    importedSections: [
      "information",
      ...(sections.metrics.ok ? ["metrics"] : []),
      ...(sections.pets.ok ? ["pets"] : []),
      ...(charactersPayload ? ["characters"] : []),
      ...(sections.museum?.snapshot ? ["museum"] : []),
    ],
    missingOrPrivate,
    notes: "Saved from visible IdleMMO character details.",
  };
  if (Array.isArray(draft.ownedPets)) {
    draft.ownedPets = draft.ownedPets.map((pet) => ({ ...pet, hashTail: hash.slice(-12) }));
  }
  return { draft, charactersPayload };
}

function sanitizeKnownMuseums(input) {
  if (!isPlainObject(input)) return {};
  const result = {};
  let count = 0;
  for (const [rawTail, value] of Object.entries(input)) {
    if (count >= 10) break;
    const tail = cleanString(rawTail, 12).toLowerCase();
    if (!/^[a-z0-9_-]{4,12}$/.test(tail) || !isPlainObject(value)) continue;
    const endpointUpdatedAt = cleanDate(value.endpointUpdatedAt);
    const total = Math.floor(Number(value.total));
    const lastPage = Math.floor(Number(value.lastPage));
    if (!endpointUpdatedAt || !Number.isFinite(total) || total <= 0 || !Number.isFinite(lastPage) || lastPage <= 1) {
      continue;
    }
    result[tail] = { endpointUpdatedAt, total, lastPage };
    count += 1;
  }
  return result;
}

async function fetchCharacterMuseum(hash, importedAt, env, tracker, options, prefix) {
  const maxPages = readPositiveInt(options.museumMaxPagesPerCharacter, DEFAULT_MUSEUM_MAX_PAGES_PER_CHARACTER);
  const first = await fetchIdleMmoSection(hash, "museum", env, tracker, options, { page: 1 });

  if (!first.ok) {
    const status = first.code === "museum_private_or_missing" ? "private" : "unavailable";
    return {
      missingOrPrivate: [`${prefix}museum`],
      snapshot: {
        status,
        sourceHashTail: hash.slice(-12),
        importedAt,
        missingOrPrivate: [`${prefix}museum`],
        errorMessage: status === "private" ? "Museum is hidden or unavailable." : "Museum could not be fetched.",
        items: [],
      },
    };
  }

  const firstPage = parseMuseumEndpointPage(first.data);
  const endpointUpdatedAt = cleanDate(first.data?.endpoint_updates_at);
  const tail = hash.slice(-12);
  const known = isPlainObject(options.knownMuseums) ? options.knownMuseums[tail.toLowerCase()] : null;
  if (
    known &&
    endpointUpdatedAt &&
    firstPage.lastPage > 1 &&
    known.endpointUpdatedAt === endpointUpdatedAt &&
    Number(known.total) === firstPage.total &&
    Number(known.lastPage) === firstPage.lastPage
  ) {
    return {
      missingOrPrivate: [],
      snapshot: {
        status: "unchanged",
        sourceHashTail: tail,
        importedAt,
        endpointUpdatedAt,
        pageCount: 1,
        itemCount: firstPage.total,
        pagination: {
          currentPage: 1,
          lastPage: firstPage.lastPage,
          perPage: firstPage.perPage,
          total: firstPage.total,
          fetchedPages: [1],
          failedPages: [],
        },
        missingOrPrivate: [],
        items: [],
      },
    };
  }

  const items = [...firstPage.items];
  const fetchedPages = [firstPage.currentPage];
  const failedPages = [];
  let status = firstPage.items.length ? "imported" : "empty";
  let lastFetchedPage = firstPage.currentPage;

  for (let page = firstPage.currentPage + 1; page <= firstPage.lastPage && fetchedPages.length < maxPages; page += 1) {
    const next = await fetchIdleMmoSection(hash, "museum", env, tracker, options, { page });
    if (!next.ok) {
      failedPages.push(page);
      status = "partial";
      break;
    }
    const parsed = parseMuseumEndpointPage(next.data);
    items.push(...parsed.items);
    fetchedPages.push(parsed.currentPage);
    lastFetchedPage = parsed.currentPage;
  }

  if (lastFetchedPage < firstPage.lastPage) status = "partial";
  const missingOrPrivate = status === "partial" ? [`${prefix}museum.partial`] : [];

  return {
    missingOrPrivate,
    snapshot: {
      status,
      sourceHashTail: tail,
      importedAt,
      endpointUpdatedAt,
      pageCount: fetchedPages.length,
      itemCount: items.length,
      pagination: {
        currentPage: lastFetchedPage,
        lastPage: firstPage.lastPage,
        perPage: firstPage.perPage,
        total: firstPage.total,
        fetchedPages,
        failedPages,
      },
      missingOrPrivate,
      errorMessage: status === "partial" ? "Museum import reached the safe request limit before every page was fetched." : undefined,
      items,
    },
  };
}

async function fetchIdleMmoSection(hash, section, env, tracker, options, query = undefined) {
  if (tracker.requestCount >= options.requestCap) {
    return { ok: false, code: "request_cap_reached" };
  }

  if (tracker.requestCount > 0 && options.delayMs > 0) {
    await sleep(options.delayMs);
  }

  tracker.requestCount += 1;
  const nowMs = Date.now();
  const isFirstWrite = tracker.lastProgressWriteAtMs === undefined;
  const requestsSinceWrite = tracker.requestCount - Number(tracker.lastProgressWrittenCount || 0);
  const msSinceWrite = isFirstWrite ? Infinity : nowMs - tracker.lastProgressWriteAtMs;
  if (isFirstWrite || requestsSinceWrite >= PROGRESS_WRITE_INTERVAL_REQUESTS || msSinceWrite >= PROGRESS_WRITE_INTERVAL_MS) {
    tracker.lastProgressWriteAtMs = nowMs;
    tracker.lastProgressWrittenCount = tracker.requestCount;
    await updateJobProgress(env, options.jobId, tracker.requestCount, options.leaseToken);
  }

  const url = new URL(`${BASE_URL}/character/${encodeURIComponent(hash)}/${section}`);
  if (query && typeof query === "object") {
    for (const [key, value] of Object.entries(query)) {
      if (value !== undefined && value !== null) url.searchParams.set(key, String(value));
    }
  }
  const response = await fetch(url, {
    headers: {
      "Authorization": `Bearer ${env.IDLEMMO_API_KEY}`,
      "User-Agent": USER_AGENT,
      "Accept": "application/json",
    },
  });

  if (response.status === 429) {
    throw Object.assign(new Error("IdleMMO rate limit reached."), { code: "rate_limited" });
  }

  if (response.status === 401 || response.status === 403 || response.status === 404) {
    return { ok: false, code: `${section}_private_or_missing` };
  }

  if (!response.ok) {
    return { ok: false, code: `${section}_unavailable` };
  }

  return { ok: true, data: await response.json() };
}

async function updateJobProgress(env, jobId, requestCount, leaseToken = null) {
  const now = Date.now();
  const nowIso = new Date(now).toISOString();
  if (leaseToken) {
    const leaseExpiresAt = new Date(now + STEP_LEASE_MS).toISOString();
    await env.DB.prepare(`
      UPDATE import_jobs
      SET request_count = ?, lease_expires_at = ?, updated_at = ?
      WHERE id = ? AND lease_token = ?
    `).bind(requestCount, leaseExpiresAt, nowIso, jobId, leaseToken).run();
    return;
  }
  await env.DB.prepare(`
    UPDATE import_jobs
    SET request_count = ?, updated_at = ?
    WHERE id = ?
  `).bind(requestCount, nowIso, jobId).run();
}

async function setCooldown(env, scope, key, durationMs, reason) {
  const now = new Date();
  await env.DB.prepare(`
    INSERT OR REPLACE INTO cooldowns (scope, key_fingerprint, until_at, reason, created_at)
    VALUES (?, ?, ?, ?, ?)
  `).bind(scope, key, new Date(now.getTime() + durationMs).toISOString(), reason, now.toISOString()).run();
}

async function readCoordinatorStates(env) {
  if (!env?.ZENITH_COORDINATOR?.get) return [];
  const states = [];
  for (const source of coordinatorSources(env)) {
    const raw = await env.ZENITH_COORDINATOR.get(coordinatorKey(source)).catch(() => null);
    const parsed = safeParseJson(raw);
    if (parsed) states.push(parsed);
  }
  return states;
}

function coordinatorSources(env) {
  const configured = String(env?.IMPORT_COORDINATOR_SOURCES || "")
    .split(",")
    .map((value) => value.trim())
    .filter(Boolean);
  return Array.from(new Set([...DEFAULT_COORDINATOR_SOURCES, ...configured]));
}

async function activeCooldown(env, scope, key, now) {
  const row = await env.DB.prepare(`
    SELECT until_at, reason
    FROM cooldowns
    WHERE scope = ? AND key_fingerprint = ? AND until_at > ?
  `).bind(scope, key, now.toISOString()).first();
  return row || null;
}

async function queueCounts(env) {
  const row = await env.DB.prepare(`
    SELECT
      SUM(CASE WHEN status = 'queued' THEN 1 ELSE 0 END) AS pending,
      SUM(CASE WHEN status IN ('running', 'waiting_for_budget') THEN 1 ELSE 0 END) AS running
    FROM import_jobs
    WHERE expires_at > ?
  `).bind(new Date().toISOString()).first();
  return {
    pending: Number(row?.pending || 0),
    running: Number(row?.running || 0),
  };
}

async function cooldownSummary(env, now) {
  const rows = await env.DB.prepare(`
    SELECT scope, key_fingerprint, until_at, reason, created_at
    FROM cooldowns
    WHERE until_at > ?
    ORDER BY until_at ASC
  `).bind(now.toISOString()).all().catch(() => ({ results: [] }));
  const results = rows.results || [];
  const items = results.map((row) => {
    const untilMs = new Date(row.until_at).getTime();
    const remainingSeconds = Math.max(0, Math.round((untilMs - now.getTime()) / 1000));
    return {
      scope: row.scope,
      keyFingerprint: row.key_fingerprint,
      key_fingerprint: row.key_fingerprint,
      reason: row.reason,
      untilAt: row.until_at,
      until_at: row.until_at,
      remainingSeconds,
    };
  });
  return {
    active: items.length,
    activeCount: items.length,
    items,
  };
}

async function cleanExpiredRows(env) {
  if (!env.DB) return;
  const now = new Date().toISOString();
  const expiredRows = await env.DB.prepare(`
    SELECT id, status, target_hash_fingerprint, requester_fingerprint, budget_mode,
           request_count, retry_count, error_code, created_at
    FROM import_jobs
    WHERE expires_at <= ?
    LIMIT 100
  `).bind(now).all().catch(() => ({ results: [] }));
  for (const row of expiredRows.results || []) {
    await recordImportEvent(env, {
      eventType: "expired",
      jobId: row.id,
      requesterFingerprint: row.requester_fingerprint,
      targetHashFingerprint: row.target_hash_fingerprint,
      status: row.status || "expired",
      errorCode: row.error_code || "expired",
      budgetMode: row.budget_mode,
      requestCount: row.request_count,
      retryCount: row.retry_count,
      durationSeconds: secondsBetween(row.created_at, now),
      createdAt: now,
    });
  }
  await env.DB.prepare("DELETE FROM import_jobs WHERE expires_at <= ?").bind(now).run();
  await env.DB.prepare("DELETE FROM cooldowns WHERE until_at <= ?").bind(now).run();
  await env.DB.prepare("DELETE FROM minute_budgets WHERE updated_at <= ?")
    .bind(new Date(Date.now() - RATE_LIMIT_COUNTER_RETENTION_MS).toISOString())
    .run()
    .catch(() => null);
  const vitalsCutoff = new Date(Date.now() - WEB_VITAL_RETENTION_MS).toISOString();
  const usageCutoff = new Date(Date.now() - USAGE_EVENT_RETENTION_MS).toISOString();
  await env.DB.prepare(
    "DELETE FROM web_vital_events WHERE id IN (SELECT id FROM web_vital_events WHERE created_at <= ? LIMIT ?)",
  ).bind(vitalsCutoff, TELEMETRY_PRUNE_BATCH_SIZE).run().catch(() => null);
  await env.DB.prepare(
    "DELETE FROM usage_events WHERE id IN (SELECT id FROM usage_events WHERE created_at <= ? LIMIT ?)",
  ).bind(usageCutoff, TELEMETRY_PRUNE_BATCH_SIZE).run().catch(() => null);
  cleanupTelemetryRateLimits(env?.__telemetryRateLimits || TELEMETRY_RATE_LIMITS);
}

function assertBindings(env) {
  const missing = [];
  if (!env.DB) missing.push("DB");
  if (!env.ZENITH_COORDINATOR) missing.push("ZENITH_COORDINATOR");
  if (!env.IMPORT_SIGNING_SECRET) missing.push("IMPORT_SIGNING_SECRET");
  if (!env.IMPORT_ENCRYPTION_SECRET) missing.push("IMPORT_ENCRYPTION_SECRET");
  if (missing.length) {
    throw new Error(`Missing Worker binding/secret: ${missing.join(", ")}`);
  }
}

function assertUsageBindings(env) {
  const missing = [];
  if (!env.DB) missing.push("DB");
  if (!env.IMPORT_SIGNING_SECRET) missing.push("IMPORT_SIGNING_SECRET");
  if (missing.length) {
    throw new Error(`Missing Worker binding/secret: ${missing.join(", ")}`);
  }
}

function assertImportSecrets(env) {
  if (!env.IDLEMMO_API_KEY) {
    throw new Error("Missing Worker secret: IDLEMMO_API_KEY");
  }
}

function coordinatorKey(source) {
  return `idlemmo-api-job:${source}`;
}

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function publicImportErrorMessage(code) {
  if (code === "rate_limited") return "IdleMMO rate limit reached. Your import is paused and can be retried shortly.";
  if (code === "rate_limit_exhausted") return "Profile import rate limit retries exhausted. Try again later.";
  if (code === "timeout") return "Profile import timed out. Try again shortly.";
  if (code === "information_unavailable") return "This character could not be imported. Check that the hashed ID is correct and visible.";
  return "Profile import failed. Try again shortly.";
}

function compareCharactersByAgeAndId(a, b) {
  const aCreated = Date.parse(a?.created_at || a?.draft?.importSource?.characterCreatedAt || "");
  const bCreated = Date.parse(b?.created_at || b?.draft?.importSource?.characterCreatedAt || "");
  const aHasDate = Number.isFinite(aCreated);
  const bHasDate = Number.isFinite(bCreated);
  if (aHasDate && bHasDate && aCreated !== bCreated) return aCreated - bCreated;

  const aId = Number(a?.id ?? a?.draft?.importSource?.characterId);
  const bId = Number(b?.id ?? b?.draft?.importSource?.characterId);
  const aHasId = Number.isFinite(aId) && aId > 0;
  const bHasId = Number.isFinite(bId) && bId > 0;
  if (aHasId && bHasId && aId !== bId) return aId - bId;

  if (aHasDate !== bHasDate) return aHasDate ? -1 : 1;
  if (aHasId !== bHasId) return aHasId ? -1 : 1;
  return 0;
}

function extractVisibleAlts(payload) {
  const characters = isPlainObject(payload) && Array.isArray(payload.characters) ? payload.characters : [];
  return characters.filter(isPlainObject).sort(compareCharactersByAgeAndId);
}
