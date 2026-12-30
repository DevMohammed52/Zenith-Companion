import { expect, type BrowserContext, type Page, test } from "@playwright/test";

type PreferenceSeed = {
  desktopNavigationStyle?: "sidebar" | "dock";
  inAppNotifications?: boolean;
  mobileCommandTriggerSide?: "left" | "right";
  mobileNavigationStyle?: "standard" | "command";
  theme?: "ember" | "forest" | "arcane" | "frost";
};

type InstallPromptEventStub = Event & {
  prompt: () => Promise<void>;
  userChoice: Promise<{
    outcome: "accepted" | "dismissed";
    platform: string;
  }>;
};

type WindowWithZenithInstallPrompt = Window & {
  __zenithInstallPromptEvent?: InstallPromptEventStub | null;
};

const defaultPreferenceSeed: PreferenceSeed = {
  desktopNavigationStyle: "sidebar",
  inAppNotifications: false,
  theme: "ember",
};

async function seedBrowserState(context: BrowserContext, preferences: PreferenceSeed = {}) {
  await context.addInitScript((preferenceSeed) => {
    window.localStorage.setItem("zenith_disable_analytics", "true");
    window.localStorage.setItem("zenith.firstRunSetup.dismissed.v1", new Date().toISOString());
    window.localStorage.setItem("zenith.tips.snoozedUntil.v1", String(Date.now() + 24 * 60 * 60 * 1000));
    window.localStorage.setItem("zenith.tips.seenPages.v1", JSON.stringify(["/", "/items", "/settings", "/profiles"]));
    window.localStorage.setItem("zenith.localBackupReminder.lastShown.v1", String(Date.now()));
    window.localStorage.setItem("zenith_preferences", JSON.stringify(preferenceSeed));
  }, { ...defaultPreferenceSeed, ...preferences });
}

async function installImportSafetyRoutes(page: Page) {
  await page.route("**/api/profile-import/start", async (route) => {
    await route.fulfill({
      contentType: "application/json",
      status: 400,
      body: JSON.stringify({
        error: {
          code: "smoke_blocked",
          message: "Smoke blocked live import.",
        },
      }),
    });
  });
  await page.route("**/api/profile-import/status/**", async (route) => {
    await route.fulfill({
      contentType: "application/json",
      status: 400,
      body: JSON.stringify({
        error: {
          code: "smoke_blocked",
          message: "Smoke blocked live import status.",
        },
      }),
    });
  });
  await page.route("https://zenith-profile-import.devmohammed52.workers.dev/**", async (route) => {
    await route.abort();
  });
}

