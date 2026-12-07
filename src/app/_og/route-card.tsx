import fs from "node:fs";
import path from "node:path";
import { ImageResponse } from "next/og";

export const routeOgSize = {
  width: 1200,
  height: 630,
};

export type RouteOgHighlight = {
  label: string;
  value: string;
  note?: string;
};

type RouteOgImageInput = {
  accent: string;
  description: string;
  eyebrow: string;
  stats: string[];
  title: string;
  panelTag?: string;
  highlights?: RouteOgHighlight[];
};

const TEXT_MAIN = "#f8fafc";
const TEXT_MUTED = "#94a3b8";
const TEXT_SOFT = "#cbd5e1";
const BORDER_SUBTLE = "rgba(148, 163, 184, 0.20)";
const BORDER_STRONG = "rgba(203, 213, 225, 0.28)";

type FontWeight = 500 | 700 | 800;

let cachedFonts:
  | Array<{ name: string; data: Buffer; weight: FontWeight; style: "normal" }>
  | null = null;

function loadOgFonts() {
  if (cachedFonts) return cachedFonts;
  const fontDir = path.join(process.cwd(), "src", "app", "_og", "fonts");
  const readFont = (name: string) => fs.readFileSync(path.join(fontDir, name));

  cachedFonts = [
    { name: "Inter", data: readFont("Inter-Medium.ttf"), weight: 500, style: "normal" },
    { name: "Inter", data: readFont("Inter-Bold.ttf"), weight: 700, style: "normal" },
    { name: "Inter", data: readFont("Inter-ExtraBold.ttf"), weight: 800, style: "normal" },
  ];
  return cachedFonts;
}

function ZenithCrestMark() {
  return (
    <div
      style={{
        alignItems: "center",
        background: "linear-gradient(180deg, #162033 0%, #090d16 100%)",
        border: `1.5px solid ${BORDER_STRONG}`,
        borderRadius: 14,
        display: "flex",
        height: 54,
        justifyContent: "center",
        width: 54,
      }}
    >
      <svg width="38" height="38" viewBox="0 0 256 256" fill="none">
        <path
          d="M 18 116 Q 64 42 128 34 Q 192 42 238 116 Q 192 52 128 44 Q 64 52 18 116 Z"
          fill="#94a3b8"
        />
        <path
          d="M 128 10 L 136 56 L 160 66 L 136 76 L 128 104 L 120 76 L 96 66 L 120 56 Z"
          fill="#ffffff"
        />
        <path
          d="M 84 102 L 212 102 L 98 204 L 26 214 L 92 172 L 164 122 L 84 122 L 52 144 Z"
          fill="#f8fafc"
        />
        <path
          d="M 112 204 L 188 204 L 228 160 L 194 178 L 146 178 Z"
          fill="#cbd5e1"
        />
      </svg>
    </div>
  );
}

function HighlightCard({ accent, item }: { accent: string; item: RouteOgHighlight }) {
  return (
    <div
      style={{
        alignItems: "center",
        background: "rgba(15, 23, 42, 0.72)",
        border: `1px solid ${BORDER_SUBTLE}`,
        borderRadius: 14,
        display: "flex",
        gap: 14,
        justifyContent: "space-between",
        padding: "15px 18px",
        width: "100%",
      }}
    >
      <div style={{ alignItems: "center", display: "flex", flex: 1, gap: 12, minWidth: 0 }}>
        <div
          style={{
            background: accent,
            borderRadius: 99,
            display: "flex",
            flexShrink: 0,
            height: 28,
            width: 4,
          }}
        />
        <div style={{ display: "flex", flexDirection: "column", gap: 2, minWidth: 0 }}>
          <span style={{ color: TEXT_MUTED, fontSize: 15, fontWeight: 500 }}>{item.label}</span>
          {item.note ? (
            <span style={{ color: "#64748b", fontSize: 13, fontWeight: 500 }}>{item.note}</span>
          ) : null}
        </div>
      </div>
      <span
        style={{
          color: TEXT_MAIN,
          flexShrink: 0,
          fontSize: 18,
          fontWeight: 700,
          textAlign: "right",
          whiteSpace: "nowrap",
        }}
      >
        {item.value}
      </span>
    </div>
  );
}

