import type { Metadata } from "next";
import Link from "next/link";
import { ArticleList } from "@/components/article-list";

export const metadata: Metadata = {
  title: "Investigations",
  description: "Read published reporting from FIELDNOTES publications."
};

export default function InvestigationsPage() {
  return (
    <div className="investigations-page">
      <header className="investigations-heading">
        <div><span className="eyebrow"><span className="eyebrow-line" /> THE PUBLIC RECORD</span><h1>Investigations,<br /><em>in the open.</em></h1></div>
        <p>Read published work from independent journalists and publications. Private research is not included in this public record.</p>
      </header>
      <section className="public-feed">
        <div className="feed-heading"><div><span className="eyebrow">PUBLISHED STORIES</span><h2>Latest reporting</h2></div><Link href="/discover">Search the archive ↗</Link></div>
        <ArticleList section="INVESTIGATIONS" />
      </section>
    </div>
  );
}
