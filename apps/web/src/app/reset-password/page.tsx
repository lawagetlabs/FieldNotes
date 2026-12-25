"use client";

import Link from "next/link";
import { FormEvent, useEffect, useState } from "react";
import { api, ApiError } from "@/lib/api";

export default function ResetPasswordPage() {
  const [token, setToken] = useState("");
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    const resetToken = new URLSearchParams(window.location.search).get("token") || "";
    setToken(resetToken);
    if (resetToken) window.history.replaceState(null, "", window.location.pathname);
  }, []);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setMessage("");
    const form = new FormData(event.currentTarget);
    try {
      const result = await api<{ message: string }>("/auth/reset-password", {
        method: "POST",
        body: JSON.stringify({ token, password: form.get("password") })
      });
      setMessage(result.message);
    } catch (error) {
      setMessage(error instanceof ApiError ? error.message : "Could not reset your password. Please try again.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="auth-page auth-page-simple">
      <div className="auth-form-side">
        <div className="auth-form-wrap">
          <span className="eyebrow"><span className="eyebrow-line" /> ACCOUNT RECOVERY</span>
          <h2>Choose a new<br />password.</h2>
          <p className="auth-lede">Use at least 12 characters. Reset links expire after 30 minutes and work once.</p>
          <form className="auth-form" onSubmit={submit}>
            <label>New password<input autoComplete="new-password" name="password" type="password" required minLength={12} maxLength={128} placeholder="At least 12 characters" /></label>
            {message && <div className="notice" role="status">{message}</div>}
            <button className="button button-dark auth-submit" type="submit" disabled={busy || !token}>{busy ? "Updating…" : "Update password"} <span>↗</span></button>
          </form>
          <p className="auth-toggle"><Link href="/signin">Return to sign in</Link></p>
        </div>
      </div>
    </section>
  );
}
