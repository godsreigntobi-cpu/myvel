"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState, type FormEvent } from "react";
import { getSupabaseBrowserClient } from "../../src/lib/supabase-browser";
import { getSiteUrl } from "../../src/lib/site-url";

export default function SignInPage() {
  const router = useRouter();
  const [mode, setMode] = useState<"signin" | "signup">("signin");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const [magicBusy, setMagicBusy] = useState(false);

  useEffect(() => {
    const authError = new URLSearchParams(window.location.search).get("error");
    if (authError === "confirmation-failed") setMessage("That confirmation link has expired or was already used. Request a fresh email sign-in link.");
    else if (authError === "missing-auth-code") setMessage("The sign-in link was incomplete. Request a new one and open the latest email.");
    else if (authError === "auth-not-configured") setMessage("Sign-in is temporarily unavailable. Please try again later.");
  }, []);

  function getNextPath() {
    const next = new URLSearchParams(window.location.search).get("next");
    return next?.startsWith("/") && !next.startsWith("//") ? next : "/library";
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); setBusy(true); setMessage("");
    try {
      const supabase = getSupabaseBrowserClient();
      const normalizedEmail = email.trim().toLowerCase();
      if (mode === "signup") {
        if (name.trim().length < 2) throw new Error("Please enter a name with at least 2 characters.");
        const siteUrl = getSiteUrl();
        const { data, error } = await supabase.auth.signUp({
          email: normalizedEmail, password,
          options: { data: { display_name: name.trim() }, emailRedirectTo: `${siteUrl}/auth/callback?next=${encodeURIComponent(getNextPath())}` },
        });
        if (error) throw error;
        if (data.session) { router.replace(getNextPath()); router.refresh(); }
        else setMessage(`We sent a confirmation link to ${normalizedEmail}. Open it to sign in automatically.`);
      } else {
        const { error } = await supabase.auth.signInWithPassword({ email: normalizedEmail, password });
        if (error) throw error;
        router.replace(getNextPath()); router.refresh();
      }
    } catch (error) {
      const detail = error instanceof Error ? error.message : "Could not complete that request.";
      const lower = detail.toLowerCase();
      setMessage(lower.includes("rate limit") || lower.includes("too many")
        ? "Too many attempts were made. Please wait a few minutes before trying again."
        : lower.includes("already registered") || lower.includes("already exists")
          ? "An account already uses this email. Sign in below, or use the email sign-in link."
        : lower.includes("invalid login credentials")
          ? "That email and password do not match. Check them or request an email sign-in link."
        : lower.includes("fetch") || lower.includes("network")
        ? "Myvel could not reach its sign-up service. Check the Supabase project URL and anon key in apps/web/.env, then restart the preview."
        : detail);
    } finally { setBusy(false); }
  }

  async function sendEmailLink() {
    setMagicBusy(true); setMessage("");
    try {
      if (!email.trim()) throw new Error("Enter your email address first.");
      const { error } = await getSupabaseBrowserClient().auth.signInWithOtp({
        email: email.trim().toLowerCase(),
        options: { shouldCreateUser: true, emailRedirectTo: `${getSiteUrl()}/auth/callback?next=${encodeURIComponent(getNextPath())}` },
      });
      if (error) throw error;
      setMessage(`We sent a secure sign-in link to ${email.trim()}. You can use it for an existing account or to create a new reader account.`);
    } catch (error) {
      const detail = error instanceof Error ? error.message : "Could not send a sign-in link.";
      setMessage(/rate limit|too many/i.test(detail) ? "Too many attempts were made. Please wait a few minutes before trying again." : detail);
    } finally { setMagicBusy(false); }
  }

  return <main className="shell"><header className="topbar"><Link className="brand" href="/">MYVEL</Link><Link className="text-link" href="/">← Back to catalog</Link></header>
    <form className="form-card" onSubmit={submit}><span className="eyebrow">{mode === "signin" ? "WELCOME BACK" : "JOIN MYVEL"}</span><h1>{mode === "signin" ? "Your next chapter is waiting." : "Make room for more stories."}</h1>
      {mode === "signup" && <div className="field"><label htmlFor="name">YOUR NAME</label><input id="name" type="text" autoComplete="name" maxLength={80} value={name} onChange={event => setName(event.target.value)} placeholder="How should we greet you?" required /></div>}
      <div className="field"><label htmlFor="email">EMAIL ADDRESS</label><input id="email" type="email" autoComplete="email" value={email} onChange={event => setEmail(event.target.value)} placeholder="you@example.com" required /></div>
      <div className="field"><label htmlFor="password">PASSWORD</label><input id="password" type="password" autoComplete={mode === "signin" ? "current-password" : "new-password"} minLength={8} value={password} onChange={event => setPassword(event.target.value)} placeholder="At least 8 characters" required /><span className="field-hint">Use at least 8 characters.</span></div>
      <button className="button dark" type="submit" disabled={busy}>{busy ? "Please wait…" : mode === "signin" ? "Sign in" : "Create account"}</button>
      {mode === "signin" && <button className="text-link" type="button" disabled={magicBusy} onClick={() => void sendEmailLink()} style={{ display: "block", margin: "14px auto 0", border: 0, background: "none", cursor: "pointer" }}>{magicBusy ? "Sending link…" : "Email me a secure sign-in link"}</button>}
      {message && <p className="notice" role="status">{message}</p>}
      <p className="subtle" style={{ fontSize: 12, textAlign: "center", marginTop: 18 }}>{mode === "signin" ? "New to Myvel?" : "Already have an account?"} <button type="button" className="text-link" style={{ border: 0, background: "none", cursor: "pointer" }} onClick={() => { setMessage(""); setMode(mode === "signin" ? "signup" : "signin"); }}>{mode === "signin" ? "Create an account" : "Sign in"}</button></p>
      <p className="subtle" style={{ fontSize: 11, textAlign: "center" }}>Your account is managed securely by Supabase.</p>
    </form></main>;
}
