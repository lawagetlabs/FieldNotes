"use client";

import { useParams } from "next/navigation";
import { useEffect, useState } from "react";
import { ArticleList } from "@/components/article-list";
import { ApiError, api } from "@/lib/api";

type Author = { name: string; username: string; avatarUrl: string | null; bio: string; accountDeleted: boolean };

export default function AuthorPage() {
  const { username } = useParams<{ username: string }>();
  const [author, setAuthor] = useState<Author | null>(null);
  const [error, setError] = useState("");
  useEffect(() => {
    api<{ author: Author }>(`/public/authors/${username}`)
      .then(({ author: result }) => setAuthor(result))
      .catch((problem: unknown) => setError(problem instanceof ApiError ? problem.message : "Reporter is unavailable."));
  }, [username]);
  if (!author) return <div className="page-loading">{error || "Finding this reporter…"}</div>;
  return <div className="public-page"><section className="publication-masthead author-masthead">{author.avatarUrl ? <img className="avatar author-avatar" src={author.avatarUrl} alt={`${author.name} profile`} referrerPolicy="no-referrer" /> : <span className="avatar author-avatar">{author.name.slice(0, 1)}</span>}<span className="eyebrow"><span className="eyebrow-line" /> {author.accountDeleted ? "FORMER CONTRIBUTOR" : "INDEPENDENT REPORTER"}</span><h1>{author.name}</h1><p>@{author.username}</p>{author.bio && <p className="author-bio">{author.bio}</p>}</section><section className="public-feed"><div className="feed-heading"><div><span className="eyebrow">THE PUBLIC RECORD</span><h2>Published reporting</h2></div></div><ArticleList author={author.username} /></section></div>;
}
