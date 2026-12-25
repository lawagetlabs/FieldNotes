"use client";

import Link from "next/link";
import { FormEvent, useState } from "react";
import { api, ApiError } from "@/lib/api";

export default function ForgotPasswordPage() {
  const [email, setEmail] = useState("");
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setMessage("");
    try {
      const result = await api<{ message: string }>("/auth/request-password-reset", {
        method: "POST",
        body: JSON.stringify({ email })
      });
      setMessage(result.message);
    } catch (error) {
      setMessage(error instanceof ApiError ? error.message : "Could not submit the request. Please try again.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="auth-page auth-page-simple">
      <div className="auth-form-side">
        <div className="auth-form-wrap">
          <span className="eyebrow"><span className="eyebrow-line" /> ACCOUNT RECOVERY</span>
          <h2>Reset your<br />password.</h2>
          <p className="auth-lede">Enter your account email and we’ll send a reset link if an account is eligible.</p>
          <form className="auth-form" onSubmit={submit}>
            <label>Email address<input autoComplete="email" name="email" type="email" required value={email} onChange={(event) => setEmail(event.target.value)} placeholder="you@example.com" /></label>
            {message && <div className="notice" role="status">{message}</div>}
            <button className="button button-dark auth-submit" type="submit" disabled={busy}>{busy ? "Sending…" : "Send reset link"} <span>↗</span></button>
          </form>
          <p className="auth-toggle"><Link href="/signin">Return to sign in</Link></p>
        </div>
      </div>
    </section>
  );
}
