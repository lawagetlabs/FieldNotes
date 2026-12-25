"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { ApiError, api } from "@/lib/api";
import { articleFormats, editorialSections } from "@/config/editorial-sections";

type ArticleCard = {
  id: string;
  title: string;
  subtitle: string;
  excerpt: string;
  slug: string;
  publishedAt: string;
  section: string;
  format: string;
  author: { name: string; username: string; avatarUrl: string | null };
  publication: { name: string; slug: string };
  topics: { topic: { name: string; slug: string } }[];
};

type Pagination = { page: number; pageSize: number; total: number; totalPages: number };

export function ArticleList({
  search = "",
  section,
  topic,
  publication,
  author,
  format,
  since
}: {
  search?: string;
  section?: string;
  topic?: string;
  publication?: string;
  author?: string;
  format?: string;
  since?: string;
}) {
  const [articles, setArticles] = useState<ArticleCard[]>([]);
  const [state, setState] = useState<"loading" | "ready" | "error">("loading");
  const [errorMessage, setErrorMessage] = useState("");
  const [pagination, setPagination] = useState<Pagination>({ page: 1, pageSize: 12, total: 0, totalPages: 0 });
  const [page, setPage] = useState(1);

  useEffect(() => {
    let active = true;
    setState("loading");
    const query = new URLSearchParams({ page: String(page), pageSize: "12" });
    if (search) query.set("q", search);
    if (section) query.set("section", section);
    if (topic) query.set("topic", topic);
    if (publication) query.set("publication", publication);
    if (author) query.set("author", author);
    if (format) query.set("format", format);
    if (since) query.set("since", since);
    api<{ articles: ArticleCard[]; pagination: Pagination }>(`/public/articles?${query}`)
      .then(({ articles: items, pagination: result }) => {
        if (active) {
          setArticles(items);
          setPagination(result);
          setState("ready");
        }
      })
      .catch((error: unknown) => {
        if (active) {
          setErrorMessage(error instanceof ApiError ? error.message : "The publication service is unavailable right now. Try again shortly.");
          setState("error");
          setPagination({ page: 1, pageSize: 12, total: 0, totalPages: 0 });
        }
      });
    return () => { active = false; };
  }, [page, search, section, topic, publication, author, format, since]);

  useEffect(() => {
    setPage(1);
  }, [search, section, topic, publication, author, format, since]);

  if (state === "loading") return <div className="article-grid loading-grid" aria-label="Loading stories"><span /><span /><span /></div>;
  if (state === "error") return <div className="empty-state"><span className="empty-icon">↗</span><h3>Stories are taking a moment</h3><p>{errorMessage}</p></div>;
  if (articles.length === 0) return <div className="empty-state"><span className="empty-icon">✳</span><h3>{search || section || topic || publication || author || format || since ? "No stories match these filters" : "The first story is still being written"}</h3><p>{search || section || topic || publication || author || format || since ? "Try a different search or remove one of the filters." : "Independent reporting, published with care. Check back soon."}</p></div>;

  return (
    <>
      <div className="article-grid">
        {articles.map((article) => {
          const sectionName = editorialSections.find((item) => item.value === article.section)?.title ?? "Reporting";
          const formatName = articleFormats.find((item) => item.value === article.format)?.title ?? "Article";
          return <article className="story-card" key={article.id}>
            <div className="story-copy">
              <div className="story-kicker"><span>{sectionName} · {formatName}</span><time dateTime={article.publishedAt}>{new Date(article.publishedAt).toLocaleDateString(undefined, { month: "short", day: "numeric", year: "numeric" })}</time></div>
              <h3><Link href={`/article/${article.publication.slug}/${article.slug}`}>{article.title}</Link></h3>
              {article.subtitle && <p className="story-subtitle">{article.subtitle}</p>}
              <p>{article.excerpt}</p>
              <div className="story-byline"><Link className="avatar avatar-small" href={`/authors/${article.author.username}`} aria-label={`View ${article.author.name}'s profile`}>{article.author.avatarUrl ? <img className="avatar-image" src={article.author.avatarUrl} alt="" referrerPolicy="no-referrer" /> : article.author.name.slice(0, 1)}</Link><Link href={`/authors/${article.author.username}`}>{article.author.name}</Link><span className="byline-dot">·</span><Link href={`/publications/${article.publication.slug}`}>{article.publication.name}</Link></div>
              {article.topics.length > 0 && <ul className="story-topics">{article.topics.map(({ topic: item }) => <li key={item.slug}><Link href={`/topics/${item.slug}`}>{item.name}</Link></li>)}</ul>}
            </div>
          </article>;
        })}
      </div>
      {pagination.totalPages > 1 && <nav className="pagination" aria-label="Story pages">
        <button type="button" className="button button-outline button-small" onClick={() => setPage((current) => Math.max(1, current - 1))} disabled={page <= 1}>← Previous</button>
        <span>Page {pagination.page} of {pagination.totalPages} · {pagination.total} stories</span>
        <button type="button" className="button button-outline button-small" onClick={() => setPage((current) => Math.min(pagination.totalPages, current + 1))} disabled={page >= pagination.totalPages}>Next →</button>
      </nav>}
    </>
  );
}