export function createRouteOgImage({
  accent,
  description,
  eyebrow,
  stats,
  title,
  panelTag = "TOOLKIT",
  highlights,
}: RouteOgImageInput) {
  const fonts = loadOgFonts();
  const resolvedHighlights: RouteOgHighlight[] =
    highlights && highlights.length > 0
      ? highlights.slice(0, 3)
      : stats.slice(0, 3).map((stat, idx) => ({
          label: idx === 0 ? "Coverage" : idx === 1 ? "Data Engine" : "Profile Sync",
          value: stat,
        }));

  const titleSize = title.length > 20 ? 52 : title.length > 14 ? 58 : 66;

  return new ImageResponse(
    (
      <div
        style={{
          background: "linear-gradient(145deg, #060911 0%, #0b1120 55%, #070b14 100%)",
          color: TEXT_MAIN,
          display: "flex",
          fontFamily: "Inter",
          height: "100%",
          overflow: "hidden",
          padding: 40,
          position: "relative",
          width: "100%",
        }}
      >
        {/* Top-Right Atmospheric Accent Glow */}
        <div
          style={{
            background: `radial-gradient(circle, ${accent}2a 0%, rgba(10,13,20,0) 70%)`,
            display: "flex",
            height: 540,
            position: "absolute",
            right: -80,
            top: -120,
            width: 540,
          }}
        />
        {/* Bottom-Left Cool Nebula Glow */}
        <div
          style={{
            background: "radial-gradient(circle, rgba(56,189,248,0.10) 0%, rgba(10,13,20,0) 72%)",
            bottom: -140,
            display: "flex",
            height: 460,
            left: -80,
            width: 460,
            position: "absolute",
          }}
        />

        {/* Outer Frame Panel */}
        <div
          style={{
            background: "rgba(11, 17, 30, 0.88)",
            border: `1px solid ${BORDER_SUBTLE}`,
            borderRadius: 24,
            display: "flex",
            flexDirection: "column",
            height: "100%",
            justifyContent: "space-between",
            overflow: "hidden",
            padding: "36px 40px",
            position: "relative",
            width: "100%",
          }}
        >
          {/* Mountain Horizon Silhouette Backdrop */}
          <svg
            width="1120"
            height="190"
            viewBox="0 0 1120 190"
            style={{ bottom: 0, left: 0, opacity: 0.36, position: "absolute" }}
          >
            <path
              d="M 0 155 L 180 112 L 360 138 L 570 92 L 760 128 L 940 78 L 1120 118 L 1120 190 L 0 190 Z"
              fill="#172236"
            />
            <path
              d="M 0 174 L 240 142 L 460 165 L 690 124 L 880 150 L 1120 110 L 1120 190 L 0 190 Z"
              fill="#1e293b"
            />
          </svg>

          {/* Header Bar */}
          <div
            style={{
              alignItems: "center",
              display: "flex",
              justifyContent: "space-between",
              position: "relative",
              width: "100%",
            }}
          >
            <div style={{ alignItems: "center", display: "flex", gap: 16 }}>
              <ZenithCrestMark />
              <div style={{ display: "flex", flexDirection: "column", gap: 2 }}>
                <span style={{ color: TEXT_MAIN, fontSize: 22, fontWeight: 700, letterSpacing: -0.3 }}>
                  Zenith Companion
                </span>
                <span style={{ color: TEXT_MUTED, fontSize: 13, fontWeight: 700, letterSpacing: 1.6 }}>
                  UNOFFICIAL IDLEMMO TOOLKIT
                </span>
              </div>
            </div>

            <div
              style={{
                alignItems: "center",
                background: "rgba(15, 23, 42, 0.82)",
                border: `1px solid ${BORDER_SUBTLE}`,
                borderRadius: 999,
                display: "flex",
                gap: 10,
                padding: "10px 18px",
              }}
            >
              <span
                style={{
                  background: "#4ade80",
                  borderRadius: 99,
                  display: "flex",
                  height: 8,
                  width: 8,
                }}
              />
              <span style={{ color: TEXT_SOFT, fontSize: 16, fontWeight: 500 }}>
                zenith-companion.vercel.app
              </span>
            </div>
          </div>

          {/* Center Split Stage */}
          <div
            style={{
              alignItems: "center",
              display: "flex",
              gap: 36,
              position: "relative",
              width: "100%",
            }}
          >
            {/* Left Copy Column */}
            <div style={{ display: "flex", flex: 1, flexDirection: "column", gap: 18 }}>
              <div
                style={{
                  alignItems: "center",
                  alignSelf: "flex-start",
                  background: "rgba(255, 255, 255, 0.04)",
                  border: `1px solid ${accent}55`,
                  borderRadius: 999,
                  display: "flex",
                  gap: 9,
                  padding: "7px 14px",
                }}
              >
                <span
                  style={{
                    background: accent,
                    borderRadius: 99,
                    display: "flex",
                    height: 8,
                    width: 8,
                  }}
                />
                <span
                  style={{
                    color: TEXT_SOFT,
                    fontSize: 14,
                    fontWeight: 700,
                    letterSpacing: 1.6,
                    textTransform: "uppercase",
                  }}
                >
                  {eyebrow}
                </span>
              </div>

              <h1
                style={{
                  color: TEXT_MAIN,
                  fontSize: titleSize,
                  fontWeight: 800,
                  letterSpacing: -1.8,
                  lineHeight: 1.04,
                  margin: 0,
                }}
              >
                {title}
              </h1>

              <p
                style={{
                  color: TEXT_SOFT,
                  fontSize: 21,
                  fontWeight: 500,
                  lineHeight: 1.42,
                  margin: 0,
                  maxWidth: 580,
                }}
              >
                {description}
              </p>
            </div>

            {/* Right Telemetry Summary Card */}
            <div
              style={{
                background: "rgba(16, 21, 34, 0.94)",
                border: `1px solid ${BORDER_STRONG}`,
                borderRadius: 20,
                display: "flex",
                flexDirection: "column",
                flexShrink: 0,
                gap: 12,
                padding: 20,
                width: 425,
              }}
            >
              <div
                style={{
                  alignItems: "center",
                  display: "flex",
                  justifyContent: "space-between",
                  paddingBottom: 6,
                }}
              >
                <span style={{ color: TEXT_MUTED, fontSize: 12, fontWeight: 700, letterSpacing: 1.5 }}>
                  HIGHLIGHTS
                </span>
                <span
                  style={{
                    background: "rgba(36, 47, 71, 0.9)",
                    border: `1px solid ${BORDER_SUBTLE}`,
                    borderRadius: 8,
                    color: TEXT_MAIN,
                    fontSize: 12,
                    fontWeight: 700,
                    letterSpacing: 1.2,
                    padding: "4px 10px",
                  }}
                >
                  {panelTag}
                </span>
              </div>

              {resolvedHighlights.map((item) => (
                <HighlightCard accent={accent} key={item.label} item={item} />
              ))}
            </div>
          </div>

          {/* Bottom Strip */}
          <div
            style={{
              alignItems: "center",
              display: "flex",
              justifyContent: "space-between",
              position: "relative",
              width: "100%",
            }}
          >
            <div style={{ display: "flex", gap: 10 }}>
              {stats.slice(0, 3).map((stat) => (
                <div
                  key={stat}
                  style={{
                    alignItems: "center",
                    background: "rgba(255, 255, 255, 0.04)",
                    border: `1px solid ${BORDER_SUBTLE}`,
                    borderRadius: 10,
                    color: TEXT_SOFT,
                    display: "flex",
                    fontSize: 15,
                    fontWeight: 500,
                    padding: "7px 14px",
                  }}
                >
                  {stat}
                </div>
              ))}
            </div>
            <span style={{ color: TEXT_MUTED, fontSize: 14, fontWeight: 500 }}>
              Astral Slate UI | Profile-Synced Math
            </span>
          </div>
        </div>
      </div>
    ),
    {
      ...routeOgSize,
      fonts,
    },
  );
}
