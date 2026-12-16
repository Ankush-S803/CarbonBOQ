import type { MetadataRoute } from "next";

const SITE =
  process.env.CARBONBOQ_SITE_URL ?? "https://carbonboq-web.onrender.com";

export default function robots(): MetadataRoute.Robots {
  return {
    rules: [{ userAgent: "*", allow: "/", disallow: ["/api/", "/p/"] }],
    sitemap: `${SITE}/sitemap.xml`,
  };
}
