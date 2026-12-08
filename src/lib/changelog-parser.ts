import { parseChangelog as parseChangelogCore } from "./changelog-core.mjs";

export type ChangelogCategory =
  | "Added"
  | "Changed"
  | "Deprecated"
  | "Removed"
  | "Fixed"
  | "Security";

export interface ChangelogItem {
  id: string;
  scope?: string;
  title: string;
  timestamp?: string;
  files?: string[];
  description: string;
  subItems: string[];
  raw: string;
}

export interface ChangelogSection {
  category: ChangelogCategory;
  items: ChangelogItem[];
}

export interface ChangelogRelease {
  version: string;
  date: string | null;
  rawHeading: string;
  isUnreleased: boolean;
  notice?: string;
  sections: ChangelogSection[];
  totalChanges: number;
}

export interface ParsedChangelog {
  title: string;
  description: string;
  releases: ChangelogRelease[];
  unreleased?: ChangelogRelease;
  meta: {
    totalReleases: number;
    latestVersion: string;
    latestDate: string;
    categories: ChangelogCategory[];
  };
}

export function parseChangelog(markdown: string): ParsedChangelog {
  return parseChangelogCore(markdown) as ParsedChangelog;
}
