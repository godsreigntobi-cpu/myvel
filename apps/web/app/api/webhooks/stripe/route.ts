import { createClient } from "@supabase/supabase-js";
import Stripe from "stripe";
import { NextResponse } from "next/server";

export const runtime = "nodejs";
export async function POST(request: Request) {
  if (!process.env.STRIPE_SECRET_KEY || !process.env.STRIPE_WEBHOOK_SECRET || !process.env.NEXT_PUBLIC_SUPABASE_URL || !process.env.SUPABASE_SERVICE_ROLE_KEY) {
    return NextResponse.json({ error: "Webhook is not configured" }, { status: 503 });
  }
  const stripe = new Stripe(process.env.STRIPE_SECRET_KEY);
  const db = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE_KEY, { auth: { persistSession: false } });
  const signature = request.headers.get("stripe-signature");
  if (!signature) return NextResponse.json({ error: "Missing signature" }, { status: 400 });
  let event: Stripe.Event;
  try { event = stripe.webhooks.constructEvent(await request.text(), signature, process.env.STRIPE_WEBHOOK_SECRET!); }
  catch { return NextResponse.json({ error: "Invalid signature" }, { status: 400 }); }

  const saveSubscription = async (subscription: Stripe.Subscription, userId?: string) => {
    const periodEnd = subscription.items.data[0]?.current_period_end;
    const resolvedUserId = userId || subscription.metadata?.userId;
    if (!resolvedUserId || !periodEnd) throw new Error("Subscription is missing its user or billing period");
    const status = subscription.status === "active" || subscription.status === "trialing"
      ? subscription.cancel_at_period_end ? "non_renewing" : "active"
      : subscription.status === "past_due" || subscription.status === "unpaid" ? "attention"
      : subscription.status === "canceled" ? "cancelled" : "expired";
    const { error } = await db.from("reader_subscriptions").upsert({
      user_id: resolvedUserId,
      provider: "stripe",
      provider_subscription_id: subscription.id,
      provider_customer_id: typeof subscription.customer === "string" ? subscription.customer : subscription.customer.id,
      status,
      current_period_end: new Date(periodEnd * 1000).toISOString(),
      updated_at: new Date().toISOString(),
    }, { onConflict: "provider,provider_subscription_id" });
    if (error) throw error;
  };

  if (event.type === "customer.subscription.created" || event.type === "customer.subscription.updated" || event.type === "customer.subscription.deleted") {
    try { await saveSubscription(event.data.object as Stripe.Subscription); }
    catch (error) { console.error("Stripe subscription webhook could not be saved", error); return NextResponse.json({ error: "Subscription could not be saved" }, { status: 500 }); }
    return NextResponse.json({ received: true });
  }

  if (event.type !== "checkout.session.completed" && event.type !== "checkout.session.async_payment_succeeded") {
    return NextResponse.json({ received: true });
  }
  const session = event.data.object as Stripe.Checkout.Session;
  if (session.mode === "subscription" && session.metadata?.kind === "reader_subscription") {
    if (!session.subscription || !session.metadata.userId) return NextResponse.json({ error: "Subscription checkout metadata is missing" }, { status: 400 });
    try {
      const subscription = await stripe.subscriptions.retrieve(typeof session.subscription === "string" ? session.subscription : session.subscription.id);
      await saveSubscription(subscription, session.metadata.userId);
    } catch (error) {
      console.error("Stripe reader subscription could not be activated", error);
      return NextResponse.json({ error: "Subscription could not be activated" }, { status: 500 });
    }
    return NextResponse.json({ received: true });
  }
  if (session.payment_status !== "paid" || !session.metadata?.transactionId || !session.amount_total || !session.currency) {
    return NextResponse.json({ error: "Payment is not complete" }, { status: 400 });
  }
  const { data: tx, error: lookupError } = await db.from("transactions").select("kind")
    .eq("id", session.metadata.transactionId).maybeSingle();
  if (lookupError || !tx) return NextResponse.json({ error: "Transaction not found" }, { status: 404 });
  const finalizer = tx.kind === "book_purchase" ? "finalize_book_purchase" : "finalize_publishing_payment";
  const { error } = await db.rpc(finalizer, {
    p_provider: "stripe", p_event_id: event.id, p_transaction_id: session.metadata.transactionId,
    p_amount_minor: session.amount_total, p_currency: session.currency.toUpperCase(), p_payload: { eventId: event.id, sessionId: session.id },
  });
  if (error) return NextResponse.json({ error: "Payment could not be finalized" }, { status: 500 });
  return NextResponse.json({ received: true });
}
