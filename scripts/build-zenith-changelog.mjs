import fs from "fs";
import path from "path";
import { parseChangelog } from "../src/lib/changelog-core.mjs";

const CHANGELOG_PATH = path.join(process.cwd(), "CHANGELOG.md");
const OUTPUT_PATH = path.join(process.cwd(), "public", "zenith-changelog.json");

export function parseChangelogText(markdown) {
  return parseChangelog(markdown, { includeGeneratedAt: true });
}

function main() {
  if (!fs.existsSync(CHANGELOG_PATH)) {
    console.error(`Error: CHANGELOG.md not found at ${CHANGELOG_PATH}`);
    process.exit(1);
  }

  const raw = fs.readFileSync(CHANGELOG_PATH, "utf-8");
  const parsed = parseChangelogText(raw);

  fs.writeFileSync(OUTPUT_PATH, JSON.stringify(parsed, null, 2), "utf-8");
  console.log(`[zenith-changelog] Parsed ${parsed.meta.totalReleases} releases from CHANGELOG.md -> ${OUTPUT_PATH}`);
}

main();
