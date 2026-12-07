import Stripe from "stripe";
import { NextResponse } from "next/server";
import { createAdminDb, getSignedInUser } from "../../../../src/lib/server-supabase";
import { getSiteUrl } from "../../../../src/lib/site-url";

export const runtime = "nodejs";
const MONTHLY_MINOR = 200_000;

export async function GET() {
  const user = await getSignedInUser();
  if (!user) return NextResponse.json({ active: false }, { status: 401 });
  const db = createAdminDb();
  const { data } = await db.from("reader_subscriptions").select("status,current_period_end,provider")
    .eq("user_id", user.id).in("status", ["active", "non_renewing", "attention"])
    .gt("current_period_end", new Date().toISOString()).order("current_period_end", { ascending: false }).limit(1).maybeSingle();
  return NextResponse.json({ active: Boolean(data), currentPeriodEnd: data?.current_period_end ?? null, provider: data?.provider ?? null });
}

export async function POST(request: Request) {
  const user = await getSignedInUser();
  if (!user) return NextResponse.json({ error: "Sign in to subscribe" }, { status: 401 });
  if (!user.email || !user.email_confirmed_at) return NextResponse.json({ error: "Verify your email before subscribing" }, { status: 403 });
  const body = await request.json().catch(() => null) as { provider?: "paystack" | "stripe" } | null;
  if (body?.provider !== "paystack" && body?.provider !== "stripe") return NextResponse.json({ error: "Choose Paystack or Stripe" }, { status: 400 });

  const db = createAdminDb();
  const { data: active } = await db.from("reader_subscriptions").select("id")
    .eq("user_id", user.id).in("status", ["active", "non_renewing", "attention"])
    .gt("current_period_end", new Date().toISOString()).limit(1).maybeSingle();
  if (active) return NextResponse.json({ error: "You already have premium reading access", active: true }, { status: 409 });

  const siteUrl = getSiteUrl(request.url);
  if (body.provider === "stripe") {
    if (!process.env.STRIPE_SECRET_KEY) return NextResponse.json({ error: "Stripe is not configured" }, { status: 503 });
    try {
      const stripe = new Stripe(process.env.STRIPE_SECRET_KEY);
      const session = await stripe.checkout.sessions.create({
        mode: "subscription",
        line_items: [{ quantity: 1, price_data: {
          currency: "ngn", unit_amount: MONTHLY_MINOR,
          recurring: { interval: "month" },
          product_data: { name: "Myvel Premium Reading", description: "Unlimited access to premium novels while subscribed." },
        } }],
        metadata: { kind: "reader_subscription", userId: user.id },
        subscription_data: { metadata: { kind: "reader_subscription", userId: user.id } },
        success_url: `${siteUrl}/library?subscription=processing`,
        cancel_url: `${siteUrl}/library?subscription=cancelled`,
      });
      if (!session.url) throw new Error("Stripe did not return a checkout URL");
      return NextResponse.json({ checkoutUrl: session.url }, { status: 201 });
    } catch (error) {
      console.error("Reader subscription checkout failed", error);
      return NextResponse.json({ error: "Could not open subscription checkout" }, { status: 502 });
    }
  }

  if (!process.env.PAYSTACK_SECRET_KEY || !process.env.PAYSTACK_READER_MONTHLY_PLAN_CODE) {
    return NextResponse.json({ error: "Paystack monthly plan is not configured" }, { status: 503 });
  }
  try {
    const { error: checkoutError } = await db.from("reader_subscription_checkouts").upsert({
      email: user.email.toLowerCase(), user_id: user.id, created_at: new Date().toISOString(),
    }, { onConflict: "email" });
    if (checkoutError) throw checkoutError;
    const headers = { Authorization: `Bearer ${process.env.PAYSTACK_SECRET_KEY}` };
    const planResponse = await fetch(`https://api.paystack.co/plan/${encodeURIComponent(process.env.PAYSTACK_READER_MONTHLY_PLAN_CODE)}`, { headers, cache: "no-store" });
    const planResult = await planResponse.json();
    const plan = planResult?.data;
    if (!planResponse.ok || !planResult?.status || Number(plan?.amount) !== MONTHLY_MINOR || String(plan?.currency).toUpperCase() !== "NGN" || String(plan?.interval).toLowerCase() !== "monthly") {
      return NextResponse.json({ error: "The Paystack plan must be configured as NGN 2,000 monthly" }, { status: 503 });
    }
    const response = await fetch("https://api.paystack.co/transaction/initialize", {
      method: "POST",
      headers: { ...headers, "Content-Type": "application/json" },
      body: JSON.stringify({
        email: user.email,
        plan: process.env.PAYSTACK_READER_MONTHLY_PLAN_CODE,
        amount: MONTHLY_MINOR,
        callback_url: `${siteUrl}/library?subscription=processing`,
        metadata: { kind: "reader_subscription", userId: user.id },
      }),
    });
    const result = await response.json();
    if (!response.ok || !result?.status || !result?.data?.authorization_url) throw new Error("Paystack checkout initialization failed");
    return NextResponse.json({ checkoutUrl: result.data.authorization_url }, { status: 201 });
  } catch (error) {
    console.error("Paystack reader subscription checkout failed", error);
    return NextResponse.json({ error: "Could not open subscription checkout" }, { status: 502 });
  }
}
