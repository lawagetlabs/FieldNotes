import { canonicalSiteUrl, serverApiBase } from "@/lib/server-config";

type SitemapResponse = { pagination: { total: number } };

export async function GET() {
  const response = await fetch(`${serverApiBase}/public/sitemap?page=1&pageSize=1`, { cache: "no-store" });
  if (!response.ok) throw new Error(`Sitemap index request failed (${response.status})`);
  const result = await response.json() as SitemapResponse;
  const shardCount = Math.max(1, Math.ceil(result.pagination.total / 50_000));
  const entries = Array.from({ length: shardCount }, (_, index) => {
    const location = `${canonicalSiteUrl}/sitemaps/${index + 1}`;
    return `<sitemap><loc>${location}</loc></sitemap>`;
  }).join("");
  return new Response(`<?xml version="1.0" encoding="UTF-8"?><sitemapindex xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">${entries}</sitemapindex>`, {
    headers: { "content-type": "application/xml; charset=utf-8", "cache-control": "public, max-age=300, s-maxage=300" }
  });
}
