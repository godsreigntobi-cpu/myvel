"use client";

import { useEffect, useState } from "react";
type Provider = "paystack" | "stripe";

export default function ReaderSubscriptionCard({ providers }: { providers: Provider[] }) {
  const [active, setActive] = useState(false);
  const [provider, setProvider] = useState<Provider | null>(null);
  const [signedIn, setSignedIn] = useState<boolean | null>(null);
  const [busy, setBusy] = useState<Provider | null>(null);
  const [message, setMessage] = useState("");

  async function refresh() {
    const response = await fetch("/api/reader/subscription", { cache: "no-store" });
    setSignedIn(response.status !== 401);
    if (response.ok) {
      const result = await response.json();
      setActive(Boolean(result.active));
      setProvider(result.provider);
    }
  }
  useEffect(() => {
    const state = new URLSearchParams(window.location.search).get("subscription");
    if (state === "processing") setMessage("Payment received. Confirming your premium access…");
    if (state === "cancelled") setMessage("Checkout was cancelled. Your account was not charged.");
    void refresh();
    if (state === "processing") {
      const timer = window.setInterval(() => void refresh(), 2500);
      const stop = window.setTimeout(() => window.clearInterval(timer), 30000);
      return () => { window.clearInterval(timer); window.clearTimeout(stop); };
    }
  }, []);

  async function checkout(provider: Provider) {
    setBusy(provider); setMessage("");
    try {
      const response = await fetch("/api/reader/subscription", {
        method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ provider }),
      });
      const result = await response.json();
      if (!response.ok) {
        if (result.active) { setActive(true); return; }
        throw new Error(result.error || "Could not start subscription checkout.");
      }
      window.location.assign(result.checkoutUrl);
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Could not start subscription checkout.");
      setBusy(null);
    }
  }

  async function manage() {
    setBusy(provider);
    setMessage("");
    try {
      const response = await fetch("/api/reader/subscription/manage", { method: "POST" });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "Could not open subscription management.");
      if (result.manageUrl) { window.location.assign(result.manageUrl); return; }
      setMessage("Renewal is turned off. Your premium access stays active through the paid billing period.");
      await refresh();
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Could not manage your subscription.");
    } finally { setBusy(null); }
  }

  return <section className="notice" style={{ margin: "24px 0", padding: 22 }}>
    <span className="eyebrow">MYVEL PREMIUM</span>
    <h2 style={{ margin: "8px 0" }}>{active ? "Your premium shelf is unlocked" : "One subscription. Every premium story."}</h2>
    <p className="subtle">₦2,000/month unlocks all premium novels while your subscription is active. Free classics and samples stay free; you can still buy a single novel instead.</p>
    {active ? <div><strong>Premium reading is active on this account.</strong><div style={{ marginTop: 12 }}><button className="button dark" disabled={busy !== null} onClick={() => void manage()}>{busy ? "Opening billing…" : "Manage or cancel renewal"}</button></div></div> : signedIn === false ? <a className="button dark" href={`/sign-in?next=${encodeURIComponent("/library")}`}>Sign in to subscribe</a> : <div style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>
      {providers.map(provider => <button className="button dark" key={provider} disabled={busy !== null || signedIn === null} onClick={() => void checkout(provider)}>{busy === provider ? "Opening checkout…" : `Subscribe with ${provider === "paystack" ? "Paystack" : "Card"}`}</button>)}
      {!providers.length && <span>Subscription checkout is not configured yet.</span>}
    </div>}
    {message && <p role="status">{message}</p>}
  </section>;
}