test.describe("core product flows", () => {
  test.beforeEach(async ({ context }) => {
    await seedBrowserState(context);
  });

  test("global search opens a core tool route", async ({ page }) => {
    await page.goto("/", { waitUntil: "domcontentloaded" });

    await page.getByRole("button", { name: "Open global search" }).click();
    const palette = page.getByRole("dialog", { name: "Global search" });
    await expect(palette).toBeVisible();

    const searchInput = palette.getByRole("combobox", {
      name: "Search tools, items, recipes, enemies, and lore",
    });
    await expect(searchInput).toBeFocused();
    await searchInput.fill("Skill Profit Finder");
    await palette
      .getByRole("option", { name: /^Skill Profit Finder\. Skill routes, tools, buffs, and prices\. Page\.$/ })
      .click();

    await expect(page).toHaveURL(/\/skill-profit$/);
    await expect(page.getByRole("main", { name: "Skill Profit Planner" })).toBeVisible();
  });

  test("item database search opens and closes item details", async ({ page }) => {
    await page.goto("/items", { waitUntil: "domcontentloaded" });
    await expect(page.getByRole("heading", { name: /Item Directory/ })).toBeVisible();
    await expect(page.getByText(/Showing 1–\d+ of/).first()).toBeVisible();

    const searchBox = page.getByRole("searchbox", { name: "Search items" });
    await searchBox.fill("Weapon Upgrade Stone");
    await expect(searchBox).toHaveValue("Weapon Upgrade Stone");
    await page.getByRole("button", { name: /Open Weapon Upgrade Stone (item )?details/ }).click();

    const modal = page.getByRole("dialog", { name: "Weapon Upgrade Stone" });
    await expect(modal).toBeVisible({ timeout: 15000 });
    await expect(modal.getByRole("status", { name: "Loading item details" })).toHaveCount(0);
    await expect(modal.getByText(/^premium$/i)).toBeVisible();
    await expect(modal.getByRole("link", { name: /Buy on Market|Inspect in Game/i })).toHaveAttribute(
      "href",
      /web\.idle-mmo\.com\/item\/inspect\/XjEaOeBkLadJYlGwxVPq/,
    );

    await modal.getByRole("button", { name: "Close dialog" }).click();
    await expect(modal).toBeHidden();
  });

  test("profile import validation blocks invalid hashes before any live request", async ({ page }) => {
    await installImportSafetyRoutes(page);
    const startRequests: string[] = [];
    page.on("request", (request) => {
      if (request.url().includes("/api/profile-import/start")) startRequests.push(request.url());
    });

    await page.goto("/profiles#profile-transfer", { waitUntil: "domcontentloaded" });

    const importPanel = page.locator("#profile-transfer");
    await expect(importPanel.getByRole("heading", { name: "Import from IdleMMO" })).toBeVisible();
    await expect(importPanel.locator(".profile-turnstile")).toHaveCount(0);

    const hashInput = importPanel.getByLabel("Character ID or profile link");
    await hashInput.fill("https://example.com/profile/not-a-hash");
    await importPanel.getByRole("button", { name: "Start import" }).click();

    await expect(importPanel.locator("#profile-live-import-error")).toContainText(
      "That link does not contain a valid IdleMMO character ID.",
    );
    await expect(hashInput).toHaveAttribute("aria-invalid", "true");
    expect(startRequests).toEqual([]);
  });

  test("settings persist preference changes and expose install/offline controls", async ({ page }, testInfo) => {
    test.skip(!/desktop/i.test(testInfo.project.name), "Settings persistence smoke runs once on desktop.");

    await page.goto("/settings", { waitUntil: "load" });
    await page.waitForTimeout(400);

    const memberTab = page.getByRole("tab", { name: "Active Member (12% Tax)" });
    await memberTab.click();
    await expect(memberTab).toHaveAttribute("aria-selected", "true");
    await expect.poll(async () => page.evaluate(() => JSON.parse(window.localStorage.getItem("zenith_preferences") || "{}").membership))
      .toBe(true);

    const installPanel = page.locator(".settings-install-panel");
    await expect(installPanel.getByRole("heading", { name: "Install App" })).toBeVisible();
    await expect(installPanel.getByText("Manual install", { exact: true })).toBeVisible();
    await expect(installPanel.getByRole("button", { name: "Install Zenith Companion as an app" })).toBeDisabled();

    await page.evaluate(() => {
      const event = new Event("beforeinstallprompt") as InstallPromptEventStub;
      event.prompt = async () => {};
      event.userChoice = Promise.resolve({ outcome: "dismissed", platform: "web" });
      (window as WindowWithZenithInstallPrompt).__zenithInstallPromptEvent = event;
      window.dispatchEvent(new Event("zenith-install-prompt-change"));
    });
    await expect(installPanel.getByText("Ready to install", { exact: true })).toBeVisible();
    await installPanel.getByRole("button", { name: "Install Zenith Companion as an app" }).click();
    await expect(installPanel.getByText("Manual install", { exact: true })).toBeVisible();
    await expect(installPanel.getByRole("button", { name: "Install Zenith Companion as an app" })).toBeDisabled();
    await expect.poll(async () => page.evaluate(() => (window as WindowWithZenithInstallPrompt).__zenithInstallPromptEvent ?? null))
      .toBeNull();

    const dataCachePanel = page.locator(".settings-panel-wide", { hasText: "Data Cache" });
    await expect(dataCachePanel.getByText("Offline bundle")).toBeVisible();
    await expect(dataCachePanel.getByText("Browser storage")).toBeVisible();
    await expect(dataCachePanel.getByText("Cached entries")).toBeVisible();
    await expect(dataCachePanel.getByText("Run check")).toBeVisible();
    await expect(dataCachePanel.getByRole("button", { name: "Refresh offline data" })).toBeVisible();
    await expect(dataCachePanel.getByRole("button", { name: "Clear offline cache" })).toBeVisible();
    await dataCachePanel.getByRole("button", { name: "Count cached files" }).click();
    await expect(dataCachePanel.getByText(/Offline cache entries counted\.|Offline support is active\./)).toBeVisible();
  });

  test("offline fallback document remains usable", async ({ page }) => {
    await page.goto("/offline.html", { waitUntil: "domcontentloaded" });

    await expect(page.getByRole("heading", { name: "You are offline" })).toBeVisible();
    await expect(page.getByRole("region", { name: "Offline details" })).toContainText("No public data was refreshed.");
    await expect(page.getByRole("button", { name: "Try again" })).toBeVisible();
    await expect(page.getByRole("link", { name: "Open dashboard" })).toHaveAttribute("href", "/");
  });

  test("mobile navigation menu opens the item database", async ({ page }, testInfo) => {
    test.skip(!/mobile/i.test(testInfo.project.name), "Mobile navigation smoke runs in the mobile project.");

    await page.goto("/", { waitUntil: "domcontentloaded" });
    await page.getByRole("button", { name: "Open navigation menu" }).click();

    const sidebar = page.locator("#app-sidebar");
    await expect(sidebar).toBeVisible();
    await sidebar.getByRole("link", { name: "Items Database" }).click();

    await expect(page).toHaveURL(/\/items$/);
  });
});
