import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ShareArticle } from "@/components/share-article";
import { editorialSections } from "@/config/editorial-sections";
import { serverApiBase } from "@/lib/server-config";

type PublicArticle = {
  title: string; subtitle: string; excerpt: string; body: string; publishedAt: string; updatedAt: string;
  section: string;
  author: { name: string; username: string; avatarUrl: string | null };
  publication: { name: string; slug: string; description: string };
  references: { publicLabel: string; publicNote: string; publicUrl: string }[];
  topics: { topic: { name: string; slug: string } }[];
  corrections: { id: string; category: string; description: string; createdAt: string }[];
};

type RouteParams = { publicationSlug: string; articleSlug: string };

async function getArticle({ publicationSlug, articleSlug }: RouteParams): Promise<PublicArticle> {
  const response = await fetch(`${serverApiBase}/public/articles/${encodeURIComponent(publicationSlug)}/${encodeURIComponent(articleSlug)}`, { cache: "no-store" });
  if (response.status === 404) notFound();
  if (!response.ok) throw new Error(`Public article request failed (${response.status})`);
  const result = await response.json() as { article: PublicArticle };
  return result.article;
}

export async function generateMetadata({ params }: { params: Promise<RouteParams> }): Promise<Metadata> {
  const article = await getArticle(await params);
  return {
    title: article.title,
    description: article.excerpt || article.subtitle,
    authors: [{ name: article.author.name, url: `/authors/${article.author.username}` }],
    openGraph: {
      type: "article",
      title: article.title,
      description: article.excerpt || article.subtitle,
      publishedTime: article.publishedAt,
      authors: [article.author.name],
      siteName: "FIELDNOTES"
    }
  };
}

export default async function PublicArticlePage({ params }: { params: Promise<RouteParams> }) {
  const article = await getArticle(await params);
  const sectionName = editorialSections.find((section) => section.value === article.section)?.title ?? "Reporting";
  const paragraphs = article.body.split(/\n{2,}/).filter((paragraph) => paragraph.trim());
  const wordCount = article.body.trim().split(/\s+/).filter(Boolean).length;
  const readingMinutes = Math.max(1, Math.ceil(wordCount / 230));
  return (
    <article className="public-article">
      <div className="article-breadcrumb"><Link href="/discover">DISCOVER</Link><span>/</span><Link href={`/sections/${editorialSections.find((section) => section.value === article.section)?.slug ?? "news-reporting"}`}>{sectionName.toUpperCase()}</Link><span>/</span><Link href={`/publications/${article.publication.slug}`}>{article.publication.name.toUpperCase()}</Link><ShareArticle /></div>
      {article.corrections.length > 0 && <aside className="correction-notice"><span>PUBLIC CORRECTION / UPDATE</span>{article.corrections.map((correction) => <p key={correction.id}><b>{correction.category.replaceAll("_", " ")}</b> — {correction.description}<small>{new Date(correction.createdAt).toLocaleDateString()}</small></p>)}</aside>}
      <header className="public-article-header"><span className="eyebrow"><span className="eyebrow-line" /> {sectionName.toUpperCase()} / {article.publication.name.toUpperCase()}</span><h1>{article.title}</h1>{article.subtitle && <p className="article-dek">{article.subtitle}</p>}{article.excerpt && <p className="article-excerpt">{article.excerpt}</p>}<div className="article-author-line"><Link className="avatar" href={`/authors/${article.author.username}`} aria-label={`View ${article.author.name}'s profile`}>{article.author.avatarUrl ? <img className="avatar-image" src={article.author.avatarUrl} alt="" referrerPolicy="no-referrer" /> : article.author.name.slice(0, 1)}</Link><span><b>{article.author.name}</b><small>Published <time dateTime={article.publishedAt}>{new Date(article.publishedAt).toLocaleDateString(undefined, { year: "numeric", month: "long", day: "numeric" })}</time>{article.updatedAt !== article.publishedAt && <> · Updated <time dateTime={article.updatedAt}>{new Date(article.updatedAt).toLocaleDateString(undefined, { year: "numeric", month: "long", day: "numeric" })}</time></>} · {readingMinutes} min read</small></span><Link href={`/authors/${article.author.username}`}>More from this reporter ↗</Link></div>{article.topics.length > 0 && <ul className="story-topics">{article.topics.map(({ topic }) => <li key={topic.slug}><Link href={`/topics/${topic.slug}`}>{topic.name}</Link></li>)}</ul>}</header>
      <div className="public-article-layout"><div className="article-body">{paragraphs.length ? paragraphs.map((paragraph, index) => <p key={index}>{paragraph}</p>) : <p>{article.body}</p>}<div className="article-endmark">F<span>/</span>N</div></div><aside className="article-aside"><span className="eyebrow">TRANSPARENCY MATTERS</span><h2>What the story stands on.</h2><p>These sources were explicitly selected for public reference by the author. Private source details remain private unless listed below.</p>{article.references.length > 0 ? <ol>{article.references.map((reference, index) => <li key={index}><span>{String(index + 1).padStart(2, "0")}</span><div>{reference.publicLabel || "Source reference"}{reference.publicNote && <small>{reference.publicNote}</small>}{reference.publicUrl && <a href={reference.publicUrl} target="_blank" rel="noreferrer">View source ↗</a>}</div></li>)}</ol> : <div className="no-references">No public references have been selected for this story.</div>}</aside></div>
      <footer className="article-footer"><span>END OF STORY</span><Link href={`/publications/${article.publication.slug}`}>More from {article.publication.name} ↗</Link></footer>
    </article>
  );
}
