import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { informationPages } from "@/config/information-pages";

function getPage(slug: string[]) {
  return informationPages[`/${slug.join("/")}`];
}

export async function generateMetadata({ params }: { params: Promise<{ slug: string[] }> }): Promise<Metadata> {
  const page = getPage((await params).slug);
  if (!page) return {};
  return {
    title: page.title,
    description: page.lede,
    robots: page.status === "draft" ? { index: false, follow: true } : undefined
  };
}

export default async function InformationPage({ params }: { params: Promise<{ slug: string[] }> }) {
  const { slug } = await params;
  const page = getPage(slug);
  if (!page) notFound();
  const path = `/${slug.join("/")}`;
  const title = path.split("/").filter(Boolean).map((part) => part.replaceAll("-", " ")).join(" / ");

  return (
    <div className="information-page">
      <div className="information-breadcrumb"><Link href="/">FIELDNOTES</Link><span>/</span><span>{title}</span></div>
      <header className="information-header">
        <span className="eyebrow"><span className="eyebrow-line" /> {page.eyebrow}</span>
        <h1>{page.title}</h1>
        <p>{page.lede}</p>
        {page.status && (
          <span className={`information-status information-status-${page.status}`}>
            {page.status === "draft" ? "Draft — review required before launch" : "Not available yet"}
          </span>
        )}
      </header>
      <div className="information-content">
        {page.sections.map((section, index) => (
          <section className="information-section" key={section.title}>
            <span className="information-index">{String(index + 1).padStart(2, "0")}</span>
            <div><h2>{section.title}</h2><p>{section.body}</p></div>
          </section>
        ))}
      </div>
      <aside className="information-next">
        <span className="eyebrow">CONTINUE EXPLORING</span>
        <div>
          <Link href="/discover">Read published reporting <span aria-hidden="true">↗</span></Link>
          <Link href="/signin?create=1">Start publishing <span aria-hidden="true">↗</span></Link>
        </div>
      </aside>
    </div>
  );
}
