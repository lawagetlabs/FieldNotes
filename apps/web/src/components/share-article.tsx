"use client";

import { useState } from "react";

export function ShareArticle() {
  const [message, setMessage] = useState("");

  async function copyLink() {
    try {
      await navigator.clipboard.writeText(window.location.href);
      setMessage("Article link copied");
    } catch {
      setMessage("Copy is unavailable; use your browser's address bar to share this article.");
    }
  }

  return (
    <div className="article-share">
      <button type="button" onClick={() => void copyLink()}>
        <svg aria-hidden="true" viewBox="0 0 24 24"><path d="M12 16V3m0 0L7 8m5-5 5 5M5 13v7h14v-7" /></svg>
        Share this story
      </button>
      <span aria-live="polite">{message}</span>
    </div>
  );
}
