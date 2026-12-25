"use client";

import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { FormEvent, useCallback, useEffect, useRef, useState } from "react";
import { ApiError, api } from "@/lib/api";
import { articleFormats, editorialSections } from "@/config/editorial-sections";

type Article = {
  id: string; slug: string; title: string; subtitle: string; excerpt: string; body: string; status: string; updatedAt: string;
  section: string; format: string; topics: { name: string; slug: string }[]; canManagePublication?: boolean;
  publication: { name: string; slug: string } | null;
  availableSources?: { id: string; title: string; type: string; status: string }[];
  references?: { sourceId: string; publicLabel: string; publicNote: string; publicUrl: string; source: { title: string; type: string; originalUrl: string | null } }[];
};
type ReviewSubmission = { status: string; submittedAt: string; comments: { content: string; createdAt: string; author: { name: string } }[] };

export default function ArticleEditorPage() {
  const params = useParams<{ id: string }>();
  const router = useRouter();
  const [article, setArticle] = useState<Article | null>(null);
  const [fields, setFields] = useState({ title: "", subtitle: "", excerpt: "", body: "", section: "NEWS_REPORTING", format: "ARTICLE", topics: "" });
  const [savedAt, setSavedAt] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [saveState, setSaveState] = useState<"saved" | "saving" | "unsaved" | "error">("saved");
  const [message, setMessage] = useState("");
  const [correction, setCorrection] = useState({ category: "FACTUAL", description: "" });
  const [revisedBody, setRevisedBody] = useState("");
  const [reviewHistory, setReviewHistory] = useState<ReviewSubmission[]>([]);
  const [selectedSource, setSelectedSource] = useState("");
  const [sourceLabel, setSourceLabel] = useState("");
  const [sourceNote, setSourceNote] = useState("");
  const [sourceUrl, setSourceUrl] = useState("");
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const latest = useRef(fields);

  const save = useCallback(async (data: typeof fields): Promise<boolean> => {
    setSaveState("saving");
    try {
      const result = await api<{ article: Article }>(`/articles/${params.id}`, {
        method: "PATCH",
        body: JSON.stringify({
          ...data,
          topics: data.topics.split(",").map((topic) => topic.trim()).filter(Boolean)
        })
      });
      setArticle(result.article);
      setSaveState("saved");
      setSavedAt(result.article.updatedAt);
      setMessage("");
      return true;
    } catch (error) {
      setSaveState("error");
      setMessage(error instanceof ApiError ? error.message : "Draft couldn’t be saved. Your text is still here; try saving again.");
      return false;
    }
  }, [params.id]);

  useEffect(() => {
    let active = true;
    api<{ article: Article }>(`/articles/${params.id}`)
      .then(({ article: item }) => {
        if (!active) return;
        setArticle(item);
        const next = {
          title: item.title,
          subtitle: item.subtitle,
          excerpt: item.excerpt,
          body: item.body,
          section: item.section,
          format: item.format,
          topics: item.topics.map(({ name }) => name).join(", ")
        };
        setFields(next);
        latest.current = next;
        setRevisedBody(item.body);
        setSavedAt(item.updatedAt);
      })
      .catch((error: unknown) => {
        if (active) {
          if (error instanceof ApiError && error.status === 401) router.replace("/signin");
          else setMessage(error instanceof ApiError ? error.message : "This draft is not available.");
        }
      })
      .finally(() => { if (active) setLoading(false); });
    api<{ submissions: ReviewSubmission[] }>(`/articles/${params.id}/submissions`)
      .then(({ submissions }) => { if (active) setReviewHistory(submissions); })
      .catch((error: unknown) => {
        if (active && error instanceof ApiError && error.status !== 404) setMessage(error.message);
      });
    return () => {
      active = false;
      if (timer.current) clearTimeout(timer.current);
    };
  }, [params.id, router]);

  useEffect(() => {
    const warnBeforeLeaving = (event: BeforeUnloadEvent) => {
      if (saveState === "unsaved" || saveState === "saving" || saveState === "error") {
        event.preventDefault();
        event.returnValue = "";
      }
    };
    window.addEventListener("beforeunload", warnBeforeLeaving);
    return () => window.removeEventListener("beforeunload", warnBeforeLeaving);
  }, [saveState]);

  function update(field: keyof typeof fields, value: string) {
    const next = { ...latest.current, [field]: value };
    latest.current = next;
    setFields(next);
    setSaveState("unsaved");
    setMessage("");
    if (timer.current) clearTimeout(timer.current);
    if (article?.status === "DRAFT" || article?.status === "REVISION_REQUESTED") {
      timer.current = setTimeout(() => void save(next), 900);
    }
  }

  async function saveNow() {
    if (timer.current) clearTimeout(timer.current);
    await save(latest.current);
  }

  async function submit() {
    if (timer.current) clearTimeout(timer.current);
    if (!(await save(latest.current))) return;
    if (article?.status === "DRAFT" || article?.status === "REVISION_REQUESTED") {
      try {
        await api(`/articles/${params.id}/submit`, { method: "POST", body: JSON.stringify({ message: "Submitted for editorial review." }) });
        router.push("/studio");
      } catch (error) {
        setMessage(error instanceof ApiError ? error.message : "Could not submit this draft.");
      }
    }
  }

  async function createCorrection(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    try {
      await api(`/articles/${params.id}/corrections`, {
        method: "POST",
        body: JSON.stringify({ ...correction, ...(revisedBody !== article?.body ? { revisedBody } : {}) })
      });
      setCorrection({ category: "FACTUAL", description: "" });
      setFields((current) => ({ ...current, body: revisedBody }));
      setArticle((current) => current ? { ...current, body: revisedBody } : current);
      setMessage("Correction added to the public record.");
    } catch (error) {
      setMessage(error instanceof ApiError ? error.message : "Correction could not be added.");
    }
  }

  async function addSource(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    try {
      await api(`/articles/${params.id}/references`, {
        method: "POST",
        body: JSON.stringify({ sourceId: selectedSource, publicLabel: sourceLabel, publicNote: sourceNote, publicUrl: sourceUrl })
      });
      const result = await api<{ article: Article }>(`/articles/${params.id}`);
      setArticle(result.article);
      setSelectedSource("");
      setSourceLabel("");
      setSourceNote("");
      setSourceUrl("");
      setMessage("Public reference added. Only the label, note, and URL you explicitly selected will appear with the published story.");
    } catch (error) {
      setMessage(error instanceof ApiError ? error.message : "Could not add this public reference.");
    }
  }

  async function unpublish() {
    try {
      await api(`/articles/${params.id}/unpublish`, { method: "POST" });
      setArticle((current) => current ? { ...current, status: "ARCHIVED" } : current);
      setMessage("This story is archived and no longer appears in public discovery.");
    } catch (error) {
      setMessage(error instanceof ApiError ? error.message : "The story could not be unpublished.");
    }
  }

  if (loading) return <div className="page-loading"><span className="loading-dot" /> Opening your draft…</div>;
  if (!article) return <div className="page-loading">{message || "This draft is not available."}</div>;

  const published = article.status === "PUBLISHED";
  const editable = article.status === "DRAFT" || article.status === "REVISION_REQUESTED";

  return (
    <div className="editor-page">
      <header className="editor-topbar"><Link href="/studio" className="editor-back">← <span>Studio</span></Link><div className="editor-context"><span className={`status-pill status-${article.status.toLowerCase()}`}>{article.status.replaceAll("_", " ")}</span><span>{article.publication?.name || "Independent draft"}</span></div><div className="editor-actions"><span className={`save-indicator save-${saveState}`}><i /> {saveState === "saving" ? "Saving" : saveState === "unsaved" ? "Unsaved changes" : saveState === "error" ? "Save failed" : savedAt ? `Saved ${new Date(savedAt).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" })}` : "Not saved yet"}</span>{editable && <><button className="button button-outline button-small" onClick={() => void saveNow()} disabled={saveState === "saving"}>Save now</button><button className="button button-dark button-small" onClick={() => void submit()}>{article.status === "SUBMITTED" || article.status === "IN_REVIEW" ? "Submitted" : "Submit to editor"} <span>↗</span></button></>}{published && article.canManagePublication && <button className="button button-outline button-small" onClick={() => void unpublish()}>Unpublish</button>}</div></header>
      <div className="editor-layout">
        <aside className="editor-outline"><span className="eyebrow">IN THIS STORY</span><a href="#headline">Headline</a><a href="#dek">The summary</a><a href="#body">Story body</a><a href="#editorial-help">Editorial process</a><div className="editor-private"><span>◇</span><b>Drafts are private</b><p>Editors only see your story after you submit it for review.</p></div></aside>
        <main className="editor-canvas">
          <div className="editor-meta"><span>FIELDNOTES / ARTICLE EDITOR</span><span>{published ? "PUBLISHED STORY" : "WORKING DRAFT"} <i /></span></div>
          <section className="article-writing">
            <label className="editor-field-title" htmlFor="article-title">HEADLINE</label>
            <input id="article-title" className="editor-title-input" value={fields.title} onChange={(event) => update("title", event.target.value)} disabled={!editable} placeholder="A clear, considered headline" maxLength={240} />
            <label className="editor-field-title" htmlFor="article-subtitle">SUBTITLE <span className="optional-label">OPTIONAL</span></label>
            <input id="article-subtitle" className="editor-subtitle-input" value={fields.subtitle} onChange={(event) => update("subtitle", event.target.value)} disabled={!editable} placeholder="A little more of the story" maxLength={300} />
            <label className="editor-field-title" htmlFor="article-excerpt">PUBLIC SUMMARY <span className="optional-label">UP TO 500 CHARACTERS</span></label>
            <textarea id="article-excerpt" className="editor-excerpt-input" value={fields.excerpt} onChange={(event) => update("excerpt", event.target.value)} disabled={!editable} placeholder="A concise introduction for readers…" maxLength={500} rows={3} />
            <div className="editor-classification">
              <label className="editor-field-title" htmlFor="article-section">EDITORIAL SECTION</label>
              <select id="article-section" value={fields.section} onChange={(event) => update("section", event.target.value)} disabled={!editable}>
                {editorialSections.map((section) => <option key={section.value} value={section.value}>{section.title}</option>)}
              </select>
              <label className="editor-field-title" htmlFor="article-format">CONTENT FORMAT</label>
              <select id="article-format" value={fields.format} onChange={(event) => update("format", event.target.value)} disabled={!editable}>
                {articleFormats.map((format) => <option key={format.value} value={format.value}>{format.title}</option>)}
              </select>
              <label className="editor-field-title" htmlFor="article-topics">TOPICS <span className="optional-label">SEPARATE WITH COMMAS</span></label>
              <input id="article-topics" value={fields.topics} onChange={(event) => update("topics", event.target.value)} disabled={!editable} maxLength={600} placeholder="e.g. public records, water policy" />
            </div>
            <div className="editor-separator"><span>THE STORY</span><i /></div>
            <label className="sr-only" htmlFor="article-body">Article body</label>
            <textarea id="article-body" className="editor-body-input" value={fields.body} onChange={(event) => update("body", event.target.value)} disabled={!editable} placeholder={"Start with what you know.\n\nBuild on what you can show.\n\nSeparate fact from what remains uncertain."} rows={22} />
            <div className="editor-word-count">{fields.body.trim() ? fields.body.trim().split(/\s+/).length : 0} WORDS <span>·</span> {fields.body.length.toLocaleString()} CHARACTERS</div>
          </section>
          {message && <div className={/added|archived/i.test(message) ? "notice notice-success" : "notice notice-error"} role="status">{message}</div>}
          {editable && article.availableSources && <section className="reference-manager"><span className="eyebrow"><span className="eyebrow-line" /> SUPPORTING MATERIAL</span><h2>Connect a source.</h2><p>Your private source title, URL, and notes stay private unless you enter the exact public details to share below.</p>{article.availableSources.length > 0 ? <form className="modal-form" onSubmit={addSource}><label>Source<select required value={selectedSource} onChange={(event) => setSelectedSource(event.target.value)}><option value="">Choose a source from your workspace</option>{article.availableSources.map((source) => <option key={source.id} value={source.id}>{source.title} · {source.type.toLowerCase()}</option>)}</select></label><label>Public citation label<input value={sourceLabel} onChange={(event) => setSourceLabel(event.target.value)} maxLength={240} placeholder="How should this source appear to readers?" /></label><label>Public URL <span className="optional-label">OPTIONAL — ENTER ONLY IF SAFE TO SHARE</span><input type="url" value={sourceUrl} onChange={(event) => setSourceUrl(event.target.value)} maxLength={2048} placeholder="https://…" /></label><label>Public context <span className="optional-label">OPTIONAL</span><textarea value={sourceNote} onChange={(event) => setSourceNote(event.target.value)} maxLength={1000} rows={2} placeholder="A note that is safe to share publicly." /></label><button className="button button-outline button-small" disabled={!selectedSource}>Add public reference <span>＋</span></button></form> : <p>Connect an investigation to this story to select its sources.</p>}{article.references && article.references.length > 0 && <ul className="reference-list">{article.references.map((reference) => <li key={reference.sourceId}><b>{reference.publicLabel || reference.source.title}</b><small>{reference.source.type.toLowerCase()} · {reference.publicNote || "No public context"}</small></li>)}</ul>}</section>}
          {reviewHistory.length > 0 && <section className="review-history"><span className="eyebrow"><span className="eyebrow-line" /> EDITORIAL HISTORY</span>{reviewHistory.map((submission, index) => <article key={`${submission.submittedAt}-${index}`}><span className={`status-pill status-${submission.status.toLowerCase()}`}>{submission.status.replaceAll("_", " ")}</span><time>{new Date(submission.submittedAt).toLocaleDateString()}</time>{submission.comments.map((comment, commentIndex) => <p key={commentIndex}><b>{comment.author.name}:</b> {comment.content}</p>)}</article>)}</section>}
          {published && <section className="correction-form-section" id="editorial-help"><span className="eyebrow"><span className="eyebrow-line" /> KEEP THE PUBLIC RECORD CURRENT</span><h2>Document a correction.</h2><p>Preserve reader trust by explaining what changed and why. A revised story will preserve its previous version.</p><form className="modal-form" onSubmit={createCorrection}><label>Correction category<select value={correction.category} onChange={(event) => setCorrection({ ...correction, category: event.target.value })}><option value="FACTUAL">Factual correction</option><option value="CLARIFICATION">Clarification</option><option value="UPDATED_INFORMATION">Updated information</option><option value="TYPOGRAPHICAL">Typographical correction</option><option value="RETRACTION">Retraction</option></select></label><label>What changed?<textarea required minLength={10} maxLength={5000} rows={4} value={correction.description} onChange={(event) => setCorrection({ ...correction, description: event.target.value })} placeholder="Describe the correction clearly for readers." /></label><label>Revised story text <span className="optional-label">OPTIONAL</span><textarea value={revisedBody} onChange={(event) => setRevisedBody(event.target.value)} maxLength={100000} rows={10} /></label><button className="button button-dark button-small">Add to public record <span>↗</span></button></form></section>}
          {published && article.publication && <Link className="button button-outline" href={`/article/${article.publication.slug}/${article.slug}`}>View published story ↗</Link>}
          {!published && article.status !== "ARCHIVED" && <section id="editorial-help" className="editor-editorial-help"><span className="eyebrow">BEFORE YOU SUBMIT</span><p>Submitting shares this article with the publication’s editors. Your investigation, private notes, and unselected sources remain private.</p></section>}
          {article.status === "ARCHIVED" && <section className="editor-editorial-help"><span className="eyebrow">ARCHIVED STORY</span><p>This story is not available in public discovery. Its research and references remain under their existing access rules.</p></section>}
        </main>
        <aside className="editor-right-rail"><div className="rail-card"><span className="eyebrow">YOUR DRAFT</span><div className="rail-row"><span>Word count</span><b>{fields.body.trim() ? fields.body.trim().split(/\s+/).length : 0}</b></div><div className="rail-row"><span>Status</span><b>{article.status.toLowerCase().replaceAll("_", " ")}</b></div><div className="rail-row"><span>Last saved</span><b>{savedAt ? new Date(savedAt).toLocaleString() : "Not saved yet"}</b></div></div><div className="rail-card rail-tip"><span>✳</span><b>Follow the evidence.</b><p>Link sources to specific claims before sharing your work with editors.</p><Link href="/studio">Back to your sources ↗</Link></div><div className="rail-confidential"><span>◇</span> {published ? "PUBLIC STORY · VERSIONS PRESERVED" : article.status === "ARCHIVED" ? "ARCHIVED · NOT PUBLIC" : "CONFIDENTIAL UNTIL SUBMITTED"}</div></aside>
      </div>
    </div>
  );
}
