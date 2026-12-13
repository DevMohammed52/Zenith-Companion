import { YuleViewportSnow } from "./YuleAtmosphere";
import styles from "./yule.module.css";

interface YuleCardSnowCapProps {
  variant?: "wide" | "compact";
  className?: string;
}

/**
 * Tactile sculpted top-rim snow accumulation hugging Bento cards and system panels cleanly.
 */
export function YuleCardSnowCap({ variant = "compact", className }: YuleCardSnowCapProps) {
  const gradId = variant === "wide" ? "yuleSnowDriftWide" : "yuleSnowDriftCompact";
  const edgeId = variant === "wide" ? "yuleSnowBellyWide" : "yuleSnowBellyCompact";
  const baseClass = variant === "wide" ? styles.yuleCardSnowWide : styles.yuleCardSnowCompact;

  return (
    <svg
      className={className ? `${baseClass} ${className}` : baseClass}
      viewBox="0 0 600 16"
      preserveAspectRatio="none"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden="true"
    >
      <defs>
        <linearGradient id={gradId} x1="0%" y1="0%" x2="0%" y2="100%">
          <stop offset="0%" stopColor="#f8fafc" stopOpacity="0.94" />
          <stop offset="55%" stopColor="#e0f2fe" stopOpacity="0.88" />
          <stop offset="100%" stopColor="#bae6fd" stopOpacity="0.62" />
        </linearGradient>
        <linearGradient id={edgeId} x1="0%" y1="0%" x2="100%" y2="0%">
          <stop offset="0%" stopColor="rgba(125, 211, 252, 0.28)" />
          <stop offset="50%" stopColor="rgba(224, 242, 254, 0.42)" />
          <stop offset="100%" stopColor="rgba(125, 211, 252, 0.28)" />
        </linearGradient>
      </defs>
      {variant === "wide" ? (
        <>
          <path
            d="M 0 0 L 600 0 L 600 9.5 C 574 11 548 13 516 9.5 C 478 5.5 446 4 412 7.5 C 378 11 334 5.5 292 4.2 C 254 3.2 214 9 172 10.5 C 126 12 88 6.5 48 9.2 C 24 10.8 10 10.5 0 8.5 Z"
            fill={`url(#${gradId})`}
          />
          <path
            d="M 0 8.5 C 10 10.5 24 10.8 48 9.2 C 88 6.5 126 12 172 10.5 C 214 9 254 3.2 292 4.2 C 334 5.5 378 11 412 7.5 C 446 4 478 5.5 516 9.5 C 548 13 574 11 600 9.5"
            stroke={`url(#${edgeId})`}
            strokeWidth="1.2"
          />
        </>
      ) : (
        <>
          <path
            d="M 0 0 L 600 0 L 600 8.8 C 562 11.5 518 7 472 5.2 C 424 3.4 378 9.8 326 8.2 C 276 6.8 232 3.8 184 6.5 C 132 9.4 76 12.2 34 8.5 C 16 7 6 8.2 0 9 Z"
            fill={`url(#${gradId})`}
          />
          <path
            d="M 0 9 C 6 8.2 16 7 34 8.5 C 76 12.2 132 9.4 184 6.5 C 232 3.8 276 6.8 326 8.2 C 378 9.8 424 3.4 472 5.2 C 518 7 562 11.5 600 8.8"
            stroke={`url(#${edgeId})`}
            strokeWidth="1.2"
          />
        </>
      )}
    </svg>
  );
}

/**
 * Delicate frosted snow shelf & crystalline star accent integrated across Sidebar's header seam
 * so it enhances typography cleanly rather than crowding the brand icon corner.
 */
