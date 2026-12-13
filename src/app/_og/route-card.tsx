import fs from "node:fs";
import path from "node:path";
import { ImageResponse } from "next/og";

export const routeOgSize = {
  width: 1200,
  height: 630,
};

export type RouteOgImageInput = {
  accent: string;
  title: string;
  description: string;
  isHome?: boolean;
};

const TEXT_MAIN = "#f8fafc";
const TEXT_BODY = "#cbd5e1";
const TEXT_MUTED = "#94a3b8";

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

function ZenithCrest({ size, accent }: { size: number; accent?: string }) {
  return (
    <svg width={size} height={size} viewBox="0 0 256 256" fill="none">
      <path
        d="M 18 116 Q 64 42 128 34 Q 192 42 238 116 Q 192 52 128 44 Q 64 52 18 116 Z"
        fill={accent ?? "#94a3b8"}
        opacity={accent ? 0.78 : 0.9}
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
  );
}

function HorizonBackdrop() {
  return (
    <svg
      width="1200"
      height="630"
      viewBox="0 0 1200 630"
      fill="none"
      style={{ left: 0, position: "absolute", top: 0 }}
    >
      {/* Subtle night sky stars */}
      <circle cx="142" cy="96" r="1.5" fill="#e2e8f0" opacity={0.28} />
      <circle cx="388" cy="68" r="1.5" fill="#e2e8f0" opacity={0.22} />
      <circle cx="640" cy="110" r="1.5" fill="#e2e8f0" opacity={0.25} />
      <circle cx="812" cy="84" r="2" fill="#f8fafc" opacity={0.35} />
      <circle cx="1068" cy="128" r="1.5" fill="#e2e8f0" opacity={0.3} />
      <path
        d="M 756 154 L 759 164 L 769 167 L 759 170 L 756 180 L 753 170 L 743 167 L 753 164 Z"
        fill="#f8fafc"
        opacity={0.42}
      />
      <path
        d="M 1096 226 L 1098 233 L 1105 235 L 1098 237 L 1096 244 L 1094 237 L 1087 235 L 1094 233 Z"
        fill="#f8fafc"
        opacity={0.34}
      />

      {/* Layered mountain horizon */}
      <path
        d="M 0 544 L 190 472 L 395 520 L 620 444 L 835 504 L 1035 426 L 1200 482 L 1200 630 L 0 630 Z"
        fill="#0f172a"
        opacity={0.72}
      />
      <path
        d="M 0 584 L 255 524 L 510 562 L 770 492 L 990 542 L 1200 496 L 1200 630 L 0 630 Z"
        fill="#162136"
        opacity={0.56}
      />
    </svg>
  );
}

export function createRouteOgImage({
  accent,
  title,
  description,
  isHome = false,
}: RouteOgImageInput) {
  const fonts = loadOgFonts();
  const titleSize = title.length > 17 ? 66 : title.length > 13 ? 76 : 84;

  return new ImageResponse(
    (
      <div
        style={{
          background: "linear-gradient(150deg, #050810 0%, #0a1120 55%, #060912 100%)",
          color: TEXT_MAIN,
          display: "flex",
          flexDirection: "column",
          fontFamily: "Inter",
          height: "100%",
          justifyContent: "space-between",
          overflow: "hidden",
          padding: "68px 80px",
          position: "relative",
          width: "100%",
        }}
      >
        {/* Atmospheric tint anchored behind the crest */}
        <div
          style={{
            background: `radial-gradient(circle, ${accent}24 0%, ${accent}0a 42%, rgba(6, 9, 17, 0) 72%)`,
            display: "flex",
            height: 640,
            position: "absolute",
            right: -60,
            top: -50,
            width: 640,
          }}
        />
        <div
          style={{
            background: "radial-gradient(circle, rgba(56, 189, 248, 0.08) 0%, rgba(6, 9, 17, 0) 70%)",
            bottom: -180,
            display: "flex",
            height: 440,
            left: -120,
            position: "absolute",
            width: 680,
          }}
        />

        <HorizonBackdrop />

        {/* Spacer keeps hero centered cleanly */}
        <div style={{ display: "flex", height: 24 }} />

        {/* Center Typography + Crest */}
        <div
          style={{
            alignItems: "center",
            display: "flex",
            gap: 48,
            justifyContent: "space-between",
            position: "relative",
            width: "100%",
          }}
        >
          <div
            style={{
              display: "flex",
              flex: 1,
              flexDirection: "column",
              gap: 22,
              justifyContent: "center",
              maxWidth: 710,
            }}
          >
            <h1
              style={{
                color: TEXT_MAIN,
                fontSize: titleSize,
                fontWeight: 800,
                letterSpacing: -2.4,
                lineHeight: 1.03,
                margin: 0,
              }}
            >
              {title}
            </h1>
            <p
              style={{
                color: TEXT_BODY,
                fontSize: 28,
                fontWeight: 500,
                lineHeight: 1.4,
                margin: 0,
                maxWidth: 640,
              }}
            >
              {description}
            </p>
          </div>

          <div
            style={{
              alignItems: "center",
              display: "flex",
              flexShrink: 0,
              height: 290,
              justifyContent: "center",
              width: 290,
            }}
          >
            <ZenithCrest size={280} accent={accent} />
          </div>
        </div>

        {/* Quiet bottom signature */}
        <div
          style={{
            alignItems: "center",
            display: "flex",
            gap: 14,
            position: "relative",
          }}
        >
          {isHome ? (
            <span style={{ color: TEXT_MUTED, fontSize: 20, fontWeight: 500 }}>
              zenith-companion.vercel.app
            </span>
          ) : (
            <div style={{ alignItems: "center", display: "flex", gap: 14 }}>
              <ZenithCrest size={24} accent={accent} />
              <span style={{ color: TEXT_BODY, fontSize: 20, fontWeight: 700 }}>
                Zenith Companion
              </span>
              <span
                style={{
                  background: "rgba(148, 163, 184, 0.35)",
                  display: "flex",
                  height: 18,
                  width: 1,
                }}
              />
              <span style={{ color: TEXT_MUTED, fontSize: 19, fontWeight: 500 }}>
                zenith-companion.vercel.app
              </span>
            </div>
          )}
        </div>
      </div>
    ),
    {
      ...routeOgSize,
      fonts,
    },
  );
}
