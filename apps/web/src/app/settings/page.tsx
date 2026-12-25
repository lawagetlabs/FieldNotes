"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { FormEvent, useCallback, useEffect, useState } from "react";
import { ApiError, api, apiUrl } from "@/lib/api";
import { useAuth } from "@/lib/auth";

type Session = {
  id: string;
  createdAt: string;
  lastUsedAt: string;
  expiresAt: string;
  current: boolean;
};
type PublicationMember = {
  id: string;
  name: string;
  username: string;
  email: string;
  role: string;
  createdAt: string;
};
type OwnedPublication = {
  id: string;
  name: string;
  members: PublicationMember[];
  memberEmail: string;
};

export default function SettingsPage() {
  const router = useRouter();
  const { user, loading: authLoading, refresh, signOut } = useAuth();
  const [profile, setProfile] = useState({ name: "", bio: "", avatarUrl: "" });
  const [sessions, setSessions] = useState<Session[]>([]);
  const [publications, setPublications] = useState<OwnedPublication[]>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const load = useCallback(async () => {
    try {
      const [sessionResult, publicationResult] = await Promise.all([
        api<{ sessions: Session[] }>("/auth/sessions"),
        api<{ publications: { id: string; name: string; createdById: string }[] }>("/publications")
      ]);
      const owned = publicationResult.publications.filter((publication) => publication.createdById === user?.id);
      const withMembers = await Promise.all(owned.map(async (publication) => {
        const result = await api<{ members: PublicationMember[] }>(`/publications/${publication.id}/members`);
        return { ...publication, members: result.members, memberEmail: "" };
      }));
      setSessions(sessionResult.sessions);
      setPublications(withMembers);
      setError("");
    } catch (problem) {
      setError(problem instanceof ApiError ? problem.message : "Account settings could not be loaded.");
    } finally {
      setLoading(false);
    }
  }, [user?.id]);

  useEffect(() => {
    if (!authLoading && user) {
      setProfile({ name: user.name, bio: user.bio || "", avatarUrl: user.avatarUrl || "" });
      void load();
    } else if (!authLoading && !user) {
      router.replace("/signin");
    }
  }, [authLoading, user, load, router]);

  async function saveProfile(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy("profile");
    setError("");
    setNotice("");
    try {
      const result = await api<{ user: typeof profile }>("/auth/me", {
        method: "PATCH",
        body: JSON.stringify(profile)
      });
      setProfile({ name: result.user.name, bio: result.user.bio, avatarUrl: result.user.avatarUrl || "" });
      await refresh();
      setNotice("Profile changes saved.");
    } catch (problem) {
      setError(problem instanceof ApiError ? problem.message : "Profile changes could not be saved.");
    } finally {
      setBusy("");
    }
  }

  async function switchAccount() {
    setBusy("switch");
    setError("");
    try {
      await signOut();
      window.location.assign(apiUrl("/auth/google"));
    } catch (problem) {
      setError(problem instanceof ApiError ? problem.message : "Could not safely switch accounts.");
      setBusy("");
    }
  }

  async function revokeSession(session: Session) {
    setBusy(session.id);
    setError("");
    try {
      if (session.current) {
        await signOut();
        router.replace("/signin");
        return;
      }
      await api(`/auth/sessions/${session.id}`, { method: "DELETE" });
      await load();
      setNotice("Session signed out.");
    } catch (problem) {
      setError(problem instanceof ApiError ? problem.message : "That session could not be signed out.");
    } finally {
      setBusy("");
    }
  }

  async function logoutAll() {
    setBusy("logout-all");
    setError("");
    try {
      await api("/auth/logout-all", { method: "POST" });
      await signOut();
      router.replace("/signin");
    } catch (problem) {
      setError(problem instanceof ApiError ? problem.message : "Could not sign out all sessions.");
      setBusy("");
    }
  }

  async function signOutAndReturn() {
    try {
      await signOut();
      router.replace("/signin");
    } catch (problem) {
      setError(problem instanceof ApiError ? problem.message : "Could not sign out. Please try again.");
    }
  }

  async function addMember(publicationId: string, event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const email = String(form.get("email") || "");
    setBusy(`member:${publicationId}`);
    setError("");
    try {
      await api(`/publications/${publicationId}/members`, {
        method: "POST",
        body: JSON.stringify({ email, role: form.get("role") })
      });
      await load();
      setNotice("Publication member added.");
    } catch (problem) {
      setError(problem instanceof ApiError ? problem.message : "Could not add that publication member.");
    } finally {
      setBusy("");
    }
  }

  async function changeMemberRole(publicationId: string, memberId: string, role: string) {
    setBusy(`member-role:${memberId}`);
    setError("");
    try {
      await api(`/publications/${publicationId}/members/${memberId}`, {
        method: "PATCH",
        body: JSON.stringify({ role })
      });
      await load();
      setNotice("Publication role updated.");
    } catch (problem) {
      setError(problem instanceof ApiError ? problem.message : "That publication role could not be updated.");
    } finally {
      setBusy("");
    }
  }

  async function removeMember(publicationId: string, member: PublicationMember) {
    if (!window.confirm(`Remove ${member.name} from this publication?`)) return;
    setBusy(`member-remove:${member.id}`);
    setError("");
    try {
      await api(`/publications/${publicationId}/members/${member.id}`, { method: "DELETE" });
      await load();
      setNotice("Publication member removed.");
    } catch (problem) {
      setError(problem instanceof ApiError ? problem.message : "That publication member could not be removed.");
    } finally {
      setBusy("");
    }
  }

  async function transferOwnership(publicationId: string, event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    setBusy(`transfer:${publicationId}`);
    setError("");
    try {
      await api(`/publications/${publicationId}/transfer`, {
        method: "POST",
        body: JSON.stringify({ userId: form.get("userId") })
      });
      await load();
      setNotice("Publication ownership transferred.");
    } catch (problem) {
      setError(problem instanceof ApiError ? problem.message : "Publication ownership could not be transferred.");
    } finally {
      setBusy("");
    }
  }

  async function deleteAccount() {
    const confirmed = window.confirm(
      "Delete this account? Private investigations, notes, and un-published stories will be removed. Published stories stay public under an anonymized byline. This cannot be undone."
    );
    if (!confirmed) return;
    setBusy("delete");
    setError("");
    try {
      await api("/auth/account", { method: "DELETE" });
      await refresh();
      router.replace("/");
    } catch (problem) {
      setError(problem instanceof ApiError ? problem.message : "The account could not be deleted.");
      setBusy("");
    }
  }

  if (authLoading || loading) return <div className="page-loading">Loading account settings…</div>;
  if (!user) return <div className="page-loading">Sign in to manage your account.</div>;

  return (
    <div className="workspace-page">
      <aside className="workspace-sidebar">
        <Link href="/studio" className="workspace-logo"><span>F</span> FIELDNOTES</Link>
        <div className="workspace-label">YOUR ACCOUNT</div>
        <nav className="workspace-nav">
          <Link href="/studio"><span>◫</span> Research studio</Link>
          <Link className="workspace-nav-active" href="/settings"><span>⚙</span> Account settings</Link>
          <Link href={`/authors/${user.username}`}><span>↗</span> Public profile</Link>
        </nav>
        <div className="sidebar-security"><span>◇</span><b>Account privacy</b><p>Email and private research are not shown on your public author profile.</p></div>
      </aside>
      <main className="workspace-main settings-main">
        <div className="workspace-topline"><span>YOUR ACCOUNT <b>/</b> SETTINGS</span><span>PRIVATE <i /></span></div>
        <section className="workspace-welcome"><div><span className="eyebrow"><span className="eyebrow-line" /> YOUR ACCOUNT</span><h1>Profile &amp; <em>security.</em></h1><p>Manage your public byline, sessions, and publication access.</p></div></section>
        {error && <div className="notice notice-error" role="alert">{error}</div>}
        {notice && <div className="notice notice-success" role="status">{notice}</div>}

        <section className="settings-card">
          <div className="settings-card-heading"><div><span className="eyebrow">PUBLIC PROFILE</span><h2>How readers see you</h2></div><Link href={`/authors/${user.username}`}>View profile ↗</Link></div>
          <form className="settings-form" onSubmit={saveProfile}>
            <label>Display name<input value={profile.name} required minLength={2} maxLength={100} onChange={(event) => setProfile({ ...profile, name: event.target.value })} /></label>
            <label>Profile photo URL <span className="optional-label">HTTPS ONLY</span><input type="url" value={profile.avatarUrl} onChange={(event) => setProfile({ ...profile, avatarUrl: event.target.value })} placeholder="https://…" /></label>
            <label>Short biography<textarea value={profile.bio} maxLength={500} rows={4} onChange={(event) => setProfile({ ...profile, bio: event.target.value })} placeholder="A few sentences about your reporting." /></label>
            <button className="button button-dark button-small" disabled={busy === "profile"}>{busy === "profile" ? "Saving…" : "Save profile"}</button>
          </form>
          <div className="settings-readonly"><span>Email address</span><b>{user.email}</b><small>Email is read-only here; it is used for sign-in and account recovery.</small></div>
        </section>

        <section className="settings-card">
          <div className="settings-card-heading"><div><span className="eyebrow">CONNECTED SIGN-IN</span><h2>Linked accounts</h2></div></div>
          <div className="settings-linked-list">
            <div><b>Google</b><span>{user.linkedAccounts?.google ? "Connected" : "Not connected"}</span></div>
            <div><b>Email and password</b><span>{user.linkedAccounts?.password ? "Enabled" : "Not enabled"}</span></div>
          </div>
          <p className="settings-help">Google uses the existing OpenID email and profile scopes. Linking a second provider to this identity is not supported; use a separate account and the account switch flow instead.</p>
          <div className="settings-actions">
            <button className="button button-outline button-small" onClick={() => void switchAccount()} disabled={busy === "switch"}>{busy === "switch" ? "Opening Google…" : "Switch Google account"} <span>↗</span></button>
            <button className="text-button" onClick={() => void signOutAndReturn()}>Sign out</button>
          </div>
        </section>

        <section className="settings-card">
          <div className="settings-card-heading"><div><span className="eyebrow">SESSION SECURITY</span><h2>Active sessions</h2></div><button className="button button-outline button-small" onClick={() => void logoutAll()} disabled={busy === "logout-all"}>{busy === "logout-all" ? "Signing out…" : "Sign out all"}</button></div>
          {sessions.length === 0 ? <p className="settings-help">No active sessions were found. Sign in again if this looks unexpected.</p> : <div className="settings-session-list">
            {sessions.map((session) => <div className="settings-session" key={session.id}>
              <div><b>{session.current ? "This session" : "Signed-in session"}{session.current && <span className="status-pill status-published">CURRENT</span>}</b><small>Last used {new Date(session.lastUsedAt).toLocaleString()} · Expires {new Date(session.expiresAt).toLocaleString()}</small></div>
              <button className="text-button" onClick={() => void revokeSession(session)} disabled={busy === session.id}>{session.current ? "Sign out" : "Revoke"}</button>
            </div>)}
          </div>}
        </section>

        <section className="settings-card">
          <div className="settings-card-heading"><div><span className="eyebrow">PUBLICATION OWNERSHIP</span><h2>Teams you own</h2></div></div>
          {publications.length === 0 ? <p className="settings-help">You do not own any publications. You can delete your account without transferring a publication.</p> : publications.map((publication) => {
            const eligible = publication.members.filter((member) => member.id !== user.id && (member.role === "OWNER" || member.role === "EDITOR"));
            return <article className="settings-publication" key={publication.id}>
              <h3>{publication.name}</h3>
              <form className="settings-form settings-member-form" onSubmit={(event) => void addMember(publication.id, event)}>
                <label>Add an existing FIELDNOTES account by email<input type="email" name="email" required /></label>
                <label>Role<select name="role" defaultValue="EDITOR"><option value="EDITOR">Editor</option><option value="CONTRIBUTOR">Contributor</option><option value="READER">Reader</option></select></label>
                <button className="button button-outline button-small" disabled={busy === `member:${publication.id}`}>Add member</button>
              </form>
              <div className="settings-member-list" aria-label={`${publication.name} members`}>
                {publication.members.map((member) => <div className="settings-member-row" key={member.id}>
                  <span><b>{member.name}</b><small>{member.email}</small></span>
                  {member.role === "OWNER" ? <span className="settings-owner-role">Owner</span> : <>
                    <select aria-label={`Role for ${member.name}`} value={member.role} disabled={busy === `member-role:${member.id}`} onChange={(event) => void changeMemberRole(publication.id, member.id, event.target.value)}>
                      <option value="EDITOR">Editor</option><option value="CONTRIBUTOR">Contributor</option><option value="READER">Reader</option>
                    </select>
                    <button className="text-button" onClick={() => void removeMember(publication.id, member)} disabled={busy === `member-remove:${member.id}`}>Remove</button>
                  </>}
                </div>)}
              </div>
              {eligible.length > 0 ? <form className="settings-transfer-form" onSubmit={(event) => void transferOwnership(publication.id, event)}>
                <label>Transfer ownership to<select name="userId" required defaultValue=""><option value="" disabled>Choose an owner or editor</option>{eligible.map((member) => <option key={member.id} value={member.id}>{member.name} (@{member.username}) · {member.role.toLowerCase()}</option>)}</select></label>
                <button className="button button-outline button-small" disabled={busy === `transfer:${publication.id}`}>Transfer</button>
              </form> : <p className="settings-help">Add an active account as an editor, then transfer ownership before deleting this account.</p>}
            </article>;
          })}
        </section>

        <section className="settings-card settings-danger-card">
          <div className="settings-card-heading"><div><span className="eyebrow">IRREVERSIBLE</span><h2>Delete account</h2></div></div>
          <p>Private investigations, notes, files, and unpublished stories are removed. Published stories and public corrections remain available under an anonymized byline. Transfer every publication you own first.</p>
          <button className="button button-danger button-small" onClick={() => void deleteAccount()} disabled={busy === "delete"}>{busy === "delete" ? "Deleting…" : "Delete my account"}</button>
        </section>
      </main>
    </div>
  );
}
