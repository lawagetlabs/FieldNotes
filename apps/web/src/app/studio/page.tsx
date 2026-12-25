"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { FormEvent, useCallback, useEffect, useState } from "react";
import { ApiError, api } from "@/lib/api";
import { useAuth } from "@/lib/auth";

type Investigation = { id: string; title: string; description: string; status: string; updatedAt: string; _count?: { sourceLinks: number; notes: number; articles: number } };
type Publication = { id: string; name: string; slug: string; members: { role: string }[]; _count: { articles: number } };
type Article = { id: string; title: string; status: string; updatedAt: string; publication: { name: string } | null; topics: { name: string; slug: string }[] };

export default function StudioPage() {
  const router = useRouter();
  const { user, loading: authLoading } = useAuth();
  const [investigations, setInvestigations] = useState<Investigation[]>([]);
  const [publications, setPublications] = useState<Publication[]>([]);
  const [articles, setArticles] = useState<Article[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [panel, setPanel] = useState<"investigation" | "publication" | "article" | null>(null);
  const [saving, setSaving] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [articleStatus, setArticleStatus] = useState("");

  const load = useCallback(async () => {
    try {
      const [investigationResult, publicationResult, articleResult] = await Promise.all([
        api<{ investigations: Investigation[] }>("/investigations"),
        api<{ publications: Publication[] }>("/publications"),
        api<{ articles: Article[] }>("/articles")
      ]);
      setInvestigations(investigationResult.investigations);
      setPublications(publicationResult.publications);
      setArticles(articleResult.articles);
      setError("");
    } catch (problem) {
      if (problem instanceof ApiError && problem.status === 401) router.replace("/signin");
      else setError(problem instanceof ApiError ? problem.message : "Your workspace could not be loaded.");
    } finally {
      setLoading(false);
    }
  }, [router]);

  useEffect(() => {
    if (!authLoading && user) void load();
    if (!authLoading && !user) router.replace("/signin");
  }, [authLoading, user, load, router]);

  async function createInvestigation(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    await submitCreate(async () => {
      await api("/investigations", { method: "POST", body: JSON.stringify({ title: form.get("title"), description: form.get("description") }) });
      setPanel(null);
      await load();
    });
  }

  async function createPublication(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    await submitCreate(async () => {
      await api("/publications", { method: "POST", body: JSON.stringify({ name: form.get("name"), description: form.get("description") }) });
      setPanel(null);
      await load();
    });
  }

  async function createArticle(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    await submitCreate(async () => {
      const result = await api<{ article: { id: string } }>("/articles", {
        method: "POST",
        body: JSON.stringify({
          title: form.get("title"),
          publicationId: form.get("publicationId") || undefined,
          investigationId: form.get("investigationId") || undefined
        })
      });
      router.push(`/studio/articles/${result.article.id}`);
    });
  }

  async function submitCreate(action: () => Promise<void>) {
    setSaving(true);
    setError("");
    try {
      await action();
    } catch (problem) {
      setError(problem instanceof ApiError ? problem.message : "Could not save. Please try again.");
    } finally {
      setSaving(false);
    }
  }

  if (authLoading || loading) return <div className="page-loading"><span className="loading-dot" /> Opening your studio…</div>;

  const normalizedSearch = searchQuery.trim().toLowerCase();
  const visibleInvestigations = investigations.filter((item) =>
    `${item.title} ${item.description}`.toLowerCase().includes(normalizedSearch)
  );
  const visibleArticles = articles.filter((article) =>
    `${article.title} ${article.topics.map(({ name }) => name).join(" ")}`.toLowerCase().includes(normalizedSearch) &&
    (!articleStatus || article.status === articleStatus)
  );

  return (
    <div className="workspace-page">
      <aside className="workspace-sidebar">
        <Link href="/" className="workspace-logo"><span>F</span> FIELDNOTES</Link>
        <div className="workspace-label">YOUR WORKSPACE</div>
        <nav className="workspace-nav">
          <Link className="workspace-nav-active" href="/studio"><span>◫</span> Overview</Link>
          <a href="#investigations"><span>⌕</span> Investigations <small>{investigations.length}</small></a>
          <a href="#articles"><span>▤</span> My stories <small>{articles.length}</small></a>
          <Link href="/editorial"><span>☷</span> Editorial desk</Link>
          <a href="#publications"><span>⌂</span> Publications <small>{publications.length}</small></a>
        </nav>
        <div className="sidebar-security"><span>◇</span><b>Private by default</b><p>Your investigations and notes are visible only to you and collaborators you invite.</p></div>
        <div className="sidebar-user"><span className="avatar">{user?.name.slice(0, 1).toUpperCase()}</span><span><b>{user?.name}</b><small>@{user?.username}</small></span><Link href="/settings" aria-label="Account settings">↗</Link></div>
      </aside>
      <main className="workspace-main">
        <div className="workspace-topline"><span>RESEARCH STUDIO <b>/</b> OVERVIEW</span><span>PRIVATE WORKSPACE <i /></span></div>
        <section className="workspace-welcome">
          <div><span className="eyebrow"><span className="eyebrow-line" /> YOUR FIELDNOTES, IN ONE PLACE</span><h1>Good morning,<br /><em>{user?.name.split(" ")[0]}.</em></h1><p>Pick up the thread. Your next story is already taking shape.</p></div>
          <button className="button button-dark" onClick={() => setPanel("article")}>New story <span>＋</span></button>
        </section>
        {error && <div className="notice notice-error" role="alert">{error}</div>}
        <div className="metric-row">
          <div className="metric-card"><span>ACTIVE INVESTIGATIONS</span><b>{investigations.filter((item) => item.status === "ACTIVE").length.toString().padStart(2, "0")}</b><small>Private, by design</small></div>
          <div className="metric-card"><span>STORIES IN PROGRESS</span><b>{articles.filter((item) => item.status !== "PUBLISHED").length.toString().padStart(2, "0")}</b><small>Drafts and submissions</small></div>
          <div className="metric-card"><span>PUBLICATIONS</span><b>{publications.length.toString().padStart(2, "0")}</b><small>Your editorial homes</small></div>
        </div>
        <div className="workspace-filter-bar">
          <label>Search your workspace<input value={searchQuery} onChange={(event) => setSearchQuery(event.target.value)} placeholder="Investigations, stories, topics" /></label>
          <label>Story status<select value={articleStatus} onChange={(event) => setArticleStatus(event.target.value)}><option value="">All story statuses</option><option value="DRAFT">Draft</option><option value="SUBMITTED">Submitted</option><option value="IN_REVIEW">In review</option><option value="REVISION_REQUESTED">Revision requested</option><option value="APPROVED">Approved</option><option value="SCHEDULED">Scheduled</option><option value="PUBLISHED">Published</option></select></label>
        </div>
        <section className="workspace-section" id="investigations">
          <div className="workspace-section-heading"><div><span className="eyebrow"><span className="eyebrow-line" /> THE PRIVATE RECORD</span><h2>Investigations <span>{investigations.length}</span></h2></div><button className="button button-outline button-small" onClick={() => setPanel("investigation")}>New investigation <span>＋</span></button></div>
          {investigations.length === 0 ? <div className="workspace-empty"><span>⌕</span><div><b>Your first investigation starts with a question.</b><p>Create a private workspace for sources, notes, and the story you’re following.</p></div><button className="text-button" onClick={() => setPanel("investigation")}>Create one ↗</button></div> : visibleInvestigations.length === 0 ? <div className="workspace-empty"><span>⌕</span><div><b>No investigations match that search.</b><p>Try another title or description.</p></div></div> : (
            <div className="investigation-list">
              {visibleInvestigations.map((item, index) => <Link href={`/studio/investigations/${item.id}`} className="investigation-row" key={item.id}>
                <span className={`investigation-glyph glyph-${index % 3}`}>{["⌕", "◉", "⌁"][index % 3]}</span>
                <span className="investigation-name"><b>{item.title}</b><small>{item.description || "Private investigation"} · Updated {new Date(item.updatedAt).toLocaleDateString()}</small></span>
                <span className="investigation-count">{item._count?.sourceLinks ?? 0} sources <i>·</i> {item._count?.notes ?? 0} notes</span><span className="row-arrow">↗</span>
              </Link>)}
            </div>
          )}
        </section>
        <section className="workspace-section" id="articles">
          <div className="workspace-section-heading"><div><span className="eyebrow"><span className="eyebrow-line" /> THE PUBLIC RECORD</span><h2>Your stories <span>{articles.length}</span></h2></div><button className="button button-outline button-small" onClick={() => setPanel("article")}>New draft <span>＋</span></button></div>
          {articles.length === 0 ? <div className="workspace-empty"><span>▤</span><div><b>There’s room for the first draft.</b><p>Start a new story and connect it to an investigation whenever you’re ready.</p></div><button className="text-button" onClick={() => setPanel("article")}>Write a story ↗</button></div> : visibleArticles.length === 0 ? <div className="workspace-empty"><span>▤</span><div><b>No stories match those filters.</b><p>Change the search or status filter to find another draft.</p></div></div> : (
            <div className="draft-list">{visibleArticles.map((article) => <Link className="draft-row" key={article.id} href={`/studio/articles/${article.id}`}><span className={`status-pill status-${article.status.toLowerCase()}`}>{article.status.replaceAll("_", " ")}</span><b>{article.title}</b><span>{article.publication?.name || "Independent draft"}</span>{article.topics.slice(0, 2).map((topic) => <small className="draft-topic" key={topic.slug}>{topic.name}</small>)}<small>{new Date(article.updatedAt).toLocaleDateString()}</small><span className="row-arrow">↗</span></Link>)}</div>
          )}
        </section>
        <section className="workspace-section" id="publications">
          <div className="workspace-section-heading"><div><span className="eyebrow"><span className="eyebrow-line" /> YOUR EDITORIAL HOMES</span><h2>Publications <span>{publications.length}</span></h2></div><button className="button button-outline button-small" onClick={() => setPanel("publication")}>Create publication <span>＋</span></button></div>
          {publications.length === 0 ? <div className="workspace-empty"><span>⌂</span><div><b>A publication gives your reporting a public home.</b><p>Set up your editorial identity and invite your first contributors.</p></div><button className="text-button" onClick={() => setPanel("publication")}>Create one ↗</button></div> : (
            <div className="publication-list">{publications.map((publication) => <div className="publication-row" key={publication.id}><span className="publication-monogram">{publication.name.slice(0, 1)}</span><span><b>{publication.name}</b><small>{publication.members[0]?.role.toLowerCase()} · {publication._count.articles} stories</small></span><Link href={`/publications/${publication.slug}`} aria-label={`Visit ${publication.name}`}>↗</Link></div>)}</div>
          )}
        </section>
      </main>
      {panel && <div className="modal-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) setPanel(null); }}>
        <section className="modal-card" role="dialog" aria-modal="true" aria-labelledby="modal-title">
          <button className="modal-close" onClick={() => setPanel(null)} aria-label="Close">×</button>
          <span className="eyebrow"><span className="eyebrow-line" /> {panel === "investigation" ? "A PRIVATE SPACE" : panel === "publication" ? "YOUR PUBLIC IDENTITY" : "THE NEXT STORY"}</span>
          <h2 id="modal-title">{panel === "investigation" ? "Start an investigation." : panel === "publication" ? "Create a publication." : "Open a new draft."}</h2>
          <p>{panel === "investigation" ? "Keep the record, sources, and open questions together." : panel === "publication" ? "Give your reporting a public home." : "Start a story, then save every draft as you work."}</p>
          {panel === "investigation" ? <form onSubmit={createInvestigation} className="modal-form"><label>Investigation title<input name="title" required minLength={3} maxLength={180} autoFocus placeholder="What are you looking into?" /></label><label>Working description<textarea name="description" maxLength={5000} rows={3} placeholder="A note to your future self…" /></label><button className="button button-dark" disabled={saving}>{saving ? "Creating…" : "Create private workspace"} <span>↗</span></button></form> :
            panel === "publication" ? <form onSubmit={createPublication} className="modal-form"><label>Publication name<input name="name" required minLength={2} maxLength={120} autoFocus placeholder="The name readers will see" /></label><label>About this publication<textarea name="description" maxLength={2000} rows={3} placeholder="What does this publication cover?" /></label><button className="button button-dark" disabled={saving}>{saving ? "Creating…" : "Create publication"} <span>↗</span></button></form> :
              <form onSubmit={createArticle} className="modal-form"><label>Working title<input name="title" required maxLength={240} autoFocus defaultValue="Untitled investigation" /></label><label>Publication<select name="publicationId" defaultValue="" required><option value="" disabled>Choose a publication</option>{publications.map((publication) => <option value={publication.id} key={publication.id}>{publication.name}</option>)}</select></label><label>Connected investigation <span className="optional-label">OPTIONAL</span><select name="investigationId" defaultValue=""><option value="">None yet</option>{investigations.map((investigation) => <option value={investigation.id} key={investigation.id}>{investigation.title}</option>)}</select></label>{publications.length === 0 && <p className="inline-hint">Create a publication first so your story has an editorial home.</p>}<button className="button button-dark" disabled={saving || publications.length === 0}>{saving ? "Opening…" : "Start writing"} <span>↗</span></button></form>}
          {error && <div className="notice notice-error" role="alert">{error}</div>}
        </section>
      </div>}
    </div>
  );
}
