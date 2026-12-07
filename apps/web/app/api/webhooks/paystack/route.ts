import { createHmac, timingSafeEqual } from "node:crypto";
import { createClient } from "@supabase/supabase-js";
import { NextResponse } from "next/server";

export const runtime = "nodejs";
export async function POST(request: Request) {
  if (!process.env.PAYSTACK_SECRET_KEY || !process.env.NEXT_PUBLIC_SUPABASE_URL || !process.env.SUPABASE_SERVICE_ROLE_KEY) {
    return NextResponse.json({ error: "Webhook is not configured" }, { status: 503 });
  }
  const db = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE_KEY, { auth: { persistSession: false } });
  const raw = await request.text();
  const signature = request.headers.get("x-paystack-signature") || "";
  const expected = createHmac("sha512", process.env.PAYSTACK_SECRET_KEY!).update(raw).digest("hex");
  const a = Buffer.from(signature, "hex");
  const b = Buffer.from(expected, "hex");
  if (a.length !== b.length || !timingSafeEqual(a, b)) return NextResponse.json({ error: "Invalid signature" }, { status: 400 });
  const event = JSON.parse(raw) as { event?: string; data?: {
    reference?: string; amount?: number; currency?: string; paid_at?: string;
    metadata?: { kind?: string; userId?: string };
    subscription?: { subscription_code?: string; next_payment_date?: string; status?: string };
    customer?: { customer_code?: string; email?: string };
    subscription_code?: string;
  } };
  if (event.event === "subscription.create") {
    const code = String(event.data?.subscription?.subscription_code || event.data?.subscription_code || "");
    const email = event.data?.customer?.email?.toLowerCase();
    if (!code || !email) return NextResponse.json({ received: true });
    const { data: checkout } = await db.from("reader_subscription_checkouts").select("user_id")
      .eq("email", email).maybeSingle();
    if (!checkout?.user_id) return NextResponse.json({ received: true });
    const { error } = await db.from("reader_subscriptions").upsert({
      user_id: checkout.user_id, provider: "paystack", provider_subscription_id: code,
      provider_customer_id: event.data?.customer?.customer_code || null,
      status: "expired", current_period_end: new Date().toISOString(), updated_at: new Date().toISOString(),
    }, { onConflict: "provider,provider_subscription_id" });
    if (error) return NextResponse.json({ error: "Subscription could not be recorded" }, { status: 500 });
    return NextResponse.json({ received: true });
  }
  if (event.event === "subscription.not_renew" || event.event === "subscription.disable" || event.event === "invoice.payment_failed") {
    const code = (event.data as { subscription_code?: string } | undefined)?.subscription_code;
    if (!code) return NextResponse.json({ received: true });
    const status = event.event === "subscription.not_renew" ? "non_renewing" : event.event === "invoice.payment_failed" ? "attention" : "cancelled";
    const { error } = await db.from("reader_subscriptions").update({ status, updated_at: new Date().toISOString() })
      .eq("provider", "paystack").eq("provider_subscription_id", code);
    if (error) return NextResponse.json({ error: "Subscription status could not be updated" }, { status: 500 });
    return NextResponse.json({ received: true });
  }
  if (event.event !== "charge.success" || !event.data?.reference) return NextResponse.json({ received: true });

  // Verify with Paystack's API; never trust the webhook body alone as proof or amount source.
  const verifyResponse = await fetch(`https://api.paystack.co/transaction/verify/${encodeURIComponent(event.data.reference)}`, {
    headers: { Authorization: `Bearer ${process.env.PAYSTACK_SECRET_KEY}` }, cache: "no-store",
  });
  if (!verifyResponse.ok) return NextResponse.json({ error: "Provider verification failed" }, { status: 502 });
  const verified = await verifyResponse.json();
  const payment = verified.data;
  if (!verified.status || payment?.status !== "success") return NextResponse.json({ error: "Payment is not successful" }, { status: 400 });

  const subscriptionCode = String(payment?.subscription?.subscription_code || payment?.subscription_code || "");
  if (event.data.metadata?.kind === "reader_subscription" || subscriptionCode) {
    if (Number(payment.amount) !== 200000 || String(payment.currency).toUpperCase() !== "NGN") {
      return NextResponse.json({ error: "Subscription payment amount/currency mismatch" }, { status: 400 });
    }
    let { data: existing } = subscriptionCode ? await db.from("reader_subscriptions").select("user_id")
      .eq("provider", "paystack").eq("provider_subscription_id", subscriptionCode).maybeSingle() : { data: null };
    const userId = existing?.user_id || event.data.metadata?.userId;
    if (!userId || !subscriptionCode) return NextResponse.json({ error: "Subscription identity is missing" }, { status: 400 });
    const paidAt = new Date(payment.paid_at || event.data.paid_at || Date.now());
    const nextPaymentDate = payment.subscription?.next_payment_date || event.data.subscription?.next_payment_date;
    const periodEnd = nextPaymentDate && Number.isFinite(Date.parse(nextPaymentDate)) ? new Date(nextPaymentDate) : new Date(paidAt);
    if (!(nextPaymentDate && Number.isFinite(Date.parse(nextPaymentDate)))) {
      const day = periodEnd.getUTCDate();
      periodEnd.setUTCDate(1);
      periodEnd.setUTCMonth(periodEnd.getUTCMonth() + 1);
      const lastDay = new Date(Date.UTC(periodEnd.getUTCFullYear(), periodEnd.getUTCMonth() + 1, 0)).getUTCDate();
      periodEnd.setUTCDate(Math.min(day, lastDay));
    }
    const { error } = await db.from("reader_subscriptions").upsert({
      user_id: userId, provider: "paystack", provider_subscription_id: subscriptionCode,
      provider_customer_id: payment.customer?.customer_code || event.data.customer?.customer_code || null,
      status: "active", current_period_end: periodEnd.toISOString(), updated_at: new Date().toISOString(),
    }, { onConflict: "provider,provider_subscription_id" });
    if (error) return NextResponse.json({ error: "Premium access could not be activated" }, { status: 500 });
    return NextResponse.json({ received: true });
  }

  const { data: tx, error: lookupError } = await db.from("transactions").select("id,amount_minor,currency,kind")
    .eq("provider", "paystack").eq("provider_reference", event.data.reference).maybeSingle();
  if (lookupError || !tx) return NextResponse.json({ error: "Transaction not found" }, { status: 404 });
  const finalizer = tx.kind === "book_purchase" ? "finalize_book_purchase" : "finalize_publishing_payment";
  const { error } = await db.rpc(finalizer, {
    p_provider: "paystack", p_event_id: String(payment.id ?? event.data.reference), p_transaction_id: tx.id,
    p_amount_minor: payment.amount, p_currency: String(payment.currency).toUpperCase(), p_payload: { reference: event.data.reference, providerId: payment.id },
  });
  if (error) return NextResponse.json({ error: "Payment could not be finalized" }, { status: 500 });
  return NextResponse.json({ received: true });
}
