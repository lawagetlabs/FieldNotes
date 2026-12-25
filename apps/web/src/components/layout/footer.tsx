"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { footerGroups } from "@/config/footer";
import { ThemeToggle } from "@/components/theme-toggle";

const socialAccounts: [string, string | undefined][] = [
  ["LinkedIn", process.env.NEXT_PUBLIC_SOCIAL_LINKEDIN_URL],
  ["X", process.env.NEXT_PUBLIC_SOCIAL_X_URL],
  ["Instagram", process.env.NEXT_PUBLIC_SOCIAL_INSTAGRAM_URL],
  ["Facebook", process.env.NEXT_PUBLIC_SOCIAL_FACEBOOK_URL],
  ["YouTube", process.env.NEXT_PUBLIC_SOCIAL_YOUTUBE_URL],
  ["GitHub", process.env.NEXT_PUBLIC_SOCIAL_GITHUB_URL]
];
const socialLinks = socialAccounts.flatMap(([label, value]): [string, string][] => {
  if (!value || !URL.canParse(value)) return [];
  const url = new URL(value);
  return url.protocol === "https:" ? [[label, url.toString()]] : [];
});

function FooterGroup({
  group,
  index,
  expanded,
  onToggle
}: {
  group: (typeof footerGroups)[number];
  index: number;
  expanded: boolean;
  onToggle: () => void;
}) {
  return (
    <section className="footer-group">
      <h3>
        <button type="button" aria-expanded={expanded} aria-controls={`footer-links-${index}`} onClick={onToggle}>
          {group.title}<span aria-hidden="true">{expanded ? "−" : "+"}</span>
        </button>
      </h3>
      <ul id={`footer-links-${index}`} className={expanded ? "footer-links footer-links-open" : "footer-links"}>
        {group.links.map((link) => (
          <li key={link.href}>
            <Link href={link.href}>
              {link.label}
              {link.availability === "draft" && <span className="footer-link-status">Draft</span>}
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}

export function Footer() {
  const [wideViewport, setWideViewport] = useState(false);
  const [expandedGroups, setExpandedGroups] = useState<Record<number, boolean>>({});

  useEffect(() => {
    const media = window.matchMedia("(min-width: 721px)");
    const update = () => setWideViewport(media.matches);
    update();
    media.addEventListener("change", update);
    return () => media.removeEventListener("change", update);
  }, []);

  return (
    <footer className="site-footer">
      <div className="footer-main">
        <div className="footer-intro">
          <Link href="/" className="footer-wordmark" aria-label="Fieldnotes home">
            <span className="brand-mark">F</span> FIELDNOTES
          </Link>
          <h2>Independent journalism.<br /><em>Built on research.</em></h2>
          <p>A publishing and research platform for independent journalists, writers, and editorial organizations.</p>
          <div className="footer-actions">
            <Link href="/signin?create=1">Create a publication <span aria-hidden="true">↗</span></Link>
            <Link href="/discover">Explore reporting <span aria-hidden="true">↗</span></Link>
          </div>
          {socialLinks.length > 0 && (
            <nav className="footer-social" aria-label="Social media">
              {socialLinks.map(([label, href]) => (
                <a key={label} href={href} target="_blank" rel="noreferrer" aria-label={label}>{label}</a>
              ))}
            </nav>
          )}
        </div>
        <div className="footer-navigation">
          {footerGroups.map((group, index) => (
            <FooterGroup
              key={group.title}
              group={group}
              index={index}
              expanded={expandedGroups[index] ?? wideViewport}
              onToggle={() => setExpandedGroups((current) => ({ ...current, [index]: !(current[index] ?? wideViewport) }))}
            />
          ))}
        </div>
      </div>
      <div className="footer-bottom">
        <span>© {new Date().getFullYear()} FIELDNOTES. All rights reserved.</span>
        <span className="footer-bottom-motto">Independent journalism. Built on research.</span>
        <nav aria-label="Legal">
          <Link href="/legal/privacy">Privacy</Link>
          <Link href="/legal/terms">Terms</Link>
          <Link href="/legal/cookies">Cookies</Link>
          <Link href="/engineering/accessibility">Accessibility</Link>
        </nav>
        <ThemeToggle className="footer-theme-toggle" />
      </div>
    </footer>
  );
}
