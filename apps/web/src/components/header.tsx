"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { ApiError } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { ThemeToggle } from "@/components/theme-toggle";

const publicLinks = [
  { label: "Discover", href: "/discover" },
  { label: "Publications", href: "/publications" },
  { label: "Investigations", href: "/investigations" },
  { label: "Topics", href: "/topics" },
  { label: "Engineering", href: "/sections/engineering" }
];

export function Header() {
  const { user, loading, signOut } = useAuth();
  const pathname = usePathname();
  const router = useRouter();
  const [error, setError] = useState("");
  const [menuOpen, setMenuOpen] = useState(false);

  useEffect(() => {
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === "Escape") setMenuOpen(false);
    };
    window.addEventListener("keydown", closeOnEscape);
    return () => window.removeEventListener("keydown", closeOnEscape);
  }, []);

  async function handleSignOut() {
    setError("");
    try {
      await signOut();
      router.push("/signin");
      router.refresh();
    } catch (problem) {
      setError(problem instanceof ApiError ? problem.message : "Could not sign out. Please try again.");
    }
  }

  async function handleSignOutAndReturn() {
    setError("");
    try {
      await signOut();
      router.replace("/signin");
    } catch (problem) {
      setError(problem instanceof ApiError ? problem.message : "Could not sign out. Please try again.");
    }
  }

  function closeMenu() {
    setMenuOpen(false);
  }

  return (
    <>
      <header className="site-header">
        <Link className="brand" href="/" aria-label="Fieldnotes home" onClick={closeMenu}>
          <span className="brand-mark" aria-hidden="true">F</span>
          <span>FIELDNOTES</span>
        </Link>
        <nav id="main-navigation" className={menuOpen ? "main-nav main-nav-open" : "main-nav"} aria-label="Main navigation">
          {publicLinks.map(({ label, href }) => {
            const active = href === "/" ? pathname === "/" : pathname === href || pathname.startsWith(`${href}/`);
            return <Link key={href} className={active ? "active" : ""} href={href} onClick={closeMenu}>{label}</Link>;
          })}
          <Link className="mobile-search-link" href="/discover" onClick={closeMenu}>Search reporting</Link>
          {user && <Link className="mobile-studio-link" href="/studio" onClick={closeMenu}>Research studio</Link>}
          {user && <Link className="mobile-studio-link" href="/settings" onClick={closeMenu}>Account settings</Link>}
          {user && <button className="mobile-sign-in mobile-menu-sign-out" onClick={() => { closeMenu(); void handleSignOutAndReturn(); }}>Sign out</button>}
          {!loading && !user && <Link className="mobile-sign-in" href="/signin" onClick={closeMenu}>Sign in</Link>}
        </nav>
        <div className="header-actions">
          <Link className="search-link" href="/discover" aria-label="Search reporting" title="Search reporting">
            <svg aria-hidden="true" viewBox="0 0 24 24"><circle cx="10.8" cy="10.8" r="6.8" /><path d="m16 16 5 5" /></svg>
          </Link>
          <ThemeToggle />
          {loading ? <span className="loading-dot" aria-label="Loading account" /> : user ? (
            <>
              <Link className="header-studio-link" href="/studio">Research studio</Link>
              <Link className="avatar-link" href="/settings" aria-label={`Account settings for ${user.name}`}>
                <span className="avatar">{user.name.slice(0, 1).toUpperCase()}</span>
              </Link>
              <Link className="text-button desktop-only" href="/settings">Account</Link>
              <button className="text-button desktop-only" onClick={handleSignOut}>Sign out</button>
            </>
          ) : (
            <>
              <Link className="text-button sign-in-link" href="/signin">Sign in</Link>
              <Link className="button button-dark button-small header-cta" href="/signin?create=1">Start publishing <span aria-hidden="true">↗</span></Link>
            </>
          )}
          <button
            className="mobile-menu-toggle"
            type="button"
            aria-label={menuOpen ? "Close navigation menu" : "Open navigation menu"}
            aria-expanded={menuOpen}
            aria-controls="main-navigation"
            onClick={() => setMenuOpen((open) => !open)}
          >
            <span /><span />
          </button>
        </div>
      </header>
      {error && <div className="notice notice-error" role="alert">{error}</div>}
    </>
  );
}
