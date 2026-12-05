import type { MetadataRoute } from "next";

const base = process.env.NEXT_PUBLIC_APP_URL ?? "http://localhost:3000";

export default function robots(): MetadataRoute.Robots {
  return { rules: [{ userAgent: "*", allow: ["/", "/features", "/pricing", "/security"], disallow: ["/app/", "/api/", "/onboarding", "/accept-invitation"] }], sitemap: `${base}/sitemap.xml` };
}
