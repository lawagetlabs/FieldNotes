"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { FormEvent, useEffect, useState } from "react";
import { api, apiUrl, ApiError } from "@/lib/api";
import { useAuth } from "@/lib/auth";

export default function SignInPage() {
  const router = useRouter();
  const { refresh } = useAuth();
  const [createAccount, setCreateAccount] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [registrationSent, setRegistrationSent] = useState(false);

  useEffect(() => {
    setCreateAccount(new URLSearchParams(window.location.search).get("create") === "1");
  }, []);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setError("");
    setRegistrationSent(false);
    const form = new FormData(event.currentTarget);
    try {
      if (createAccount) {
        await api("/auth/register", {
          method: "POST",
          body: JSON.stringify({
            name: form.get("name"),
            email: form.get("email"),
            username: form.get("username") || undefined,
            password: form.get("password")
          })
        });
        setRegistrationSent(true);
        return;
      } else {
        await api("/auth/login", { method: "POST", body: JSON.stringify({ email: form.get("email"), password: form.get("password") }) });
      }
      await refresh();
      router.push("/studio");
      router.refresh();
    } catch (problem) {
      setError(problem instanceof ApiError ? problem.message : "Could not connect to FIELDNOTES. Try again.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="auth-page">
      <div className="auth-aside">
        <Link href="/" className="auth-wordmark">FIELDNOTES<span> / THE WORKSPACE</span></Link>
        <div className="auth-aside-copy"><span className="eyebrow eyebrow-light"><span className="eyebrow-line" /> FOR THE QUESTIONS THAT MATTER</span><h1>Your work.<br />Your sources.<br /><em>Your story.</em></h1><p>A private space to follow the evidence, and a public home for what you uncover.</p></div>
        <span className="auth-aside-footer">RESEARCH PRIVATELY. PUBLISH TRANSPARENTLY.</span>
      </div>
      <div className="auth-form-side">
        <div className="auth-form-wrap">
          <span className="eyebrow"><span className="eyebrow-line" /> {createAccount ? "MAKE YOURSELF AT HOME" : "GOOD TO HAVE YOU BACK"}</span>
          <h2>{createAccount ? "Start your\nFieldnotes." : "Welcome\nback."}</h2>
          <p className="auth-lede">{createAccount ? "A little space for the work that moves us forward." : "Pick up where your questions left off."}</p>
          <a className="button button-outline auth-google" href={apiUrl("/auth/google")}><span className="google-g">G</span> Continue with Google <span>↗</span></a>
          <div className="form-divider"><span /> OR WITH EMAIL <span /></div>
          <form className="auth-form" onSubmit={submit}>
            {createAccount && <label>Full name<input autoComplete="name" name="name" required minLength={2} maxLength={100} placeholder="How should we address you?" /></label>}
            <label>Email address<input autoComplete="email" name="email" type="email" required placeholder="you@example.com" /></label>
            {createAccount && <label>Username <span className="optional-label">OPTIONAL</span><input autoComplete="username" name="username" minLength={3} maxLength={30} pattern="[A-Za-z0-9_-]+" placeholder="your-byline" /></label>}
            <label>Password<input autoComplete={createAccount ? "new-password" : "current-password"} name="password" type="password" required minLength={createAccount ? 12 : 1} maxLength={128} placeholder={createAccount ? "At least 12 characters" : "Your password"} /></label>
            {registrationSent && <div className="notice" role="status">If the address can be registered, a verification email will be sent. Check your inbox, then <Link href="/verify-email">verify your email</Link>.</div>}
            {error && <div className="notice notice-error" role="alert">{error}</div>}
            <button className="button button-dark auth-submit" type="submit" disabled={busy}>{busy ? "One moment…" : createAccount ? "Create your account" : "Sign in"} <span>↗</span></button>
          </form>
          {!createAccount && <p className="auth-toggle"><Link href="/forgot-password">Forgot your password?</Link> · <Link href="/verify-email">Resend verification email</Link></p>}
          <p className="auth-toggle">{createAccount ? "Already have an account?" : "New to Fieldnotes?"} <button onClick={() => { setCreateAccount(!createAccount); setError(""); }}>{createAccount ? "Sign in" : "Create an account"}</button></p>
          <p className="auth-terms">By continuing, you agree to use this space responsibly. Protect sensitive sources and only upload materials you are authorized to store.</p>
        </div>
      </div>
    </section>
  );
}
