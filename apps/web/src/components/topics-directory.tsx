"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { api } from "@/lib/api";

type Topic = { name: string; slug: string };

export function TopicsDirectory() {
  const [topics, setTopics] = useState<Topic[]>([]);
  const [state, setState] = useState<"loading" | "ready" | "error">("loading");

  useEffect(() => {
    let active = true;
    api<{ topics: Topic[] }>("/public/topics")
      .then(({ topics: items }) => {
        if (active) {
          setTopics(items);
          setState("ready");
        }
      })
      .catch(() => {
        if (active) setState("error");
      });
    return () => { active = false; };
  }, []);

  return state === "loading" ? <div className="page-loading">Loading published topics…</div> :
    state === "error" ? <div className="notice notice-error" role="alert">Published topics are unavailable right now. Try again shortly.</div> :
      topics.length === 0 ? <div className="empty-state"><h2>No topics in the public record yet</h2><p>Topics will appear here when published stories are tagged by their authors.</p></div> :
        <div className="topic-list">
          {topics.map((topic, index) => (
            <Link className="topic-row" href={`/topics/${topic.slug}`} key={topic.slug}>
              <span>{String(index + 1).padStart(2, "0")}</span>
              <div><h2>{topic.name}</h2><p>Published work filed under {topic.name}.</p></div>
              <b aria-hidden="true">↗</b>
            </Link>
          ))}
        </div>;
}
