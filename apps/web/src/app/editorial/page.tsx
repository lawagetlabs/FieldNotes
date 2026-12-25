"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import { ApiError, api } from "@/lib/api";
import { useAuth } from "@/lib/auth";

type Submission = {
  id: string;
  status: string;
  message: string;
  submittedAt: string;
  publication: { name: string };
  article: { id: string; title: string; subtitle: string; excerpt: string; body: string; author: { name: string } };
  comments: { id: string; content: string; createdAt: string; author: { name: string } }[];
};

export default function EditorialPage() {
  const router = useRouter();
  const { user, loading: authLoading } = useAuth();
  const [submissions, setSubmissions] = useState<Submission[]>([]);
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState("");
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    try {
      const result = await api<{ submissions: Submission[] }>("/editorial/submissions");
      setSubmissions(result.submissions);
      setError("");
    } catch (problem) {
      if (problem instanceof ApiError && problem.status === 401) router.replace("/signin");
      else setError(problem instanceof ApiError ? problem.message : "The editorial desk could not be loaded.");
    } finally {
      setLoading(false);
    }
  }, [router]);

  useEffect(() => {
    if (!authLoading && user) void load();
    if (!authLoading && !user) router.replace("/signin");
  }, [authLoading, user, load, router]);

  async function setStatus(id: string, status: string, comment?: string) {
    setBusyId(id);
    setError("");
    try {
      await api(`/editorial/submissions/${id}`, { method: "PATCH", body: JSON.stringify({ status, comment }) });
      await load();
    } catch (problem) {
      setError(problem instanceof ApiError ? problem.message : "The review could not be saved.");
    } finally {
      setBusyId("");
    }
  }

  async function publish(id: string, articleId: string) {
    setBusyId(id);
    setError("");
    try {
      await api(`/articles/${articleId}/publish`, { method: "POST" });
      await load();
    } catch (problem) {
      setError(problem instanceof ApiError ? problem.message : "Could not publish this story.");
    } finally {
      setBusyId("");
    }
  }

  if (authLoading || loading) return <div className="page-loading"><span className="loading-dot" /> Opening editorial desk…</div>;
  return (
    <div className="workspace-page">
      <aside className="workspace-sidebar"><Link href="/" className="workspace-logo"><span>F</span> FIELDNOTES</Link><div className="workspace-label">EDITORIAL</div><nav className="workspace-nav"><Link href="/studio"><span>◫</span> Research studio</Link><Link className="workspace-nav-active" href="/editorial"><span>☷</span> Submissions <small>{submissions.filter((item) => !["PUBLISHED", "REJECTED"].includes(item.status)).length}</small></Link></nav><div className="sidebar-security"><span>◇</span><b>Editorial boundaries</b><p>Submissions share only the article. Private investigations, notes, and unselected sources stay with the journalist.</p></div><Link className="sidebar-create-link" href="/studio">← Back to studio</Link></aside>
      <main className="workspace-main">
        <div className="workspace-topline"><span>EDITORIAL DESK <b>/</b> SUBMISSIONS</span><span>PUBLICATION REVIEW <i /></span></div>
        <section className="workspace-welcome editorial-welcome"><div><span className="eyebrow"><span className="eyebrow-line" /> THE EDITORIAL DESK</span><h1>Good work gets<br /><em>good attention.</em></h1><p>Review submitted stories, leave clear notes, and publish only when the record is ready.</p></div></section>
        {error && <div className="notice notice-error" role="alert">{error}</div>}
        <section className="workspace-section">
          <div className="workspace-section-heading"><div><span className="eyebrow"><span className="eyebrow-line" /> INCOMING WORK</span><h2>Submissions <span>{submissions.length}</span></h2></div></div>
          {submissions.length === 0 ? <div className="workspace-empty"><span>☷</span><div><b>The desk is clear for now.</b><p>Stories submitted to publications you edit will appear here.</p></div></div> :
            <div className="submission-list">{submissions.map((submission) => <article className="submission-card" key={submission.id}>
              <div className="submission-top"><span className={`status-pill status-${submission.status.toLowerCase()}`}>{submission.status.replaceAll("_", " ")}</span><span>{submission.publication.name}</span><small>Submitted {new Date(submission.submittedAt).toLocaleDateString()}</small></div>
              <div className="submission-body"><div><h3>{submission.article.title}</h3>{submission.article.subtitle && <p className="story-subtitle">{submission.article.subtitle}</p>}<p>{submission.article.excerpt || submission.message || "No summary provided."}</p><span className="submission-author">BY {submission.article.author.name.toUpperCase()}</span><details className="submission-preview"><summary>Read submitted story</summary><div>{submission.article.body.split(/\n{2,}/).filter(Boolean).map((paragraph, index) => <p key={index}>{paragraph}</p>)}</div></details></div><div className="submission-actions">
                {["SUBMITTED", "IN_REVIEW"].includes(submission.status) && <><button disabled={busyId === submission.id} onClick={() => void setStatus(submission.id, "IN_REVIEW")}>{busyId === submission.id ? "Saving…" : "Mark in review"}</button><button disabled={busyId === submission.id} onClick={() => {
                  const comment = window.prompt("What should the journalist revise?");
                  if (comment?.trim()) void setStatus(submission.id, "REVISION_REQUESTED", comment.trim());
                }}>Request revisions</button><button className="approve-button" disabled={busyId === submission.id} onClick={() => void setStatus(submission.id, "APPROVED", "Approved for publication.")}>Approve story ↗</button></>}
                {submission.status === "APPROVED" && <button className="approve-button" disabled={busyId === submission.id} onClick={() => void publish(submission.id, submission.article.id)}>{busyId === submission.id ? "Publishing…" : "Publish to public ↗"}</button>}
                {["REVISION_REQUESTED", "REJECTED"].includes(submission.status) && <button disabled={busyId === submission.id} onClick={() => void setStatus(submission.id, "IN_REVIEW", "Reopened for review.")}>Reopen review</button>}
              </div></div>
              {submission.comments.length > 0 && <div className="review-comments"><span className="eyebrow">REVIEW NOTES</span>{submission.comments.map((comment) => <p key={comment.id}><b>{comment.author.name}</b> · {comment.content}</p>)}</div>}
            </article>)}</div>}
        </section>
      </main>
    </div>
  );
}
