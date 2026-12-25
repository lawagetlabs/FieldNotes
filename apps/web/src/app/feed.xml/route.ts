import { canonicalSiteUrl, serverApiBase } from "@/lib/server-config";

type FeedArticle = {
  title: string;
  slug: string;
  excerpt: string;
  publishedAt: string | null;
  author: { name: string };
  publication: { name: string; slug: string } | null;
};

function escapeXml(value: string): string {
  const entities: Record<string, string> = {
    "<": "&lt;",
    ">": "&gt;",
    "&": "&amp;",
    "'": "&apos;",
    "\"": "&quot;"
  };
  return value.replace(/[<>&'"]/g, (character) => entities[character] ?? character);
}

export async function GET() {
  const response = await fetch(`${serverApiBase}/public/articles?page=1&pageSize=50`, { cache: "no-store" });
  if (!response.ok) throw new Error(`RSS feed request failed (${response.status})`);
  const result = await response.json() as { articles: FeedArticle[] };
  const items = result.articles.flatMap((article) => {
    if (!article.publication) return [];
    const link = `${canonicalSiteUrl}/article/${encodeURIComponent(article.publication.slug)}/${encodeURIComponent(article.slug)}`;
    const pubDate = article.publishedAt ? new Date(article.publishedAt).toUTCString() : "";
    return [`<item><title>${escapeXml(article.title)}</title><link>${link}</link><guid isPermaLink="true">${link}</guid><description>${escapeXml(article.excerpt)}</description><dc:creator>${escapeXml(article.author.name)}</dc:creator>${pubDate ? `<pubDate>${pubDate}</pubDate>` : ""}</item>`];
  }).join("");
  const xml = `<?xml version="1.0" encoding="UTF-8"?><rss version="2.0" xmlns:dc="http://purl.org/dc/elements/1.1/"><channel><title>FIELDNOTES — Published reporting</title><link>${canonicalSiteUrl}</link><description>Recently published journalism and investigations from FIELDNOTES.</description><language>en</language>${items}</channel></rss>`;
  return new Response(xml, {
    headers: { "content-type": "application/rss+xml; charset=utf-8", "cache-control": "public, max-age=300, s-maxage=300" }
  });
}
