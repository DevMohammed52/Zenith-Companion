import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { QUICK_IMPORT_OPEN_EVENT, extractCharacterHashInput } from "@/lib/live-import-storage";

describe("onboarding quick import & hash extraction", () => {
  it("accepts bare character IDs and strips whitespace and zero-width characters", () => {
    expect(extractCharacterHashInput("  \u200BjVDJez3LDzdPJNKWO08G\uFEFF  ")).toEqual({
      ok: true,
      hash: "jVDJez3LDzdPJNKWO08G",
      extractedFromUrl: false,
    });
  });

  it("extracts character IDs from IdleMMO profile and character links", () => {
    expect(extractCharacterHashInput("https://web.idle-mmo.com/profile/jVDJez3LDzdPJNKWO08G")).toEqual({
      ok: true,
      hash: "jVDJez3LDzdPJNKWO08G",
      extractedFromUrl: true,
    });
    expect(
      extractCharacterHashInput("https://idle-mmo.com/character/Abc_123-XYZ9?tab=skills#stats"),
    ).toEqual({
      ok: true,
      hash: "Abc_123-XYZ9",
      extractedFromUrl: true,
    });
  });

  it("rejects empty input, short IDs, non-IdleMMO domains, and invalid links", () => {
    expect(extractCharacterHashInput("   ").ok).toBe(false);
    expect(extractCharacterHashInput("abc").ok).toBe(false);
    expect(extractCharacterHashInput("https://example.com/profile/jVDJez3LDzdPJNKWO08G").ok).toBe(false);
    expect(extractCharacterHashInput("https://web.idle-mmo.com/@D3vxGh0st").ok).toBe(false);
    expect(extractCharacterHashInput("https://web.idle-mmo.com/item/inspect/jVDJez3LDzdPJNKWO08G").ok).toBe(false);
    expect(extractCharacterHashInput("not/a/valid/id").ok).toBe(false);
  });

  it("keeps onboarding components clean and within file caps", () => {
    expect(QUICK_IMPORT_OPEN_EVENT).toBe("zenith-open-quick-import");

    const root = process.cwd();
    const files = [
      "src/components/CharacterIdHelp.tsx",
      "src/components/ProfileSetupHint.tsx",
      "src/components/QuickImportModal.tsx",
      "src/app/components/DashboardSetupReminder.tsx",
      "src/components/ProfileSwitcher.tsx",
    ];
    for (const rel of files) {
      const content = readFileSync(path.join(root, rel), "utf-8");
      expect(content, `${rel} lucide-react`).not.toMatch(/from\s+["']lucide-react["']/);
      expect(content, `${rel} middot`).not.toContain("·");
      expect(content, `${rel} Ctrl K`).not.toContain("Ctrl K");
    }

    const helpSrc = readFileSync(path.join(root, "src/components/CharacterIdHelp.tsx"), "utf-8");
    expect(helpSrc).toContain("No API key or password");
    expect(helpSrc).toContain("not your character name");

    const bannerCss = readFileSync(path.join(root, "src/components/ui/Banner.module.css"), "utf-8");
    expect(bannerCss).toMatch(/\.actionButton\s*\{[^}]*min-height:\s*44px/);

    const importHookLines = readFileSync(
      path.join(root, "src/app/profiles/hooks/useLiveProfileImport.ts"),
      "utf-8",
    ).split(/\r?\n/).length;
    expect(importHookLines).toBeLessThan(1000);
  });

  it("uses guest copy in ProfileSwitcher and mounts hints across the 6 top guest calculators", () => {
    const root = process.cwd();
    const switcher = readFileSync(path.join(root, "src/components/ProfileSwitcher.tsx"), "utf-8");
    expect(switcher).toContain('isGuest ? "Guest"');
    expect(switcher).toContain("Re-import once to save your ID for 1-click sync");
    expect(switcher).toContain("QuickImportModal");

    const hintPages = [
      ["src/app/alchemy/page.tsx", 'hintKey="alchemy"'],
      ["src/app/alchemy/mythic/page.tsx", 'hintKey="mythic"'],
      ["src/app/forge/lessons/page.tsx", 'hintKey="forge-lessons"'],
      ["src/app/bis/page.tsx", 'hintKey="bis"'],
      ["src/app/dungeons/page.tsx", 'hintKey="dungeons"'],
      ["src/app/bosses/page.tsx", 'hintKey="bosses"'],
    ] as const;

    for (const [rel, expectedKey] of hintPages) {
      const src = readFileSync(path.join(root, rel), "utf-8");
      expect(src, `${rel} ProfileSetupHint`).toContain("ProfileSetupHint");
      expect(src, `${rel} hintKey`).toContain(expectedKey);
    }
  });
});
