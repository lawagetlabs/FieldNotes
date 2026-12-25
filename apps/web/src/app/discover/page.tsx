"use client";

import Link from "next/link";
import { useDeferredValue, useEffect, useState } from "react";
import { ArticleList } from "@/components/article-list";
import { articleFormats, editorialSections } from "@/config/editorial-sections";
import { api } from "@/lib/api";

type Publication = { name: string; slug: string };
type Topic = { name: string; slug: string };

export default function DiscoverPage() {
  const [query, setQuery] = useState("");
  const [section, setSection] = useState("");
  const [format, setFormat] = useState("");
  const [topic, setTopic] = useState("");
  const [publication, setPublication] = useState("");
  const [author, setAuthor] = useState("");
  const [since, setSince] = useState("");
  const [publications, setPublications] = useState<Publication[]>([]);
  const [topics, setTopics] = useState<Topic[]>([]);
  const [filterError, setFilterError] = useState("");
  const deferred = useDeferredValue(query);

  useEffect(() => {
    let active = true;
    Promise.all([
      api<{ publications: Publication[] }>("/public/publications"),
      api<{ topics: Topic[] }>("/public/topics")
    ]).then(([publicationResult, topicResult]) => {
      if (active) {
        setPublications(publicationResult.publications);
        setTopics(topicResult.topics);
      }
    }).catch(() => {
      if (active) setFilterError("Some discovery filters could not be loaded.");
    });
    return () => { active = false; };
  }, []);

  function clearFilters() {
    setSection("");
    setFormat("");
    setTopic("");
    setPublication("");
    setAuthor("");
    setSince("");
    setQuery("");
  }

  return (
    <div className="public-page">
      <section className="public-page-hero discover-hero"><div><span className="eyebrow"><span className="eyebrow-line" /> THE PUBLIC RECORD</span><h1>Reporting with<br /><em>room to breathe.</em></h1><p>Find independent stories grounded in original research, careful sourcing, and a commitment to the record.</p></div><div className="public-hero-art"><span>✳</span><i /><b>FIELD<br />REPORT</b></div></section>
      <section className="public-feed">
        <div className="feed-heading"><div><span className="eyebrow">STORIES & INVESTIGATIONS</span><h2>Latest reporting</h2></div><div className="discovery-actions"><Link href="/sections">Browse sections ↗</Link><Link href="/feed.xml">RSS feed ↗</Link></div></div>
        <div className="discovery-filters">
          <label>Search<input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Headline, summary, subject" aria-label="Search reporting" /></label>
          <label>Section<select value={section} onChange={(event) => setSection(event.target.value)}><option value="">All sections</option>{editorialSections.map((item) => <option key={item.value} value={item.value}>{item.title}</option>)}</select></label>
          <label>Format<select value={format} onChange={(event) => setFormat(event.target.value)}><option value="">All formats</option>{articleFormats.map((item) => <option key={item.value} value={item.value}>{item.title}</option>)}</select></label>
          <label>Topic<select value={topic} onChange={(event) => setTopic(event.target.value)}><option value="">All topics</option>{topics.map((item) => <option key={item.slug} value={item.slug}>{item.name}</option>)}</select></label>
          <label>Publication<select value={publication} onChange={(event) => setPublication(event.target.value)}><option value="">All publications</option>{publications.map((item) => <option key={item.slug} value={item.slug}>{item.name}</option>)}</select></label>
          <label>Reporter<input value={author} onChange={(event) => setAuthor(event.target.value)} placeholder="Username" /></label>
          <label>Published<select value={since} onChange={(event) => setSince(event.target.value)}><option value="">Any time</option><option value="7d">Past 7 days</option><option value="30d">Past 30 days</option><option value="365d">Past year</option></select></label>
          <button className="text-button" type="button" onClick={clearFilters}>Clear filters</button>
        </div>
        {filterError && <p className="inline-hint" role="status">{filterError} Search and section filters remain available.</p>}
        <ArticleList search={deferred.trim()} section={section || undefined} format={format || undefined} topic={topic || undefined} publication={publication || undefined} author={author.trim() || undefined} since={since || undefined} />
      </section>
      <section className="discover-footer"><span className="eyebrow"><span className="eyebrow-line" /> YOUR NEXT QUESTION</span><p>Reporting begins in the quiet work before the story.</p><Link className="button button-dark" href="/signin?create=1">Open a research studio <span>↗</span></Link></section>
    </div>
  );
}
