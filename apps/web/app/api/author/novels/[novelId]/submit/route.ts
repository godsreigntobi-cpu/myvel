import { randomUUID } from "node:crypto";
import { createServerClient } from "@supabase/ssr";
import { createClient } from "@supabase/supabase-js";
import Stripe from "stripe";
import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { getSiteUrl } from "../../../../../../src/lib/site-url";

export const runtime = "nodejs";

function getAdminDb() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) throw new Error("Publishing service is not configured");
  return createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
}

async function getUser() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !anonKey) return null;
  const cookieStore = await cookies();
  const supabase = createServerClient(url, anonKey, {
    cookies: { getAll: () => cookieStore.getAll(), setAll: () => {} },
  });
  const { data, error } = await supabase.auth.getUser();
  return error ? null : data.user;
}

export async function POST(request: Request, context: { params: Promise<{ novelId: string }> }) {
  const user = await getUser();
  if (!user) return NextResponse.json({ error: "Sign in to submit your novel" }, { status: 401 });
  if (!user.email || !user.email_confirmed_at) {
    return NextResponse.json({ error: "Confirm your email before submitting" }, { status: 403 });
  }

  const key = request.headers.get("Idempotency-Key");
  if (!key || key.length > 100) return NextResponse.json({ error: "A valid checkout request key is required" }, { status: 400 });
  const body = await request.json().catch(() => null) as { provider?: "stripe" | "paystack" } | null;
  if (body?.provider !== "stripe" && body?.provider !== "paystack") {
    return NextResponse.json({ error: "Choose Paystack or Stripe" }, { status: 400 });
  }
  if (body.provider === "paystack" && !process.env.PAYSTACK_SECRET_KEY) {
    return NextResponse.json({ error: "Paystack is not configured yet" }, { status: 503 });
  }
  if (body.provider === "stripe" && !process.env.STRIPE_SECRET_KEY) {
    return NextResponse.json({ error: "Stripe is not configured yet" }, { status: 503 });
  }

  let db;
  try { db = getAdminDb(); }
  catch { return NextResponse.json({ error: "Publishing service is not configured" }, { status: 503 }); }

  const { novelId } = await context.params;
  const [{ data: authorRole }, { data: author }, { data: novel }] = await Promise.all([
    db.from("user_roles").select("role").eq("user_id", user.id).eq("role", "author").maybeSingle(),
    db.from("author_profiles").select("rights_accepted_at").eq("user_id", user.id).maybeSingle(),
    db.from("novels").select("id,author_id,title,status,full_price_minor").eq("id", novelId).maybeSingle(),
  ]);
  if (!authorRole || !author?.rights_accepted_at) return NextResponse.json({ error: "Complete author onboarding and accept the rights declaration first" }, { status: 403 });
  if (!novel || novel.author_id !== user.id) return NextResponse.json({ error: "Novel not found" }, { status: 404 });
  if (!["draft", "changes_requested"].includes(novel.status)) return NextResponse.json({ error: "This novel cannot be submitted in its current state" }, { status: 409 });
  if (Number(novel.full_price_minor) <= 0) return NextResponse.json({ error: "Set a price before submitting" }, { status: 409 });

  const [{ count: sampleCount }, { count: paidChapterCount }] = await Promise.all([
    db.from("chapters").select("id", { count: "exact", head: true }).eq("novel_id", novelId).eq("is_sample", true),
    db.from("chapters").select("id", { count: "exact", head: true }).eq("novel_id", novelId).eq("is_sample", false),
  ]);
  if (!sampleCount || !paidChapterCount) return NextResponse.json({ error: "Include a free sample and at least one paid chapter" }, { status: 409 });

  const amount = Number(process.env.PUBLISHING_FEE_MINOR?.trim() || "2700");
  const currency = (process.env.PUBLISHING_FEE_CURRENCY || "USD").toUpperCase();
  if (!Number.isSafeInteger(amount) || amount <= 0 || !/^[A-Z]{3}$/.test(currency)) {
    return NextResponse.json({ error: "The publishing fee has not been configured" }, { status: 503 });
  }

  const { data: prior } = await db.from("transactions").select("id,status,metadata")
    .eq("user_id", user.id).eq("idempotency_key", key).maybeSingle();
  if (prior) {
    const checkoutUrl = (prior.metadata as { checkout_url?: string } | null)?.checkout_url;
    if (prior.status === "pending" && checkoutUrl) return NextResponse.json({ checkoutUrl, transactionId: prior.id });
    return NextResponse.json({ error: "That payment request has already been used" }, { status: 409 });
  }

  const { data: pendingSubmission } = await db.from("submissions").select("transaction_id")
    .eq("novel_id", novelId).eq("author_id", user.id).eq("status", "awaiting_payment").maybeSingle();
  if (pendingSubmission?.transaction_id) {
    const { data: pendingTx } = await db.from("transactions").select("id,status,metadata")
      .eq("id", pendingSubmission.transaction_id).maybeSingle();
    const checkoutUrl = (pendingTx?.metadata as { checkout_url?: string } | null)?.checkout_url;
    if (pendingTx?.status === "pending" && checkoutUrl) return NextResponse.json({ checkoutUrl, transactionId: pendingTx.id });
    return NextResponse.json({ error: "A publishing-fee payment is already being prepared for this novel" }, { status: 409 });
  }

  const transactionId = randomUUID();
  const { error: transactionError } = await db.from("transactions").insert({
    id: transactionId,
    user_id: user.id,
    kind: "publishing_fee",
    provider: body.provider,
    provider_reference: body.provider === "paystack" ? transactionId : null,
    amount_minor: amount,
    currency,
    status: "pending",
    idempotency_key: key,
    related_novel_id: novel.id,
    metadata: { title: novel.title },
  });
  if (transactionError) return NextResponse.json({ error: "Could not create the publishing-fee transaction" }, { status: 409 });

  const { data: previous } = await db.from("submissions").select("version")
    .eq("novel_id", novelId).order("version", { ascending: false }).limit(1).maybeSingle();
  const { error: submissionError } = await db.from("submissions").insert({
    novel_id: novelId, author_id: user.id, transaction_id: transactionId,
    version: (previous?.version ?? 0) + 1, status: "awaiting_payment",
  });
  if (submissionError) {
    await db.from("transactions").update({ status: "failed" }).eq("id", transactionId);
    return NextResponse.json({ error: "Could not create the submission" }, { status: 500 });
  }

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
          product_data: { name: `Myvel publishing fee: ${novel.title}` },
        } }],
        metadata: { transactionId, novelId: novel.id, authorId: user.id, kind: "publishing_fee" },
        success_url: `${siteUrl}/author?payment=processing`,
        cancel_url: `${siteUrl}/author?payment=cancelled`,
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
          callback_url: `${siteUrl}/author?payment=processing`,
          metadata: { transactionId, novelId: novel.id, authorId: user.id, kind: "publishing_fee" },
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
    await db.from("submissions").delete().eq("transaction_id", transactionId);
    console.error("Publishing-fee checkout failed", error);
    return NextResponse.json({ error: "Could not open publishing-fee checkout" }, { status: 502 });
  }
}