export function YuleSidebarBrandFrost() {
  return (
    <>
      <svg
        className={styles.yuleSidebarBrandCrystal}
        viewBox="0 0 64 56"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        aria-hidden="true"
      >
        <g transform="translate(38 22)" stroke="rgba(186, 230, 253, 0.28)" strokeWidth="1.05" strokeLinecap="round">
          <line x1="0" y1="-12" x2="0" y2="12" />
          <line x1="-10.4" y1="-6" x2="10.4" y2="6" />
          <line x1="-10.4" y1="6" x2="10.4" y2="-6" />
          <path d="M -2.5 -7.5 L 0 -5 L 2.5 -7.5 M -2.5 7.5 L 0 5 L 2.5 7.5" />
        </g>
        <circle cx="14" cy="14" r="1.4" fill="rgba(224, 242, 254, 0.35)" />
        <circle cx="52" cy="40" r="1.1" fill="rgba(110, 231, 183, 0.32)" />
      </svg>
      <svg
        className={styles.yuleSidebarBrandSnowSill}
        viewBox="0 0 260 10"
        preserveAspectRatio="none"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        aria-hidden="true"
      >
        <path
          d="M 0 10 L 0 5.5 C 22 4 44 6.5 68 4.2 C 94 2 124 6.8 156 5 C 188 3.2 218 6.4 260 4.5 L 260 10 Z"
          fill="rgba(224, 242, 254, 0.22)"
        />
        <path
          d="M 0 5.5 C 22 4 44 6.5 68 4.2 C 94 2 124 6.8 156 5 C 188 3.2 218 6.4 260 4.5"
          stroke="rgba(240, 249, 255, 0.55)"
          strokeWidth="1"
        />
      </svg>
    </>
  );
}

/**
 * Quiet nocturnal frosted boreal pine treeline grounding the bottom of the expanded Sidebar.
 */
export function YuleSidebarBottomVista() {
  return (
    <div className={styles.yuleSidebarBottomWrap} aria-hidden="true">
      <svg
        className={styles.yuleSidebarBottomSvg}
        viewBox="0 0 260 54"
        preserveAspectRatio="xMidYMax slice"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
      >
        <defs>
          <linearGradient id="yuleSidebarMist" x1="0%" y1="0%" x2="0%" y2="100%">
            <stop offset="0%" stopColor="rgba(56, 189, 248, 0)" />
            <stop offset="65%" stopColor="rgba(52, 211, 153, 0.08)" />
            <stop offset="100%" stopColor="rgba(186, 230, 253, 0.14)" />
          </linearGradient>
        </defs>
        <rect x="0" y="0" width="260" height="54" fill="url(#yuleSidebarMist)" />
        {/* Layered unstretched spruce trees + distant mountain */}
        <path
          d="M 0 54 L 0 38 L 28 24 L 58 40 L 106 20 L 154 38 L 204 22 L 260 36 L 260 54 Z"
          fill="rgba(10, 28, 42, 0.58)"
        />
        <g fill="#0c3128">
          <polygon points="18,54 28,28 38,54" />
          <polygon points="15,44 28,22 41,44" />
          <polygon points="44,54 53,32 62,54" />
          <polygon points="196,54 206,26 216,54" />
          <polygon points="193,42 206,20 219,42" />
          <polygon points="222,54 234,24 246,54" />
          <polygon points="218,40 234,16 250,40" />
        </g>
        {/* Subtle snow ridge caps & warm cottage light */}
        <path
          d="M 21 30 L 28 22 L 35 30 M 199 28 L 206 20 L 213 28 M 225 26 L 234 16 L 243 26"
          stroke="rgba(224, 242, 254, 0.52)"
          strokeWidth="1.2"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <circle cx="136" cy="40" r="5" fill="rgba(245, 158, 11, 0.18)" />
        <circle cx="136" cy="40" r="1.4" fill="rgba(254, 240, 138, 0.85)" />
      </svg>
    </div>
  );
}

/**
 * Multi-ridge sculpted top snowbank & unstretched corner pine accents for SiteFooter.
 */
