import type { MetadataRoute } from "next";

export default function robots(): MetadataRoute.Robots {
  return {
    rules: {
      userAgent: "*",
      allow: "/",
      disallow: ["/admin/", "/api/", "/error-preview", "/loading-preview", "/ui-preview"],
    },
    sitemap: "https://zenith-companion.vercel.app/sitemap.xml",
  };
}
