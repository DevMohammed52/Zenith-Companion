import { describe, expect, it } from "vitest";
import { readdirSync, readFileSync, statSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const rootDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");

const forbiddenNotificationApiPatterns = [
  { label: "permission prompt", pattern: /\brequestPermission\s*\(/ },
  { label: "notification constructor", pattern: /\bnew\s+Notification\s*\(/ },
  { label: "service worker notification display", pattern: /\.\s*showNotification\s*\(/ },
  { label: "push subscription", pattern: /\bpushManager\b|\bPushManager\b/ },
  { label: "notification service-worker event", pattern: /\bnotificationclick\b|\bpushsubscriptionchange\b/ },
];

function collectFiles(directory: string): string[] {
  return readdirSync(directory).flatMap((entry) => {
    const fullPath = path.join(directory, entry);
    const stats = statSync(fullPath);
    if (stats.isDirectory()) return collectFiles(fullPath);
    if (!/\.(ts|tsx|js|mjs)$/.test(entry)) return [];
    return [fullPath];
  });
}

describe("browser notification trust model", () => {
  it("keeps browser notification and push APIs absent across src and service worker", () => {
    const files = [
      ...collectFiles(path.join(rootDir, "src")),
      path.join(rootDir, "public", "sw.js"),
    ];

    const violations = files.flatMap((filePath) => {
      const relativePath = path.normalize(path.relative(rootDir, filePath));
      const contents = readFileSync(filePath, "utf8");
      return forbiddenNotificationApiPatterns
        .filter(({ pattern }) => pattern.test(contents))
        .map(({ label }) => `${relativePath}: ${label}`);
    });

    expect(violations).toEqual([]);
  });
});