export function YuleFooterArt() {
  return (
    <div className={styles.yuleFooterLayer} aria-hidden="true">
      {/* Layered 3D snowbank resting along upper footer border */}
      <svg
        className={styles.yuleFooterSnowDrift}
        viewBox="0 0 1200 22"
        preserveAspectRatio="none"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
      >
        <defs>
          <linearGradient id="yuleFooterSnowGrad" x1="0%" y1="0%" x2="0%" y2="100%">
            <stop offset="0%" stopColor="#ffffff" stopOpacity="0.96" />
            <stop offset="55%" stopColor="#e0f2fe" stopOpacity="0.9" />
            <stop offset="100%" stopColor="#bae6fd" stopOpacity="0.68" />
          </linearGradient>
        </defs>
        {/* Back pale-glacier snowbank mound giving relief depth */}
        <path
          d="M 0 0 L 1200 0 L 1200 13 C 1130 16 1056 19.5 980 14.5 C 896 9 814 7.5 734 12 C 656 16.5 568 7.5 486 6.5 C 406 5.5 328 14 252 16 C 174 18 92 9.5 0 13.5 Z"
          fill="rgba(147, 197, 253, 0.36)"
        />
        {/* Crisp sunlit top snow ridge */}
        <path
          d="M 0 0 L 1200 0 L 1200 9.5 C 1138 12.5 1072 15.5 996 10.8 C 918 6 836 5 752 8.8 C 674 12.4 584 5.2 500 4.5 C 420 3.8 340 11.2 264 12.5 C 186 14 102 6.8 0 10.5 Z"
          fill="url(#yuleFooterSnowGrad)"
        />
        <path
          d="M 0 10.5 C 102 6.8 186 14 264 12.5 C 340 11.2 420 3.8 500 4.5 C 584 5.2 674 12.4 752 8.8 C 836 5 918 6 996 10.8 C 1072 15.5 1138 12.5 1200 9.5"
          stroke="rgba(248, 250, 252, 0.65)"
          strokeWidth="1.2"
        />
      </svg>

      {/* Proportional unstretched winter evergreen cluster on bottom-right corner */}
      <svg
        className={styles.yuleFooterCornerRight}
        viewBox="0 0 140 64"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
      >
        <g opacity="0.55">
          <polygon points="48,64 62,24 76,64" fill="#0d352a" />
          <polygon points="44,48 62,14 80,48" fill="#134a3b" />
          <polygon points="82,64 102,14 122,64" fill="#0f3d30" />
          <polygon points="76,44 102,4 128,44" fill="#185b48" />
          <path
            d="M 54 26 L 62 14 L 70 26 M 89 24 L 102 4 L 115 24"
            stroke="rgba(224, 242, 254, 0.58)"
            strokeWidth="1.5"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <circle cx="96" cy="30" r="1.8" fill="#fef08a" />
          <circle cx="109" cy="40" r="1.6" fill="#fde047" />
        </g>
      </svg>
    </div>
  );
}

/**
 * Subtle 6-branch winter snowflake crystal for brand headings or lockups.
 */
export function YuleCrystalBadgeIcon({ className }: { className?: string }) {
  return (
    <svg
      className={className}
      width="14"
      height="14"
      viewBox="0 0 24 24"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden="true"
    >
      <g stroke="#bae6fd" strokeWidth="1.6" strokeLinecap="round">
        <line x1="12" y1="2" x2="12" y2="22" />
        <line x1="3.34" y1="7" x2="20.66" y2="17" />
        <line x1="3.34" y1="17" x2="20.66" y2="7" />
        <path d="M 9.5 5.5 L 12 8 L 14.5 5.5 M 9.5 18.5 L 12 16 L 14.5 18.5" />
      </g>
      <circle cx="12" cy="12" r="2" fill="#f0f9ff" />
    </svg>
  );
}

/**
 * Boreal evergreen pine corner swags, sculpted fresh snow crown, holly berries, warm hearth lantern
 * lights, and carved 6-branch snow crystal for the Yule hero showcase banner.
 */
