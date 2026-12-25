import { canonicalSiteUrl, serverApiBase } from "@/lib/server-config";

type SitemapArticle = { slug: string; publishedAt: string | null; publication: { slug: string } | null };
type SitemapResponse = { articles: SitemapArticle[]; pagination: { total: number } };

const articlesPerRequest = 10_000;
const articlesPerSitemap = 50_000;
const staticPaths = [
  "/",
  "/discover",
  "/investigations",
  "/publications",
  "/sections",
  "/sections/news-reporting",
  "/sections/technology",
  "/sections/engineering",
  "/sections/research-analysis",
  "/sections/environment-society",
  "/sections/opinion-commentary",
  "/topics",
  "/about",
  "/journalism/standards"
];

function urlEntry(location: string, lastModified?: string | null): string {
  const lastmod = lastModified ? `<lastmod>${new Date(lastModified).toISOString()}</lastmod>` : "";
  return `<url><loc>${location}</loc>${lastmod}</url>`;
}

export async function GET(_request: Request, { params }: { params: Promise<{ page: string }> }) {
  const pageNumber = Number((await params).page);
  if (!Number.isSafeInteger(pageNumber) || pageNumber < 1) return new Response("Not found", { status: 404 });

  const firstResponse = await fetch(`${serverApiBase}/public/sitemap?page=1&pageSize=1`, { cache: "no-store" });
  if (!firstResponse.ok) throw new Error(`Sitemap metadata request failed (${firstResponse.status})`);
  const firstPage = await firstResponse.json() as SitemapResponse;
  const sitemapCount = Math.max(1, Math.ceil(firstPage.pagination.total / articlesPerSitemap));
  if (pageNumber > sitemapCount) return new Response("Not found", { status: 404 });

  const firstArticlePage = (pageNumber - 1) * (articlesPerSitemap / articlesPerRequest) + 1;
  const pageResults = await Promise.all(
    Array.from({ length: articlesPerSitemap / articlesPerRequest }, (_, index) =>
      fetch(`${serverApiBase}/public/sitemap?page=${firstArticlePage + index}&pageSize=${articlesPerRequest}`, { cache: "no-store" })
        .then(async (response) => {
          if (!response.ok) throw new Error(`Sitemap article request failed (${response.status})`);
          return response.json() as Promise<SitemapResponse>;
        })
    )
  );
  const entries = [
    ...(pageNumber === 1 ? staticPaths.map((path) => urlEntry(`${canonicalSiteUrl}${path}`)) : []),
    ...pageResults.flatMap(({ articles }) => articles.flatMap((article) =>
      article.publication ? [urlEntry(
        `${canonicalSiteUrl}/article/${encodeURIComponent(article.publication.slug)}/${encodeURIComponent(article.slug)}`,
        article.publishedAt
      )] : []
    ))
  ].join("");
  return new Response(`<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">${entries}</urlset>`, {
    headers: { "content-type": "application/xml; charset=utf-8", "cache-control": "public, max-age=300, s-maxage=300" }
  });
}
