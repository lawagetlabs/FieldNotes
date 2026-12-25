"use client";

import Link from "next/link";
import { FormEvent, useEffect, useRef, useState } from "react";
import { api, ApiError } from "@/lib/api";

export default function VerifyEmailPage() {
  const [status, setStatus] = useState("Checking your verification link…");
  const [email, setEmail] = useState("");
  const [busy, setBusy] = useState(false);
  const verificationStarted = useRef(false);

  useEffect(() => {
    if (verificationStarted.current) return;
    verificationStarted.current = true;
    const token = new URLSearchParams(window.location.search).get("token");
    if (!token) {
      setStatus("Enter your email below to request a fresh verification link.");
      return;
    }
    window.history.replaceState(null, "", window.location.pathname);
    void api<{ message: string }>(`/auth/verify-email?token=${encodeURIComponent(token)}`)
      .then((result) => setStatus(result.message))
      .catch((error: unknown) => setStatus(error instanceof ApiError ? error.message : "Could not verify this link. Please try again."));
  }, []);

  async function resend(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setStatus("");
    try {
      const result = await api<{ message: string }>("/auth/resend-verification", {
        method: "POST",
        body: JSON.stringify({ email })
      });
      setStatus(result.message);
    } catch (error) {
      setStatus(error instanceof ApiError ? error.message : "Could not send a verification email. Please try again.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="auth-page auth-page-simple">
      <div className="auth-form-side">
        <div className="auth-form-wrap">
          <span className="eyebrow"><span className="eyebrow-line" /> EMAIL VERIFICATION</span>
          <h2>Confirm your<br />address.</h2>
          <p className="auth-lede" role="status">{status}</p>
          <form className="auth-form" onSubmit={resend}>
            <label>Email address<input autoComplete="email" name="email" type="email" required value={email} onChange={(event) => setEmail(event.target.value)} placeholder="you@example.com" /></label>
            <button className="button button-dark auth-submit" type="submit" disabled={busy}>{busy ? "Sending…" : "Resend verification email"} <span>↗</span></button>
          </form>
          <p className="auth-toggle"><Link href="/signin">Return to sign in</Link></p>
        </div>
      </div>
    </section>
  );
}
