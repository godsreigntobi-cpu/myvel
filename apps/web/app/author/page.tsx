"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { getSupabaseBrowserClient } from "../../src/lib/supabase-browser";
import { formatMinorAmount } from "../../src/lib/money";

type Draft = { id: string; title: string; status: string; updated_at: string; full_price_minor: number; currency: string };
type Earnings = { currency: string; earnedMinor: number; pendingPayoutMinor: number; availableMinor: number };
type PublishingFee = { configured: boolean; amountMinor: number | null; currency: string; providers: Array<"paystack" | "stripe"> };

export default function AuthorDashboardPage() {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [drafts, setDrafts] = useState<Draft[]>([]);
  const [loading, setLoading] = useState(true);
  const [message, setMessage] = useState("");
  const [earnings, setEarnings] = useState<Earnings | null>(null);
  const [payoutAmount, setPayoutAmount] = useState("500");
  const [payoutBusy, setPayoutBusy] = useState(false);
  const [publishingFee, setPublishingFee] = useState<PublishingFee | null>(null);
  const [provider, setProvider] = useState<"paystack" | "stripe">("paystack");
  const [submittingNovel, setSubmittingNovel] = useState("");

  useEffect(() => {
    let active = true;
    const paymentState = new URLSearchParams(window.location.search).get("payment");
    if (paymentState === "processing") setMessage("Publishing fee received. We’re confirming it before adding the novel to the review queue.");
    else if (paymentState === "cancelled") setMessage("Checkout was cancelled. Your novel was not submitted.");
    fetch("/api/author/publishing-fee", { cache: "no-store" }).then(response => response.json()).then(config => {
      if (active) {
        setPublishingFee(config);
        if (config.providers?.length) setProvider(config.providers[0]);
      }
    }).catch(() => { if (active) setPublishingFee({ configured: false, amountMinor: null, currency: "NGN", providers: [] }); });
    async function load() {
      try {
        const supabase = getSupabaseBrowserClient();
        const { data: { user }, error: authError } = await supabase.auth.getUser();
        if (authError) throw authError;
        if (!user) { if (active) { setLoading(false); setMessage("Sign in to open your writer workspace."); } return; }
        const { data, error } = await supabase.from("novels").select("id,title,status,updated_at,full_price_minor,currency").eq("author_id", user.id).order("updated_at", { ascending: false });
        if (error) throw error;
        if (active) { setEmail(user.email ?? "Writer"); setDrafts(data ?? []); }
        const earningsResponse = await fetch("/api/author/earnings", { cache: "no-store" });
        if (earningsResponse.ok) {
          const result = await earningsResponse.json();
          if (active) setEarnings(result.balances?.find((balance: Earnings) => balance.currency === "NGN") ?? null);
        }
      } catch (error) {
        if (active) setMessage(error instanceof Error ? error.message : "Could not load your workspace.");
      } finally { if (active) setLoading(false); }
    }
    void load();
    return () => { active = false; };
  }, []);

  async function signOut() {
    const { error } = await getSupabaseBrowserClient().auth.signOut();
    if (error) { setMessage(error.message); return; }
    router.replace("/"); router.refresh();
  }

  async function submitNovel(novelId: string) {
    if (!publishingFee?.configured || !publishingFee.providers.length) {
      setMessage("The publishing fee and at least one payment provider must be configured before authors can submit.");
      return;
    }
    setSubmittingNovel(novelId); setMessage("");
    try {
      const response = await fetch(`/api/author/novels/${novelId}/submit`, {
        method: "POST", headers: { "Content-Type": "application/json", "Idempotency-Key": crypto.randomUUID() },
        body: JSON.stringify({ provider }),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "Could not open publishing-fee checkout.");
      window.location.assign(result.checkoutUrl);
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Could not submit this novel.");
      setSubmittingNovel("");
    }
  }

  async function requestPayout() {
    setPayoutBusy(true); setMessage("");
    try {
      const response = await fetch("/api/author/payouts", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ amountMinor: Math.round(Number(payoutAmount) * 100) }),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "Could not request a payout.");
      setMessage("Payout request received. The Myvel team will process it after payment details are verified.");
      const earningsResponse = await fetch("/api/author/earnings", { cache: "no-store" });
      if (earningsResponse.ok) {
        const data = await earningsResponse.json();
        setEarnings(data.balances?.find((balance: Earnings) => balance.currency === "NGN") ?? null);
      }
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Could not request a payout.");
    } finally { setPayoutBusy(false); }
  }

  return <main className="shell"><header className="topbar"><Link className="brand" href="/">MYVEL</Link><nav className="nav"><Link href="/library">Reader catalog</Link>{email ? <button className="pill-link" onClick={signOut}>Sign out</button> : <Link className="pill-link" href="/sign-in">Sign in</Link>}</nav></header><section className="narrow" style={{ maxWidth: 920 }}>
    <div className="dashboard-head"><div><span className="eyebrow">WRITER STUDIO</span><h1 className="page-title" style={{ fontSize: 39 }}>{email ? `Welcome, ${email.split("@")[0]}.` : "Your writer workspace."}</h1></div><span className="pill-link">Myvel author space</span></div>
    <section className="hero" style={{ margin: "22px 0", padding: "36px 34px" }}><span className="eyebrow">YOUR NEXT STORY STARTS HERE</span><h2 className="serif" style={{ fontSize: 33, margin: "12px 0" }}>A quiet place to make<br />something unforgettable.</h2><p>Draft your novel, prepare a sample, and see what readers will see.</p><Link className="button" href="/author/new">＋&nbsp; Start a new novel</Link></section>
    <div className="stats"><div className="stat"><strong>{String(drafts.filter(item => item.status === "draft").length).padStart(2,"0")}</strong><span>DRAFTS</span></div><div className="stat"><strong>{String(drafts.filter(item => item.status === "pending_review").length).padStart(2,"0")}</strong><span>IN REVIEW</span></div><div className="stat"><strong>{formatMinorAmount(earnings?.availableMinor ?? 0, "NGN")}</strong><span>AVAILABLE EARNINGS</span></div></div>
    {publishingFee?.configured && <div className="notice publishing-fee-note">Publishing fee: <strong>{formatMinorAmount(publishingFee.amountMinor ?? 0, publishingFee.currency)}</strong> per novel. Payment is required before review. <label>Pay with <select aria-label="Publishing fee payment provider" value={provider} onChange={event => setProvider(event.target.value as "paystack" | "stripe")}>{publishingFee.providers.map(item => <option key={item} value={item}>{item === "paystack" ? "Paystack" : "Stripe"}</option>)}</select></label></div>}
    {publishingFee && (!publishingFee.configured || publishingFee.providers.length === 0) && <div className="notice publishing-fee-note">Publishing checkout is not configured. Set `PUBLISHING_FEE_MINOR` and at least one payment provider key in Vercel before accepting submissions.</div>}
    {earnings && earnings.availableMinor >= 50000 && <div className="purchase-row"><div><strong>Request a payout</strong><div className="byline" style={{ marginTop: 5 }}>Requests are reviewed and paid manually while Myvel verifies payout details.</div></div><div style={{ display: "flex", gap: 8 }}><input aria-label="Payout amount in naira" type="number" min="500" max={earnings.availableMinor / 100} step="100" value={payoutAmount} onChange={event => setPayoutAmount(event.target.value)} style={{ width: 120 }} /><button className="button dark" disabled={payoutBusy} onClick={() => void requestPayout()}>{payoutBusy ? "Requesting…" : "Request"}</button></div></div>}
    <div className="section-head" style={{ marginTop: 38 }}><h2 style={{ fontSize: 25 }}>Your manuscripts</h2><Link className="text-link" href="/author/new">+ New novel</Link></div>
    {message && <p className="notice" role="status">{message} {!email && <Link className="text-link" href="/sign-in">Sign in&nbsp; →</Link>}</p>}
    {loading ? <p className="notice">Loading your manuscripts…</p> : drafts.length === 0 ? <p className="notice">No drafts yet. Start a novel and it will appear here.</p> : drafts.map(draft => <div className="draft-row" key={draft.id}><div><strong>{draft.title}</strong><div className="byline" style={{ marginTop: 5 }}>Updated {new Date(draft.updated_at).toLocaleDateString()} · {formatMinorAmount(Number(draft.full_price_minor), draft.currency)}</div></div><div style={{ display: "flex", alignItems: "center", gap: 12 }}><span className="status">{draft.status.replaceAll("_", " ").toUpperCase()}</span>{["draft", "changes_requested"].includes(draft.status) && <><Link className="text-link" href={`/author/novels/${draft.id}/chapters`}>Chapters</Link><button className="text-link" disabled={submittingNovel === draft.id || !publishingFee?.configured || !publishingFee.providers.length} onClick={() => void submitNovel(draft.id)}>{submittingNovel === draft.id ? "Opening checkout…" : `Pay ${publishingFee?.configured ? formatMinorAmount(publishingFee.amountMinor ?? 0, publishingFee.currency) : "fee"} & submit`}</button></>}</div></div>)}
    <p className="notice" style={{ marginTop: 20 }}><strong>Publishing, with care.</strong><br />The publishing fee is paid before moderation. Your manuscript stays private while payment is pending and during review.</p>
  </section></main>;
}
