"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { ApiError, api } from "@/lib/api";

type Publication = { id: string; name: string; slug: string; description: string; _count: { articles: number } };
type Pagination = { page: number; total: number; totalPages: number };

export default function PublicationsPage() {
  const [items, setItems] = useState<Publication[]>([]);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  const [page, setPage] = useState(1);
  const [pagination, setPagination] = useState<Pagination>({ page: 1, total: 0, totalPages: 0 });
  useEffect(() => {
    let active = true;
    setLoading(true);
    api<{ publications: Publication[]; pagination: Pagination }>(`/public/publications?page=${page}&pageSize=12`)
      .then(({ publications, pagination: result }) => {
        if (!active) return;
        setItems(publications);
        setPagination(result);
        setError("");
      })
      .catch((problem: unknown) => {
        if (active) setError(problem instanceof ApiError ? problem.message : "Publications are unavailable.");
      })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [page]);
  return (
    <div className="public-page">
      <section className="public-page-hero publications-hero"><div><span className="eyebrow"><span className="eyebrow-line" /> INDEPENDENT BY NATURE</span><h1>Many voices.<br /><em>One public record.</em></h1><p>Independent publications bring reporting, perspective, and original research into the open.</p></div><div className="publication-hero-mark">F<span>/</span>N</div></section>
      <section className="public-feed"><div className="feed-heading"><div><span className="eyebrow">EDITORIAL HOMES</span><h2>Publications</h2></div></div>
        {loading ? <div className="page-loading">Loading publications…</div> : error ? <div className="empty-state"><h3>Publications are unavailable</h3><p>{error}</p></div> : items.length === 0 ? <div className="empty-state"><span className="empty-icon">⌂</span><h3>The first publication is taking shape</h3><p>Independent publications will appear here as they begin sharing their work.</p></div> :
          <><div className="publications-grid">{items.map((publication) => <Link href={`/publications/${publication.slug}`} key={publication.id} className="public-publication-card"><span className="publication-monogram">{publication.name.slice(0, 1)}</span><span className="eyebrow">{publication._count.articles} PUBLISHED {publication._count.articles === 1 ? "STORY" : "STORIES"}</span><h3>{publication.name}</h3><p>{publication.description || "Independent reporting, published with care."}</p><span className="publication-visit">Visit publication <b>↗</b></span></Link>)}</div>{pagination.totalPages > 1 && <nav className="pagination" aria-label="Publication pages"><button className="button button-outline button-small" onClick={() => setPage((current) => Math.max(1, current - 1))} disabled={page <= 1}>← Previous</button><span>Page {pagination.page} of {pagination.totalPages} · {pagination.total} publications</span><button className="button button-outline button-small" onClick={() => setPage((current) => Math.min(pagination.totalPages, current + 1))} disabled={page >= pagination.totalPages}>Next →</button></nav>}</>}
      </section>
    </div>
  );
}
