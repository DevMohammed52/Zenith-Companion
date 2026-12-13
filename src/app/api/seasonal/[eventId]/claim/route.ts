import { NextResponse } from "next/server";
import {
  buildProxyForwardHeaders,
  fetchProfileImportJson,
  getOrCreateRequestId,
  NO_STORE_HEADERS,
  readLimitedJsonBody,
} from "@/lib/profile-import-proxy";

export const dynamic = "force-dynamic";

const EVENT_ID_PATTERN = /^[a-z0-9_-]{2,24}$/;
const SEASONAL_BODY_LIMIT = 1024;

export async function POST(
  request: Request,
  context: { params: Promise<{ eventId: string }> },
) {
  const { eventId } = await context.params;
  if (!EVENT_ID_PATTERN.test(eventId)) {
    return NextResponse.json(
      { error: { code: "bad_request", message: "Invalid event ID." } },
      { status: 400, headers: NO_STORE_HEADERS },
    );
  }

  const parsed = await readLimitedJsonBody(request, {
    maxBytes: SEASONAL_BODY_LIMIT,
    emptyMessage: "Invalid claim payload.",
    tooLargeMessage: "Claim payload is too large.",
    invalidJsonCode: "bad_request",
    invalidJsonMessage: "Invalid claim payload.",
    invalidTypeCode: "bad_request",
    invalidTypeMessage: "Invalid claim payload.",
  });
  if (!parsed.ok) {
    return NextResponse.json(parsed.payload, {
      status: parsed.status,
      headers: NO_STORE_HEADERS,
    });
  }

  const visitorId = typeof parsed.data.visitorId === "string" ? parsed.data.visitorId.trim().slice(0, 128) : "";
  const action = parsed.data.action === "finish" ? "finish" : "unwrap";
  const characterLabel =
    typeof parsed.data.characterLabel === "string"
      ? parsed.data.characterLabel.trim().slice(0, 40)
      : undefined;

  if (!visitorId) {
    return NextResponse.json(
      { error: { code: "bad_request", message: "Missing visitor ID." } },
      { status: 400, headers: NO_STORE_HEADERS },
    );
  }

  const usagePingSecret = process.env.USAGE_PING_SECRET?.trim();
  if (!usagePingSecret) {
    return NextResponse.json(
      { ok: false, offline: true, collectorNumber: null, totalUnwraps: 0, totalFinishers: 0 },
      { status: 200, headers: NO_STORE_HEADERS },
    );
  }

  try {
    const requestId = getOrCreateRequestId(request);
    const result = await fetchProfileImportJson(
      `/event/${encodeURIComponent(eventId)}/claim`,
      {
        method: "POST",
        headers: buildProxyForwardHeaders(request, {
          authSecret: usagePingSecret,
          contentType: "application/json",
          requestId,
        }),
        body: JSON.stringify({ visitorId, action, ...(characterLabel ? { characterLabel } : {}) }),
      },
      "Seasonal claim service returned an unreadable response.",
    );

    if (result.status >= 200 && result.status < 300 && result.payload && typeof result.payload === "object") {
      return NextResponse.json(result.payload, {
        status: 200,
        headers: NO_STORE_HEADERS,
      });
    }
  } catch {
    // Graceful local-only fallback when Worker migration is pending or offline.
  }

  return NextResponse.json(
    { ok: false, offline: true, collectorNumber: null, totalUnwraps: 0, totalFinishers: 0 },
    { status: 200, headers: NO_STORE_HEADERS },
  );
}
