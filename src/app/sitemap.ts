import type { MetadataRoute } from "next";

const SITE_LAST_MODIFIED = new Date("2026-12-06T00:00:00.000Z");

const ROUTE_ENTRIES: Array<{
  path: string;
  changeFrequency: MetadataRoute.Sitemap[number]["changeFrequency"];
  priority: number;
}> = [
  { path: "", changeFrequency: "daily", priority: 1.0 },
  { path: "/items", changeFrequency: "daily", priority: 0.9 },
  { path: "/alchemy", changeFrequency: "daily", priority: 0.9 },
  { path: "/skill-profit", changeFrequency: "daily", priority: 0.9 },
  { path: "/bis", changeFrequency: "weekly", priority: 0.9 },
  { path: "/dungeons", changeFrequency: "daily", priority: 0.9 },
  { path: "/bosses", changeFrequency: "daily", priority: 0.9 },
  { path: "/forge", changeFrequency: "weekly", priority: 0.85 },
  { path: "/profiles", changeFrequency: "weekly", priority: 0.85 },
  { path: "/alchemy/mythic", changeFrequency: "daily", priority: 0.85 },
  { path: "/guilds", changeFrequency: "daily", priority: 0.85 },
  { path: "/pets", changeFrequency: "daily", priority: 0.85 },
  { path: "/enemies", changeFrequency: "weekly", priority: 0.8 },
  { path: "/conquest", changeFrequency: "daily", priority: 0.8 },
  { path: "/crafting", changeFrequency: "weekly", priority: 0.8 },
  { path: "/forge/lessons", changeFrequency: "weekly", priority: 0.8 },
  { path: "/forge/craft", changeFrequency: "weekly", priority: 0.8 },
  { path: "/pets/compare", changeFrequency: "weekly", priority: 0.75 },
  { path: "/pets/owned", changeFrequency: "weekly", priority: 0.75 },
  { path: "/housing", changeFrequency: "weekly", priority: 0.75 },
  { path: "/museum", changeFrequency: "weekly", priority: 0.75 },
  { path: "/map", changeFrequency: "weekly", priority: 0.75 },
  { path: "/weather", changeFrequency: "daily", priority: 0.75 },
  { path: "/lore", changeFrequency: "monthly", priority: 0.65 },
  { path: "/patch-notes", changeFrequency: "weekly", priority: 0.7 },
  { path: "/whats-new", changeFrequency: "weekly", priority: 0.7 },
];

export default function sitemap(): MetadataRoute.Sitemap {
  return ROUTE_ENTRIES.map(({ path, changeFrequency, priority }) => ({
    url: `https://zenith-companion.vercel.app${path}`,
    lastModified: SITE_LAST_MODIFIED,
    changeFrequency,
    priority,
  }));
}
