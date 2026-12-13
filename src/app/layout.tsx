import type { Metadata, Viewport } from "next";
import Script from "next/script";
import "./globals.css";
import "@/styles/seasons/yule.css";
import Sidebar from "@/components/Sidebar";
import ShellHeader from "@/components/ShellHeader";
import SiteFooter from "@/components/SiteFooter";
import { ACTIVE_SEASONAL_EVENT } from "@/lib/seasonal-theme";
import { SeasonalGlobalBackdrop, SeasonalHuntProvider } from "@/components/seasonal";
import shellStyles from "./Shell.module.css";
import ZenithFeedbackController from "@/components/ZenithFeedbackController";
import LocalBackupReminder from "@/components/LocalBackupReminder";
import UsageTracker from "@/components/UsageTracker";
import WebVitalsReporter from "@/components/WebVitalsReporter";
import OfflineSupport from "@/components/OfflineSupport";
import PwaInstallPromptCapture from "@/components/PwaInstallPromptCapture";
import { buildPrePaintInitScript } from "@/lib/profile-starter";

export const metadata: Metadata = {
  metadataBase: new URL("https://zenith-companion.vercel.app"),
  applicationName: "Zenith Companion",
  title: {
    default: "Zenith Companion — IdleMMO Market & Character Tools",
    template: "%s | Zenith Companion",
  },
  description:
    "Profile-aware IdleMMO tools for market checks, skilling routes, item intelligence, combat planning, and world boss decisions.",
  keywords: [
    "IdleMMO",
    "Idle MMO",
    "Zenith Companion",
    "IdleMMO tools",
    "IdleMMO market",
    "IdleMMO profile import",
    "IdleMMO guilds",
    "IdleMMO pets",
    "IdleMMO crafting",
  ],
  authors: [{ name: "Zenith Companion" }],
  creator: "Zenith Companion",
  publisher: "Zenith Companion",
  alternates: {
    canonical: "/",
  },
  openGraph: {
    type: "website",
    url: "https://zenith-companion.vercel.app",
    siteName: "Zenith Companion",
    title: "Zenith Companion — IdleMMO Market & Character Tools",
    description:
      "Profile-aware IdleMMO tools for market checks, skilling routes, item intelligence, combat planning, and world boss decisions.",
  },
  twitter: {
    card: "summary_large_image",
    title: "Zenith Companion — IdleMMO Market & Character Tools",
    description:
      "Profile-aware IdleMMO tools for market checks, skilling routes, item intelligence, combat planning, and world boss decisions.",
  },
  icons: {
    icon: [
      { url: "/icon.svg", type: "image/svg+xml" },
      { url: "/icon-192.png", sizes: "192x192", type: "image/png" },
      { url: "/icon-512.png", sizes: "512x512", type: "image/png" },
    ],
    apple: [{ url: "/apple-icon.png", sizes: "180x180", type: "image/png" }],
  },
  manifest: "/manifest.webmanifest",
  robots: {
    index: true,
    follow: true,
    googleBot: {
      index: true,
      follow: true,
      "max-image-preview": "large",
      "max-snippet": -1,
      "max-video-preview": -1,
    },
  },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  themeColor: "#0a0d14",
  colorScheme: "dark",
};

import { ItemModalProvider } from "@/context/ItemModalContext";
import ItemModalHost from "@/components/ItemModalHost";
import { DataProvider } from "@/context/DataContext";
import { CraftingProvider } from "@/context/CraftingContext";
import { SidebarProvider } from "@/context/SidebarContext";
import { ProfileProvider } from "@/lib/profiles";
import { ToastProvider } from "@/components/ui/Toast";
import MobileBottomDock from "@/components/MobileBottomDock";

const jsonLd = {
  "@context": "https://schema.org",
  "@graph": [
    {
      "@type": "WebSite",
      "@id": "https://zenith-companion.vercel.app/#website",
      "url": "https://zenith-companion.vercel.app",
      "name": "Zenith Companion",
      "alternateName": ["IdleMMO Companion", "Zenith IdleMMO"],
      "description":
        "Profile-aware IdleMMO companion for live market prices, alchemy and skilling profit calculators, best-in-slot gear, dungeon EV, world boss timers, and character syncing.",
      "potentialAction": {
        "@type": "SearchAction",
        "target": {
          "@type": "EntryPoint",
          "urlTemplate": "https://zenith-companion.vercel.app/items?q={search_term_string}",
        },
        "query-input": "required name=search_term_string",
      },
    },
    {
      "@type": "WebApplication",
      "@id": "https://zenith-companion.vercel.app/#webapp",
      "url": "https://zenith-companion.vercel.app",
      "name": "Zenith Companion",
      "applicationCategory": "GameApplication, UtilityApplication",
      "operatingSystem": "All",
      "browserRequirements": "Requires JavaScript. Requires HTML5.",
      "description":
        "Comprehensive web companion and market analytics toolkit for IdleMMO players.",
      "offers": {
        "@type": "Offer",
        "price": "0",
        "priceCurrency": "USD",
      },
      "featureList": [
        "IdleMMO Item Database and Market Price Analytics",
        "IdleMMO Alchemy and Mythic Profit Calculators",
        "IdleMMO Best-in-Slot Gear and Upgrade Planner",
        "IdleMMO Dungeon Drop EV and Shard Calculator",
        "IdleMMO World Boss Timers and Weather Synergies",
        "IdleMMO Live Profile Import and Skill Profit Optimizers",
      ],
    },
  ],
};

const PRE_PAINT_INIT_SCRIPT = buildPrePaintInitScript();

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" data-season={ACTIVE_SEASONAL_EVENT ?? undefined} suppressHydrationWarning>
      <head />
      <body>
        <Script
          id="zenith-pre-paint-init"
          strategy="beforeInteractive"
          dangerouslySetInnerHTML={{ __html: PRE_PAINT_INIT_SCRIPT }}
        />
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }}
        />
        <DataProvider>
          <ProfileProvider>
            <ToastProvider>
              <SeasonalHuntProvider>
                <CraftingProvider>
                  <ItemModalProvider>
                    <ItemModalHost />
                    <SidebarProvider>
                      <div className={`${shellStyles.layoutRoot} layout-root`}>
                        <SeasonalGlobalBackdrop />
                        <Sidebar />
                        <MobileBottomDock />
                        <ZenithFeedbackController />
                        <LocalBackupReminder />
                        <UsageTracker />
                        <WebVitalsReporter />
                        <PwaInstallPromptCapture />
                        <OfflineSupport />
                        <div className={`${shellStyles.mainContent} main-content`}>
                          <ShellHeader />
                          <div className={`${shellStyles.contentWrapper} content-wrapper`}>
                            {children}
                            <SiteFooter />
                            <div id="zenith-live-region" className="sr-only" aria-live="polite" aria-atomic="true" />
                          </div>
                        </div>
                      </div>
                    </SidebarProvider>
                  </ItemModalProvider>
                </CraftingProvider>
              </SeasonalHuntProvider>
            </ToastProvider>
          </ProfileProvider>
        </DataProvider>
      </body>
    </html>
  );
}
