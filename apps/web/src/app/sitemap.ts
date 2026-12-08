import type { MetadataRoute } from "next";
import { APP_NAV } from "@/components/app/nav";
import { SITE } from "@/lib/site";

export default function sitemap(): MetadataRoute.Sitemap {
  return [
    { url: SITE.url, changeFrequency: "monthly", priority: 1 },
    ...APP_NAV.map((item) => ({ url: `${SITE.url}${item.href}`, changeFrequency: "monthly" as const, priority: 0.6 })),
  ];
}
