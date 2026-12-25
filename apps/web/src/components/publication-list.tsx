"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { api } from "@/lib/api";

type Publication = {
  id: string;
  name: string;
  slug: string;
  description: string;
  _count: { articles: number };
};

export function PublicationList() {
  const [publications, setPublications] = useState<Publication[]>([]);
  const [state, setState] = useState<"loading" | "ready" | "error">("loading");

  useEffect(() => {
    let active = true;
    api<{ publications: Publication[] }>("/public/publications")
      .then(({ publications: items }) => {
        if (active) {
          setPublications(items.slice(0, 3));
          setState("ready");
        }
      })
      .catch(() => { if (active) setState("error"); });
    return () => { active = false; };
  }, []);

  if (state === "loading") return <p className="publication-list-state">Loading public publications…</p>;
  if (state === "error") return <p className="publication-list-state" role="status">Publications are temporarily unavailable.</p>;
  if (publications.length === 0) return <p className="publication-list-state">No public publications yet. Be among the first to create one.</p>;

  return (
    <div className="home-publication-list">
      {publications.map((publication) => (
        <Link className="home-publication-row" href={`/publications/${publication.slug}`} key={publication.id}>
          <span className="publication-monogram" aria-hidden="true">{publication.name.slice(0, 1).toUpperCase()}</span>
          <span className="home-publication-copy"><b>{publication.name}</b><small>{publication.description || "Independent publication on FIELDNOTES."}</small></span>
          <span className="home-publication-count">{publication._count.articles} {publication._count.articles === 1 ? "story" : "stories"}</span>
          <span aria-hidden="true">↗</span>
        </Link>
      ))}
    </div>
  );
}
