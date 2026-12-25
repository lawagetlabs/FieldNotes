import Link from "next/link";
import { ArticleList } from "@/components/article-list";
import { PublicationList } from "@/components/publication-list";

export default function HomePage() {
  return (
    <>
      <section className="hero">
        <div className="hero-grain" aria-hidden="true" />
        <div className="hero-copy">
          <div className="eyebrow"><span className="eyebrow-line" /> AN INDEPENDENT JOURNALISM PLATFORM <span className="eyebrow-index">INDEPENDENT, ALWAYS</span></div>
          <h1>Independent journalism.<br />Built on <em>research.</em></h1>
          <p className="hero-intro">FIELDNOTES gives independent journalists and editorial teams a place to investigate, document, and publish stories with clarity and accountability.</p>
          <div className="hero-actions">
            <Link href="/publications" className="button button-lime">Explore publications <span>↗</span></Link>
            <Link href="/signin?create=1" className="button button-ghost">Start publishing <span>→</span></Link>
          </div>
          <div className="hero-proof"><span>PRIVATE RESEARCH <b>·</b> PUBLIC RECORD</span></div>
        </div>
        <div className="hero-art" aria-label="Abstract field notes illustration">
          <div className="map-grid" />
          <div className="map-ring map-ring-a" /><div className="map-ring map-ring-b" /><div className="map-ring map-ring-c" />
          <div className="map-line map-line-a" /><div className="map-line map-line-b" /><div className="map-line map-line-c" />
          <div className="map-point point-a"><span /></div><div className="map-point point-b"><span /></div><div className="map-point point-c"><span /></div>
          <div className="map-note note-top"><span>FIELD NOTE 04</span><b>Follow the record.</b></div>
          <div className="map-note note-bottom"><span>RESEARCH PRIVATELY</span><b>Publish transparently.</b></div>
          <div className="map-stamp">FN<br /><span>RESEARCH<br />& REPORTING</span></div>
          <span className="art-coordinates">SOURCE RECORD<br />PUBLIC REFERENCE</span>
        </div>
        <div className="hero-bottom"><span>01 — THE WORKSPACE</span><span>02 — THE PUBLICATION</span><span>SCROLL TO EXPLORE <b>↓</b></span></div>
      </section>
      <section className="intro-strip">
        <span className="section-index">FIELDNOTES / 001</span>
        <p>Reporting is a process, not a post.<br /><em>Keep every part of it connected.</em></p>
        <span className="intro-note">From the first source<br />to the published correction.</span>
      </section>
      <section className="principles-section">
        <div className="section-heading"><div><span className="eyebrow eyebrow-light"><span className="eyebrow-line" /> ONE HOME FOR THE WHOLE STORY</span><h2>From the first lead<br />to the <em>lasting record.</em></h2></div><p>Research tools and publishing, connected by design. Your confidential workspace stays yours. Your published work stands on its own.</p></div>
        <div className="principle-grid">
          <article><span className="principle-number">01</span><span className="principle-icon">⌕</span><h3>Investigate<br />with intention.</h3><p>Gather sources, preserve notes, and connect the evidence without losing sight of where it came from.</p><Link href="/signin?create=1">Open your studio <b>↗</b></Link></article>
          <article><span className="principle-number">02</span><span className="principle-icon">⌁</span><h3>Build on<br />what you know.</h3><p>Draft alongside your research. Trace each claim to its source and carry your strongest work forward.</p><Link href="/signin?create=1">Write a story <b>↗</b></Link></article>
          <article><span className="principle-number">03</span><span className="principle-icon">↗</span><h3>Publish with<br />transparency.</h3><p>Collaborate with editors, document corrections, and show readers how the record evolves.</p><Link href="/discover">Read the reporting <b>↗</b></Link></article>
        </div>
      </section>
      <section className="latest-section">
        <div className="latest-heading"><div><span className="eyebrow"><span className="eyebrow-line" /> THE PUBLIC RECORD</span><h2>Stories worth<br /><em>staying with.</em></h2></div><Link className="button button-outline" href="/discover">All reporting <span>↗</span></Link></div>
        <ArticleList />
      </section>
      <section className="home-publications-section">
        <div className="home-publications-heading">
          <div><span className="eyebrow"><span className="eyebrow-line" /> INDEPENDENT VOICES</span><h2>Publications with<br /><em>something to say.</em></h2></div>
          <Link href="/publications">Explore all publications <span aria-hidden="true">↗</span></Link>
        </div>
        <PublicationList />
      </section>
      <section className="home-topics-section">
        <div><span className="eyebrow"><span className="eyebrow-line" /> FOLLOW A QUESTION</span><h2>Explore by topic.</h2></div>
        <div className="home-topic-links">
          <p>Topic archives reflect tags chosen for published stories; they are never empty placeholders.</p>
          <Link href="/topics">Browse published topics <span aria-hidden="true">↗</span></Link>
          <Link className="all-topics-link" href="/sections">Browse editorial sections <span aria-hidden="true">↗</span></Link>
        </div>
      </section>
      <section className="manifesto">
        <span className="eyebrow eyebrow-light"><span className="eyebrow-line" /> OUR POINT OF VIEW</span>
        <blockquote>“The work behind a story<br />should be <em>as trustworthy</em><br />as the story itself.”</blockquote>
        <div className="manifesto-bottom"><span>RESEARCH PRIVATELY.<br />PUBLISH TRANSPARENTLY.</span><span className="manifesto-mark">F<span>/</span>N</span><span>BUILT FOR INDEPENDENT<br />REPORTING, EVERYWHERE.</span></div>
      </section>
      <section className="closing-cta"><div><span className="eyebrow"><span className="eyebrow-line" /> YOUR NEXT QUESTION STARTS HERE</span><h2>Make room for<br /><em>the whole story.</em></h2></div><Link className="button button-dark" href="/signin?create=1">Start your Fieldnotes <span>↗</span></Link></section>
    </>
  );
}
