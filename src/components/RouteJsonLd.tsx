import React from "react";

const BASE_URL = "https://zenith-companion.vercel.app";

export type RouteBreadcrumb = {
  name: string;
  path: string;
};

type RouteJsonLdProps = {
  breadcrumbs: RouteBreadcrumb[];
  schemaType?: "WebApplication" | "Dataset" | "CollectionPage";
  name: string;
  description: string;
  path: string;
  category?: string;
};

/**
 * Emits route-scoped Schema.org BreadcrumbList + primary entity JSON-LD for search engines.
 */
export function RouteJsonLd({
  breadcrumbs,
  schemaType = "WebApplication",
  name,
  description,
  path,
  category = "GameApplication, UtilityApplication",
}: RouteJsonLdProps) {
  const url = `${BASE_URL}${path}`;
  const fullCrumbs: RouteBreadcrumb[] = [{ name: "Home", path: "/" }, ...breadcrumbs];

  const primaryEntity =
    schemaType === "Dataset"
      ? {
          "@type": "Dataset",
          "@id": `${url}#dataset`,
          name,
          description,
          url,
          isAccessibleForFree: true,
          creator: {
            "@type": "Organization",
            name: "Zenith Companion",
            url: BASE_URL,
          },
        }
      : schemaType === "CollectionPage"
        ? {
            "@type": "CollectionPage",
            "@id": `${url}#collection`,
            name,
            description,
            url,
            isPartOf: { "@id": `${BASE_URL}/#website` },
          }
        : {
            "@type": "WebApplication",
            "@id": `${url}#app`,
            name,
            description,
            url,
            applicationCategory: category,
            operatingSystem: "All",
            isAccessibleForFree: true,
            offers: {
              "@type": "Offer",
              price: "0",
              priceCurrency: "USD",
            },
          };

  const payload = {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "BreadcrumbList",
        "@id": `${url}#breadcrumb`,
        itemListElement: fullCrumbs.map((crumb, index) => ({
          "@type": "ListItem",
          position: index + 1,
          name: crumb.name,
          item: `${BASE_URL}${crumb.path}`,
        })),
      },
      primaryEntity,
    ],
  };

  return (
    <script
      type="application/ld+json"
      dangerouslySetInnerHTML={{ __html: JSON.stringify(payload) }}
    />
  );
}
