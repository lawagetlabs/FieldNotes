import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArticleList } from "@/components/article-list";
import { serverApiBase } from "@/lib/server-config";

type Topic = { name: string; slug: string };

async function getTopic(slug: string): Promise<Topic> {
  const response = await fetch(`${serverApiBase}/public/topics/${encodeURIComponent(slug)}`, { cache: "no-store" });
  if (response.status === 404) notFound();
  if (!response.ok) throw new Error(`Topic request failed (${response.status})`);
  const result = await response.json() as { topic: Topic };
  return result.topic;
}

export async function generateMetadata({ params }: { params: Promise<{ topic: string }> }): Promise<Metadata> {
  const topic = await getTopic((await params).topic);
  return {
    title: topic.name,
    description: `Published FIELDNOTES reporting filed under ${topic.name}.`
  };
}

export default async function TopicPage({ params }: { params: Promise<{ topic: string }> }) {
  const topic = await getTopic((await params).topic);
  return (
    <div className="topic-detail">
      <header className="topic-detail-heading">
        <Link href="/topics" className="eyebrow">← ALL TOPICS</Link>
        <h1>{topic.name}</h1>
        <p>Published work filed under {topic.name}.</p>
      </header>
      <section className="public-feed">
        <div className="feed-heading"><div><span className="eyebrow">PUBLIC REPORTING</span><h2>Stories in the record</h2></div></div>
        <ArticleList topic={topic.slug} />
      </section>
    </div>
  );
}
