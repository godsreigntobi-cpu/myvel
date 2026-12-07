"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { formatMinorAmount } from "../../src/lib/money";

type Submission = { id: string; title: string; synopsis: string; author_name: string; full_price_minor: number; currency: string; rights_accepted: boolean; chapters: Array<{ chapter_number: number; title: string; is_sample: boolean; excerpt: string }> };
type PayoutRequest = { id: string; amount_minor: number; currency: string; status: string; requested_at: string; author_name: string; author_email: string };

export default function AdminReviewPage() {
  const [items, setItems] = useState<Submission[]>([]);
  const [payouts, setPayouts] = useState<PayoutRequest[]>([]);
  const [references, setReferences] = useState<Record<string, string>>({});
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState("");
  const [message, setMessage] = useState("");

  async function load() {
    setLoading(true);
    const response = await fetch("/api/admin/review", { cache: "no-store" });
    const result = await response.json();
    if (!response.ok) setMessage(result.error || "Could not load the review queue.");
    else { setMessage(""); setItems(result.submissions ?? []); setPayouts(result.payoutRequests ?? []); }
    setLoading(false);
  }

  useEffect(() => { void load(); }, []);

  async function review(item: Submission, action: "approve" | "reject" | "request_changes") {
    setBusyId(item.id); setMessage("");
    const response = await fetch("/api/admin/review", {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ novelId: item.id, action }),
    });
    const result = await response.json();
    if (!response.ok) setMessage(result.error || "Could not update this submission.");
    else { setItems(current => current.filter(novel => novel.id !== item.id)); }
    setBusyId("");
  }

  async function completePayout(payout: PayoutRequest) {
    const transferReference = references[payout.id]?.trim();
    if (!transferReference) { setMessage("Enter the completed transfer reference first."); return; }
    setBusyId(payout.id); setMessage("");
    const response = await fetch("/api/admin/review", {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "complete_payout", requestId: payout.id, transferReference }),
    });
    const result = await response.json();
    if (!response.ok) setMessage(result.error || "Could not record payout.");
    else setPayouts(current => current.filter(item => item.id !== payout.id));
    setBusyId("");
  }

  return <main className="shell"><header className="topbar"><Link className="brand" href="/">MYVEL</Link><Link className="text-link" href="/author">Writer Studio</Link></header>
    <section className="narrow" style={{ maxWidth: 900 }}><span className="eyebrow">MYVEL OPERATIONS</span><h1 className="page-title">Review queue</h1><p className="subtle">Approve novels that meet Myvel’s publishing and rights standards. Approved books appear in the paid catalog.</p>
      {message && <p className="notice" role="status">{message}</p>}
      {loading ? <p className="notice">Loading submissions…</p> : items.length === 0 ? <p className="notice">No novels are waiting for review.</p> : items.map(item => <article className="draft-row admin-submission" key={item.id}><div><strong>{item.title}</strong><div className="byline" style={{ marginTop: 6 }}>by {item.author_name} · {formatMinorAmount(Number(item.full_price_minor), item.currency)} · rights confirmed: {item.rights_accepted ? "yes" : "no"}</div><p>{item.synopsis}</p><div className="admin-chapters">{item.chapters.map(chapter => <details key={chapter.chapter_number}><summary>Chapter {chapter.chapter_number}: {chapter.title}{chapter.is_sample ? " · sample" : ""}</summary><p>{chapter.excerpt}{chapter.excerpt.length >= 1200 ? "…" : ""}</p></details>)}</div></div><div className="admin-actions"><button className="button dark" disabled={busyId === item.id} onClick={() => void review(item, "approve")}>Approve</button><button className="button outline" disabled={busyId === item.id} onClick={() => void review(item, "request_changes")}>Request changes</button><button className="text-link" disabled={busyId === item.id} onClick={() => void review(item, "reject")}>Reject</button></div></article>)}
      <div className="section-head"><h2>Author payouts</h2></div><p className="subtle">Contact the author to verify payout details and transfer funds using your payout provider. Record a reference only after the transfer succeeds.</p>
      {payouts.length === 0 ? <p className="notice">No payout requests are waiting.</p> : payouts.map(payout => <article className="draft-row admin-submission" key={payout.id}><div><strong>{formatMinorAmount(Number(payout.amount_minor), payout.currency)} · {payout.author_name}</strong><div className="byline" style={{ marginTop: 6 }}>{payout.status.toUpperCase()} · {new Date(payout.requested_at).toLocaleDateString()}</div>{payout.author_email && <a className="text-link" href={`mailto:${payout.author_email}`}>{payout.author_email}</a>}</div><div className="admin-actions"><input aria-label="Completed transfer reference" placeholder="Transfer reference" value={references[payout.id] ?? ""} onChange={event => setReferences(current => ({ ...current, [payout.id]: event.target.value }))}/><button className="button dark" disabled={busyId === payout.id} onClick={() => void completePayout(payout)}>Record as paid</button></div></article>)}
    </section></main>;
}
