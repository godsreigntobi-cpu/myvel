"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { formatMinorAmount } from "../../../src/lib/money";

type Provider = "paystack" | "stripe";

export default function PurchaseButton({
  novelId,
  amountMinor,
  currency,
  providers,
}: {
  novelId: string;
  amountMinor: number;
  currency: string;
  providers: Provider[];
}) {
  const [owned, setOwned] = useState(false);
  const [signedIn, setSignedIn] = useState<boolean | null>(null);
  const [busy, setBusy] = useState<Provider | null>(null);
  const [message, setMessage] = useState("");

  useEffect(() => {
    let active = true;
    const checkOwnership = async () => {
      const response = await fetch(`/api/novels/${novelId}/checkout`, { cache: "no-store" });
      if (!active) return;
      if (response.ok) {
        const result = await response.json();
        setOwned(Boolean(result.owned));
        setSignedIn(true);
      } else if (response.status === 401) {
        setSignedIn(false);
      }
    };

    const paymentState = new URLSearchParams(window.location.search).get("payment");
    if (paymentState === "processing") {
      setMessage("Payment received. Confirming your library access…");
      let checks = 0;
      const timer = window.setInterval(() => {
        checks += 1;
        void checkOwnership();
        if (checks >= 8) window.clearInterval(timer);
      }, 2000);
      return () => { active = false; window.clearInterval(timer); };
    }
    if (paymentState === "cancelled") setMessage("Checkout was cancelled. Your account was not charged.");
    void checkOwnership();
    return () => { active = false; };
  }, [novelId]);

  async function checkout(provider: Provider) {
    setBusy(provider);
    setMessage("");
    try {
      const response = await fetch(`/api/novels/${novelId}/checkout`, {
        method: "POST",
        headers: { "Content-Type": "application/json", "Idempotency-Key": crypto.randomUUID() },
        body: JSON.stringify({ provider }),
      });
      const result = await response.json();
      if (!response.ok) {
        if (result.owned) { setOwned(true); setBusy(null); return; }
        throw new Error(result.error || "Checkout could not start.");
      }
      window.location.assign(result.checkoutUrl);
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Checkout could not start.");
      setBusy(null);
    }
  }

  if (owned) return <div className="purchase-actions"><Link className="button dark" href={`/read/${novelId}`}>Read your book&nbsp; →</Link></div>;
  if (signedIn === false) return <div className="purchase-actions"><Link className="button dark" href={`/sign-in?next=${encodeURIComponent(`/books/${novelId}`)}`}>Sign in to buy&nbsp; →</Link><p className="subtle">Your purchase will be saved to your Myvel library.</p></div>;

  return <div className="purchase-actions">
    {providers.map(provider => <button key={provider} className="button dark" type="button" onClick={() => void checkout(provider)} disabled={busy !== null || signedIn === null}>
      {busy === provider ? "Opening secure checkout…" : `Buy for ${formatMinorAmount(amountMinor, currency)} · ${provider === "paystack" ? "Paystack" : "Card"}`}
    </button>)}
    {providers.length === 0 && <p className="notice">Checkout is not configured yet. The site owner must add payment provider keys before books can be purchased.</p>}
    {message && <p className="notice" role="status">{message}</p>}
  </div>;
}
