# Zenith Profile Import Worker

Cloudflare Worker scaffold for optional IdleMMO profile imports.

This Worker is intentionally separate from the Vercel frontend and the GitHub
Actions public-data scraper. It should never become a generic IdleMMO API proxy.

## Current Scope

Implemented:

- `GET /health`
- `POST /internal/scraper-status`
- `GET /admin/import-health`
- `POST /usage/ping`
- `POST /usage/vitals`
- `POST /error/report`
- `POST /profile-import/start`
- `GET /profile-import/status/:jobId`
- CORS allowlist
- coordinator bearer-secret check
- D1-backed import job creation
- D1 cooldown checks
- D1-backed usage/vitals/error rate limits
- queue caps
- KV-backed GitHub scraper/guild active-state detection
- encrypted short-lived target hash storage
- optional Cloudflare Turnstile verification before job creation
- scheduled/manual processing for baseline imports
- root `information`, `metrics`, `pets`, `museum`, and `characters`
- visible alt `information`, `metrics`, `pets`, and `museum`
- owner-tagged `metricsSnapshot` (`sourceCharacterId`, `sourceHashTail`, `sourceHashDigest`)
- museum page-1 smart check via `knownMuseums` (skips pages `2..N` when `endpointUpdatedAt`, `total`, and `lastPage` match a complete saved museum; cross-user D1 cache never serves `"unchanged"` stubs to callers without matching `knownMuseums`)
- sanitized `ImportedProfileDraft`-compatible result envelopes
- bounded raw telemetry retention in `cleanExpiredRows` (`web_vital_events` > `60` days, `usage_events` > `90` days, max `2,000` rows per table on a dedicated daily UTC cron `17 3 * * *` so the `* * * * *` queue cron never runs cleanup deletes; `usage_visitors` and `import_events` retained)
- migration `0011_drop_unused_telemetry_indexes.sql` drops 3 unused `web_vital_events` indexes and redundant `idx_usage_events_created` (covered by `idx_usage_events_summary`) to cut per-insert D1 write amplification
- privacy-safe admin health summary, protected by a separate bearer secret
- privacy-safe Core Web Vitals aggregation with no visitor/session IDs or raw selectors
- local route tests

Not implemented yet:

- effects/current-action imports

Before public release, set Turnstile in both environments. The frontend needs
`NEXT_PUBLIC_TURNSTILE_SITE_KEY`, and this Worker needs `TURNSTILE_SECRET_KEY`.
Set or remove both together: if only the Worker secret is set, job creation will
reject requests because the browser cannot send a token.

## Setup

1. Copy `wrangler.toml.example` to `wrangler.toml`.
2. Create the D1 database:

```bash
npx wrangler d1 create zenith_profile_import
```

3. Put the returned `database_id` into `wrangler.toml`.
4. Create the KV namespace:

```bash
npx wrangler kv namespace create ZENITH_COORDINATOR
```

5. Put the returned namespace id into `wrangler.toml`.
6. Or generate `wrangler.toml` from the example without editing by hand:

```powershell
$env:D1_DATABASE_ID="..."
$env:KV_NAMESPACE_ID="..."
$env:ALLOWED_ORIGINS="https://your-vercel-domain.vercel.app,http://localhost:3000"
npm run prepare:config
```

`wrangler.toml` is gitignored. Keep `wrangler.toml.example` committed.

7. Apply the D1 migration:

```bash
npx wrangler d1 migrations apply zenith_profile_import
```

8. Set secrets:

```bash
npx wrangler secret put IDLEMMO_API_KEY
npx wrangler secret put SCRAPER_COORDINATOR_SECRET
npx wrangler secret put ADMIN_DASHBOARD_SECRET
npx wrangler secret put USAGE_PING_SECRET
npx wrangler secret put IMPORT_SIGNING_SECRET
npx wrangler secret put IMPORT_ENCRYPTION_SECRET
npx wrangler secret put TURNSTILE_SECRET_KEY
```

`TURNSTILE_SECRET_KEY` is optional for local development, but should be set for
production. Add the matching public site key to Vercel as
`NEXT_PUBLIC_TURNSTILE_SITE_KEY`. Never expose the Worker secret through a
`NEXT_PUBLIC_*` variable.

Privacy-safe app error reporting uses `ERROR_REPORT_SECRET` when present, and
falls back to `USAGE_PING_SECRET` otherwise. If you set a dedicated
`ERROR_REPORT_SECRET`, set the same value in both the Worker and Vercel.

