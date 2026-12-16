import type { MetadataRoute } from "next";

const SITE =
  process.env.CARBONBOQ_SITE_URL ?? "https://carbonboq-web.onrender.com";

export default function sitemap(): MetadataRoute.Sitemap {
  return ["", "/app", "/methodology"].map((p) => ({
    url: `${SITE}${p}`,
    changeFrequency: "monthly",
  }));
}
