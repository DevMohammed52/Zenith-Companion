import { NextResponse } from "next/server";
import {
  buildProxyForwardHeaders,
  fetchProfileImportJson,
  getOrCreateRequestId,
  NO_STORE_HEADERS,
} from "@/lib/profile-import-proxy";

export const dynamic = "force-dynamic";

const EVENT_ID_PATTERN = /^[a-z0-9_-]{2,24}$/;

export async function GET(
  request: Request,
  context: { params: Promise<{ eventId: string }> },
) {
  const { eventId } = await context.params;
  if (!EVENT_ID_PATTERN.test(eventId)) {
    return NextResponse.json(
      { ok: false, offline: true, totalUnwraps: 0, totalFinishers: 0 },
      { status: 400, headers: NO_STORE_HEADERS },
    );
  }

  const usagePingSecret = process.env.USAGE_PING_SECRET?.trim();
  if (!usagePingSecret) {
    return NextResponse.json(
      { ok: false, offline: true, totalUnwraps: 0, totalFinishers: 0 },
      { status: 200, headers: NO_STORE_HEADERS },
    );
  }

  try {
    const requestId = getOrCreateRequestId(request);
    const result = await fetchProfileImportJson(
      `/event/${encodeURIComponent(eventId)}/stats`,
      {
        method: "GET",
        headers: buildProxyForwardHeaders(request, {
          authSecret: usagePingSecret,
          requestId,
        }),
      },
      "Seasonal stats service returned an unreadable response.",
    );

    if (result.status >= 200 && result.status < 300 && result.payload && typeof result.payload === "object") {
      return NextResponse.json(result.payload, {
        status: 200,
        headers: { "cache-control": "public, max-age=30, stale-while-revalidate=60" },
      });
    }
  } catch {
    // Graceful fallback when Worker is unreachable or migration is not yet deployed.
  }

  return NextResponse.json(
    { ok: false, offline: true, totalUnwraps: 0, totalFinishers: 0 },
    { status: 200, headers: NO_STORE_HEADERS },
  );
}