export function YuleHeroFiligree() {
  return (
    <div className={styles.yuleHeroFiligreeLayer} aria-hidden="true">
      <svg
        className={styles.yuleHeroSnowCrown}
        viewBox="0 0 1200 24"
        preserveAspectRatio="none"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
      >
        <defs>
          <linearGradient id="yuleHeroSnowGrad" x1="0%" y1="0%" x2="0%" y2="100%">
            <stop offset="0%" stopColor="#ffffff" stopOpacity="0.96" />
            <stop offset="62%" stopColor="#e0f2fe" stopOpacity="0.88" />
            <stop offset="100%" stopColor="#bae6fd" stopOpacity="0.58" />
          </linearGradient>
        </defs>
        <path
          d="M 0 0 L 1200 0 L 1200 13.5 C 1152 17 1106 20 1044 13.5 C 984 7.5 918 6 846 10.2 C 774 14.2 696 6.2 612 5 C 534 3.8 456 12 378 13.5 C 296 15 224 7.5 148 11.8 C 86 15.2 42 15.8 0 12.5 Z"
          fill="url(#yuleHeroSnowGrad)"
        />
      </svg>

      <svg
        className={styles.yulePineLeft}
        viewBox="0 0 210 108"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
      >
        <defs>
          <radialGradient id="yuleLanternLeft" cx="50%" cy="50%" r="50%">
            <stop offset="0%" stopColor="#fef08a" stopOpacity="0.98" />
            <stop offset="45%" stopColor="#f59e0b" stopOpacity="0.45" />
            <stop offset="100%" stopColor="#f59e0b" stopOpacity="0" />
          </radialGradient>
        </defs>
        <path
          d="M 0 2 C 32 8 64 14 102 10 C 84 18 68 20 50 18 C 70 28 84 36 106 36 C 84 42 62 39 42 32 C 56 46 66 56 80 62 C 58 58 40 48 26 36 C 32 54 36 72 44 86 C 24 74 12 56 6 38 C 4 56 6 70 10 82 L 0 72 Z"
          fill="#0c3a2d"
        />
        <path
          d="M 0 0 C 38 4 78 6 126 3 C 106 11 86 13 64 10 C 86 19 102 22 122 19 C 98 27 72 26 48 20 C 66 34 80 42 98 44 C 74 44 50 36 30 24 C 42 42 48 56 58 68 C 36 58 20 42 10 26 L 0 38 Z"
          fill="#155744"
        />
        <path
          d="M 2 2 C 44 4 90 5 140 2 C 118 9 94 10 72 7 C 96 15 118 15 134 12 C 110 19 86 18 64 13 C 80 24 94 28 108 28 C 86 29 66 24 46 16 L 16 14 Z"
          fill="#1e755b"
        />
        <path
          d="M 6 3 C 42 5 88 5 136 2.5 C 122 6.5 96 7.5 72 5.5 M 48 16 C 72 22 96 24 114 20 M 22 30 C 36 44 50 54 66 58"
          stroke="rgba(224, 242, 254, 0.72)"
          strokeWidth="2.1"
          strokeLinecap="round"
        />
        <circle cx="28" cy="18" r="3.1" fill="#e11d48" />
        <circle cx="34" cy="21" r="2.7" fill="#be123c" />
        <circle cx="29" cy="24" r="2.5" fill="#f43f5e" />
        <circle cx="27.3" cy="17" r="0.9" fill="#ffe4e6" />
        <g className={styles.yuleLanternPulse}>
          <circle cx="78" cy="14" r="11" fill="url(#yuleLanternLeft)" />
          <circle cx="78" cy="14" r="2.6" fill="#fef9c3" />
          <circle cx="48" cy="40" r="10" fill="url(#yuleLanternLeft)" />
          <circle cx="48" cy="40" r="2.3" fill="#fef08a" />
          <circle cx="18" cy="54" r="9" fill="url(#yuleLanternLeft)" />
          <circle cx="18" cy="54" r="2.1" fill="#fde047" />
        </g>
      </svg>

      <svg
        className={styles.yulePineRight}
        viewBox="0 0 210 108"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
      >
        <defs>
          <radialGradient id="yuleLanternRight" cx="50%" cy="50%" r="50%">
            <stop offset="0%" stopColor="#fef08a" stopOpacity="0.98" />
            <stop offset="45%" stopColor="#f59e0b" stopOpacity="0.45" />
            <stop offset="100%" stopColor="#f59e0b" stopOpacity="0" />
          </radialGradient>
        </defs>
        <g transform="translate(210 0) scale(-1 1)">
          <path
            d="M 0 2 C 32 8 64 14 102 10 C 84 18 68 20 50 18 C 70 28 84 36 106 36 C 84 42 62 39 42 32 C 56 46 66 56 80 62 C 58 58 40 48 26 36 C 32 54 36 72 44 86 C 24 74 12 56 6 38 C 4 56 6 70 10 82 L 0 72 Z"
            fill="#0c3a2d"
          />
          <path
            d="M 0 0 C 38 4 78 6 126 3 C 106 11 86 13 64 10 C 86 19 102 22 122 19 C 98 27 72 26 48 20 C 66 34 80 42 98 44 C 74 44 50 36 30 24 C 42 42 48 56 58 68 C 36 58 20 42 10 26 L 0 38 Z"
            fill="#155744"
          />
          <path
            d="M 2 2 C 44 4 90 5 140 2 C 118 9 94 10 72 7 C 96 15 118 15 134 12 C 110 19 86 18 64 13 C 80 24 94 28 108 28 C 86 29 66 24 46 16 L 16 14 Z"
            fill="#1e755b"
          />
          <path
            d="M 6 3 C 42 5 88 5 136 2.5 C 122 6.5 96 7.5 72 5.5 M 48 16 C 72 22 96 24 114 20 M 22 30 C 36 44 50 54 66 58"
            stroke="rgba(224, 242, 254, 0.72)"
            strokeWidth="2.1"
            strokeLinecap="round"
          />
          <circle cx="32" cy="19" r="3" fill="#e11d48" />
          <circle cx="38" cy="22" r="2.5" fill="#be123c" />
          <circle cx="31" cy="18" r="0.9" fill="#ffe4e6" />
          <g className={styles.yuleLanternPulse}>
            <circle cx="84" cy="15" r="11" fill="url(#yuleLanternRight)" />
            <circle cx="84" cy="15" r="2.6" fill="#fef9c3" />
            <circle cx="52" cy="39" r="10" fill="url(#yuleLanternRight)" />
            <circle cx="52" cy="39" r="2.2" fill="#fef08a" />
          </g>
        </g>
        <g transform="translate(88 42)" stroke="rgba(224, 242, 254, 0.56)" strokeWidth="1.2" strokeLinecap="round">
          <line x1="0" y1="-16" x2="0" y2="16" />
          <line x1="-13.8" y1="-8" x2="13.8" y2="8" />
          <line x1="-13.8" y1="8" x2="13.8" y2="-8" />
          <path d="M -3.5 -10 L 0 -6.5 L 3.5 -10 M -3.5 10 L 0 6.5 L 3.5 10" />
          <path d="M -10 -2 L -5.6 -3.2 L -6.8 -7.6 M 10 2 L 5.6 3.2 L 6.8 7.6" />
          <path d="M -10 2 L -5.6 3.2 L -6.8 7.6 M 10 -2 L 5.6 -3.2 L 6.8 -7.6" />
          <circle cx="0" cy="0" r="2.2" fill="rgba(248, 250, 252, 0.75)" stroke="none" />
        </g>
      </svg>
    </div>
  );
}

