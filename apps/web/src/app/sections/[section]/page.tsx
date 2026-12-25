import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArticleList } from "@/components/article-list";
import { sectionBySlug } from "@/config/editorial-sections";

export async function generateMetadata({ params }: { params: Promise<{ section: string }> }): Promise<Metadata> {
  const section = sectionBySlug((await params).section);
  if (!section) return {};
  return { title: section.title, description: section.description };
}

export default async function SectionPage({ params }: { params: Promise<{ section: string }> }) {
  const section = sectionBySlug((await params).section);
  if (!section) notFound();
  return (
    <div className="topic-detail">
      <header className="topic-detail-heading">
        <Link href="/sections" className="eyebrow">← ALL SECTIONS</Link>
        <h1>{section.title}</h1>
        <p>{section.description}</p>
      </header>
      <section className="public-feed">
        <div className="feed-heading"><div><span className="eyebrow">PUBLISHED REPORTING</span><h2>Stories in this section</h2></div></div>
        <ArticleList section={section.value} />
      </section>
    </div>
  );
}
