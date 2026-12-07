import { randomUUID } from "node:crypto";
import Stripe from "stripe";
import { NextResponse } from "next/server";
import { createAdminDb, getSignedInUser } from "../../../../../src/lib/server-supabase";
import { getSiteUrl } from "../../../../../src/lib/site-url";

export const runtime = "nodejs";

export async function GET(_request: Request, context: { params: Promise<{ novelId: string }> }) {
  const user = await getSignedInUser();
  if (!user) return NextResponse.json({ error: "Sign in to check ownership" }, { status: 401 });
  const { novelId } = await context.params;
  const db = createAdminDb();
  const { data: novel } = await db.from("novels").select("id,author_id,status")
    .eq("id", novelId).eq("status", "published").maybeSingle();
  if (!novel) return NextResponse.json({ error: "Book not found" }, { status: 404 });
  const { data: purchase } = await db.from("purchases").select("id")
    .eq("buyer_id", user.id).eq("novel_id", novelId).is("chapter_id", null).maybeSingle();
  const { data: subscription } = purchase ? { data: null } : await db.from("reader_subscriptions").select("id")
    .eq("user_id", user.id).in("status", ["active", "non_renewing", "attention"])
    .gt("current_period_end", new Date().toISOString()).limit(1).maybeSingle();
  return NextResponse.json({ owned: novel.author_id === user.id || Boolean(purchase) || Boolean(subscription), subscribed: Boolean(subscription) });
}

export async function POST(request: Request, context: { params: Promise<{ novelId: string }> }) {
  const user = await getSignedInUser();
  if (!user) return NextResponse.json({ error: "Sign in to buy this book" }, { status: 401 });
  if (!user.email || !user.email_confirmed_at) {
    return NextResponse.json({ error: "Verify your email before purchasing" }, { status: 403 });
  }

  const key = request.headers.get("Idempotency-Key");
  if (!key || key.length > 100) return NextResponse.json({ error: "Checkout request is invalid" }, { status: 400 });
  const { novelId } = await context.params;
  const body = await request.json().catch(() => null) as { provider?: "paystack" | "stripe" } | null;
  if (body?.provider !== "paystack" && body?.provider !== "stripe") {
    return NextResponse.json({ error: "Choose a supported payment method" }, { status: 400 });
  }

  if (body.provider === "paystack" && !process.env.PAYSTACK_SECRET_KEY) {
    return NextResponse.json({ error: "Paystack checkout is not configured yet" }, { status: 503 });
  }
  if (body.provider === "stripe" && !process.env.STRIPE_SECRET_KEY) {
    return NextResponse.json({ error: "Card checkout is not configured yet" }, { status: 503 });
  }

  let db;
  try { db = createAdminDb(); }
  catch { return NextResponse.json({ error: "Payments are not configured yet" }, { status: 503 }); }

  const { data: novel } = await db.from("novels")
    .select("id,author_id,title,currency,full_price_minor,status")
    .eq("id", novelId).eq("status", "published").maybeSingle();
  if (!novel) return NextResponse.json({ error: "Book is not available for sale" }, { status: 404 });
  if (novel.author_id === user.id) return NextResponse.json({ error: "You cannot buy your own book" }, { status: 400 });
  if (Number(novel.full_price_minor) <= 0) return NextResponse.json({ error: "This book is free to read" }, { status: 400 });

  const { data: purchase } = await db.from("purchases").select("id")
    .eq("buyer_id", user.id).eq("novel_id", novelId).is("chapter_id", null).maybeSingle();
  if (purchase) return NextResponse.json({ error: "You already own this book", owned: true }, { status: 409 });

  const { data: prior } = await db.from("transactions").select("id,metadata,status")
    .eq("user_id", user.id).eq("idempotency_key", key).maybeSingle();
  if (prior) {
    const checkoutUrl = (prior.metadata as { checkout_url?: string } | null)?.checkout_url;
    if (prior.status === "pending" && checkoutUrl) return NextResponse.json({ checkoutUrl, transactionId: prior.id });
    return NextResponse.json({ error: "That checkout request has already been used" }, { status: 409 });
  }

  const transactionId = randomUUID();
  const currency = String(novel.currency).toUpperCase();
  const amount = Number(novel.full_price_minor);
  const { error: txError } = await db.from("transactions").insert({
    id: transactionId,
    user_id: user.id,
    kind: "book_purchase",
    provider: body.provider,
    provider_reference: body.provider === "paystack" ? transactionId : null,
    amount_minor: amount,
    currency,
    status: "pending",
    idempotency_key: key,
    related_novel_id: novel.id,
    metadata: { title: novel.title },
  });
  if (txError) return NextResponse.json({ error: "Could not start checkout" }, { status: 409 });

  const siteUrl = getSiteUrl(request.url);
  try {
    let checkoutUrl: string;
    let providerReference: string;
    if (body.provider === "stripe") {
      const stripe = new Stripe(process.env.STRIPE_SECRET_KEY!);
      const session = await stripe.checkout.sessions.create({
        mode: "payment",
        line_items: [{ quantity: 1, price_data: {
          currency: currency.toLowerCase(), unit_amount: amount,
          product_data: { name: novel.title },
        } }],
        metadata: { transactionId, novelId: novel.id, buyerId: user.id },
        payment_intent_data: { metadata: { transactionId, novelId: novel.id, buyerId: user.id } },
        success_url: `${siteUrl}/books/${novel.id}?payment=processing`,
        cancel_url: `${siteUrl}/books/${novel.id}?payment=cancelled`,
      }, { idempotencyKey: key });
      if (!session.url) throw new Error("Stripe did not return a checkout URL");
      checkoutUrl = session.url;
      providerReference = session.id;
    } else {
      const response = await fetch("https://api.paystack.co/transaction/initialize", {
        method: "POST",
        headers: { Authorization: `Bearer ${process.env.PAYSTACK_SECRET_KEY}`, "Content-Type": "application/json" },
        body: JSON.stringify({
          email: user.email,
          amount,
          currency,
          reference: transactionId,
          callback_url: `${siteUrl}/books/${novel.id}?payment=processing`,
          metadata: { transactionId, novelId: novel.id, buyerId: user.id },
        }),
      });
      const result = await response.json();
      if (!response.ok || !result.status || !result.data?.authorization_url) throw new Error("Paystack checkout initialization failed");
      checkoutUrl = result.data.authorization_url;
      providerReference = result.data.reference;
    }

    const { error: updateError } = await db.from("transactions")
      .update({ provider_reference: providerReference, metadata: { title: novel.title, checkout_url: checkoutUrl } })
      .eq("id", transactionId);
    if (updateError) throw new Error("Could not save checkout reference");
    return NextResponse.json({ checkoutUrl, transactionId }, { status: 201 });
  } catch (error) {
    await db.from("transactions").update({ status: "failed" }).eq("id", transactionId);
    console.error("Reader checkout initialization failed", error);
    return NextResponse.json({ error: "Could not open payment checkout" }, { status: 502 });
  }
}
