"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { api } from "@/lib/api";

type Section = { slug: string; title: string; description: string; articleCount: number };

export function SectionDirectory() {
  const [sections, setSections] = useState<Section[]>([]);
  const [state, setState] = useState<"loading" | "ready" | "error">("loading");

  useEffect(() => {
    let active = true;
    api<{ sections: Section[] }>("/public/sections")
      .then(({ sections: items }) => {
        if (active) {
          setSections(items);
          setState("ready");
        }
      })
      .catch(() => { if (active) setState("error"); });
    return () => { active = false; };
  }, []);

  if (state === "loading") return <div className="page-loading">Loading editorial sections…</div>;
  if (state === "error") return <div className="notice notice-error" role="alert">Editorial sections are unavailable right now. Try again shortly.</div>;

  return (
    <div className="section-directory">
      {sections.map((section, index) => (
        <Link className="section-directory-row" href={section.slug === "investigations" ? "/investigations" : `/sections/${section.slug}`} key={section.slug}>
          <span>{String(index + 1).padStart(2, "0")}</span>
          <div><h2>{section.title}</h2><p>{section.description}</p></div>
          <small>{section.articleCount} {section.articleCount === 1 ? "story" : "stories"}</small>
          <b aria-hidden="true">↗</b>
        </Link>
      ))}
    </div>
  );
}
