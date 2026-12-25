"use client";

import { useEffect, useState } from "react";

export function ThemeToggle({ className = "" }: { className?: string }) {
  const [dark, setDark] = useState(false);

  useEffect(() => {
    setDark(document.documentElement.dataset.theme === "dark");
    const syncTheme = (event: Event) => {
      const theme = (event as CustomEvent<"light" | "dark">).detail;
      setDark(theme === "dark");
    };
    window.addEventListener("fieldnotes-theme-change", syncTheme);
    return () => window.removeEventListener("fieldnotes-theme-change", syncTheme);
  }, []);

  function toggleTheme() {
    const nextTheme = dark ? "light" : "dark";
    document.documentElement.dataset.theme = nextTheme;
    window.localStorage.setItem("fieldnotes-theme", nextTheme);
    window.dispatchEvent(new CustomEvent("fieldnotes-theme-change", { detail: nextTheme }));
    setDark(nextTheme === "dark");
  }

  return (
    <button
      className={`theme-toggle ${className}`}
      type="button"
      onClick={toggleTheme}
      aria-label={`Switch to ${dark ? "light" : "dark"} theme`}
      title={`Switch to ${dark ? "light" : "dark"} theme`}
    >
      {dark ? (
        <svg aria-hidden="true" viewBox="0 0 24 24"><circle cx="12" cy="12" r="4" /><path d="M12 2v2m0 16v2M4.93 4.93l1.42 1.42m11.3 11.3 1.42 1.42M2 12h2m16 0h2M4.93 19.07l1.42-1.42m11.3-11.3 1.42-1.42" /></svg>
      ) : (
        <svg aria-hidden="true" viewBox="0 0 24 24"><path d="M20.4 15.4A8.5 8.5 0 0 1 8.6 3.6 8.5 8.5 0 1 0 20.4 15.4Z" /></svg>
      )}
      <span className="sr-only">{dark ? "Dark theme" : "Light theme"}</span>
    </button>
  );
}