/**
 * Full-viewport fixed winter atmosphere mounted once in RootLayout so all routes share northern
 * lights, starry skies, pine skyline, and behind-cards drifting snowfall (`z-index: 0`).
 */
export function YulePageBackdrop() {
  return (
    <div className={styles.yuleBackdropRoot} aria-hidden="true">
      <div className={styles.yuleAuroraDome} />
      <div className={styles.yuleAuroraVeil} />
      <svg
        className={styles.yuleStarfield}
        viewBox="0 0 1440 460"
        preserveAspectRatio="xMidYMin slice"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
      >
        <g fill="rgba(224, 242, 254, 0.72)">
          <circle cx="96" cy="42" r="1.2" />
          <circle cx="212" cy="96" r="1" />
          <circle cx="338" cy="28" r="1.4" />
          <circle cx="468" cy="84" r="0.9" />
          <circle cx="592" cy="48" r="1.3" />
          <circle cx="740" cy="24" r="1.5" />
          <circle cx="886" cy="76" r="1" />
          <circle cx="1018" cy="38" r="1.4" />
          <circle cx="1164" cy="92" r="1.1" />
          <circle cx="1294" cy="36" r="1.3" />
          <circle cx="1396" cy="68" r="1" />
        </g>
        <g fill="rgba(186, 230, 253, 0.58)">
          <path d="M 338 20 L 339.4 26.6 L 346 28 L 339.4 29.4 L 338 36 L 336.6 29.4 L 330 28 L 336.6 26.6 Z" />
          <path d="M 1018 30 L 1019.4 36.6 L 1026 38 L 1019.4 39.4 L 1018 46 L 1016.6 39.4 L 1010 38 L 1016.6 36.6 Z" />
        </g>
      </svg>

      <YuleViewportSnow className={styles.yuleViewportSnow} />

      <svg
        className={styles.yuleHorizonSilhouettes}
        viewBox="0 0 1440 160"
        preserveAspectRatio="none"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
      >
        <path
          d="M0 160 L0 112 L24 72 L46 106 L72 52 L98 100 L126 68 L154 108 L194 84 L238 118 L312 104 L394 128 L520 134 L680 124 L820 136 L980 120 L1080 128 L1158 92 L1196 118 L1246 58 L1286 108 L1334 46 L1374 102 L1412 68 L1440 98 L1440 160 Z"
          fill="rgba(7, 20, 28, 0.78)"
        />
        <path
          d="M0 160 L0 130 L42 102 L76 126 L124 94 L168 134 L250 126 L368 142 L560 146 L860 142 L1060 138 L1212 114 L1264 134 L1342 90 L1394 128 L1440 106 L1440 160 Z"
          fill="rgba(4, 12, 20, 0.88)"
        />
      </svg>
    </div>
  );
}