`IDLEMMO_IMPORT_DELAY_MS` defaults to `1800`, which keeps a single baseline job
near the intended idle-mode request budget (`35 req/min` target). When a GitHub
scraper workflow reports active status via KV coordinator keys, the Worker
throttles to `github-active` (`12 req/min`, `5s` delay, `6s` poll), leaving
headroom under the `80 req/min` IdleMMO API key limit alongside the `60 req/min`
shared scraper profile. `IMPORT_BASELINE_REQUEST_CAP` defaults to `45`, and
`IMPORT_MUSEUM_MAX_PAGES_PER_CHARACTER` defaults to `8` so museum pagination
cannot become unbounded. If a job hits the request cap during alt imports, it
finishes gracefully with the characters already fetched and a warning.

Progress writes and `25s` lease renewals batch inside `fetchIdleMmoSection`
(request `1`, every `3` requests, or after `10s` since the last write) to lower
D1 write volume. `forceRefresh` applies a `60s` IP burst cooldown on enqueue and
defers the `10m` per-hash cooldown until `final_assembly` completes. Terminal
status responses return `cache-control: private, max-age=15` and clear
`step_data_json` once `result_json` is written. `IMPORT_COORDINATOR_SOURCES`
should list the GitHub workflow sources that report scraper status. The Worker
reads those known KV keys directly instead of using KV `list()`, which keeps the
public import path inside Cloudflare free-plan limits. Do not reduce the delay
or raise these caps in production unless the Cloudflare coordinator is already
protecting the GitHub workflows.

Usage pings, Web Vitals, app error reports, and profile import status requests use D1 `minute_budgets` counters
for per-requester rate limits. They do not write rate-limit keys to KV; KV
should stay reserved for the low-volume GitHub scraper coordinator state.

`IMPORT_STATUS_MAX_PER_MINUTE` defaults to `120` per requester, guarding `/profile-import/status/:jobId` against unauthenticated bot polling while allowing rapid interactive status checking.

`USAGE_VITALS_MAX_PER_MINUTE` defaults to `80` per requester. Web Vitals events
are expected to be a few small pings per page load, so keep this separate from
normal usage pings and only raise it if real traffic proves the cap too low.

## Admin Dashboard

The private dashboard lives at `/admin/import-health` on the Vercel app. It is
not linked in the main navigation. The route and its same-origin API proxy are
protected by Next.js `proxy.ts` using HTTP Basic auth.

Set the same `ADMIN_DASHBOARD_SECRET` value in both places:

- Cloudflare Worker secret: used by `GET /admin/import-health`
- Vercel environment variable: used by `/admin/import-health` and
  `/api/admin/import-health`

The dashboard frontend never receives the Cloudflare bearer token. It calls the
same-origin Vercel API route, and that server route calls the Worker with the
secret from the environment.

Use this login for the browser prompt:

```text
Username: zenith
Password: <ADMIN_DASHBOARD_SECRET>
```

## GitHub Workflow Coordinator

After the Worker is deployed, add these GitHub repository secrets:

```text
SCRAPER_COORDINATOR_URL=https://your-worker.your-subdomain.workers.dev
SCRAPER_COORDINATOR_SECRET=<same value as the Worker secret>
```

The repository workflows report only start/finish state. They do not send the
IdleMMO API key, scraped data, profile hashes, or raw API payloads.

If these secrets are missing, workflows skip coordinator pings and continue
refreshing public data normally. Cloudflare imports should treat missing/stale
coordinator state as conservative budget mode.

## Local Test

```bash
npm install
npm test
```

The tests use in-memory KV/D1 stubs and do not call IdleMMO.

## Security Rules

- Do not expose `IDLEMMO_API_KEY` to Vercel or the browser.
- Do not expose `ADMIN_DASHBOARD_SECRET` through `NEXT_PUBLIC_*` env vars.
- Do not commit `ADMIN_DASHBOARD_SECRET`; keep it in Cloudflare/Vercel secrets
  only.
- Do not add a generic proxy endpoint.
- Do not log full character hash IDs.
- Do not return raw IdleMMO payloads.
- Store import jobs/results short-term only.
- Keep final accepted profiles in browser `localStorage`.
- Treat stale coordinator state as conservative budget mode.
- Keep admin health responses operational-only: no character hashes, names,
  levels, pets, museum records, or raw import JSON.
- Keep Web Vitals aggregate-only: no raw URLs, selectors, visitor IDs, session
  IDs, profile data, localStorage contents, or metric attribution payloads.
