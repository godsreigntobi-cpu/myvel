import Stripe from "stripe";
import { NextResponse } from "next/server";
import { createAdminDb, getSignedInUser } from "../../../../../src/lib/server-supabase";

export const runtime = "nodejs";

export async function POST() {
  const user = await getSignedInUser();
  if (!user) return NextResponse.json({ error: "Sign in to manage your subscription" }, { status: 401 });
  const db = createAdminDb();
  const { data: subscription } = await db.from("reader_subscriptions")
    .select("provider,provider_subscription_id,provider_customer_id,status,current_period_end")
    .eq("user_id", user.id).in("status", ["active", "non_renewing", "attention"])
    .gt("current_period_end", new Date().toISOString()).order("current_period_end", { ascending: false }).limit(1).maybeSingle();
  if (!subscription) return NextResponse.json({ error: "No active subscription was found" }, { status: 404 });

  if (subscription.provider === "stripe") {
    if (!process.env.STRIPE_SECRET_KEY) return NextResponse.json({ error: "Stripe is not configured" }, { status: 503 });
    try {
      const stripe = new Stripe(process.env.STRIPE_SECRET_KEY);
      const updated = await stripe.subscriptions.update(subscription.provider_subscription_id, { cancel_at_period_end: true });
      await db.from("reader_subscriptions").update({ status: "non_renewing", updated_at: new Date().toISOString() })
        .eq("user_id", user.id).eq("provider", "stripe").eq("provider_subscription_id", subscription.provider_subscription_id);
      return NextResponse.json({ managed: true, currentPeriodEnd: new Date((updated.items.data[0]?.current_period_end ?? 0) * 1000).toISOString() });
    } catch (error) {
      console.error("Stripe subscription management failed", error);
      return NextResponse.json({ error: "Could not cancel renewal" }, { status: 502 });
    }
  }

  if (!process.env.PAYSTACK_SECRET_KEY) return NextResponse.json({ error: "Paystack is not configured" }, { status: 503 });
  try {
    const response = await fetch(`https://api.paystack.co/subscription/${encodeURIComponent(subscription.provider_subscription_id)}/manage/link`, {
      headers: { Authorization: `Bearer ${process.env.PAYSTACK_SECRET_KEY}` }, cache: "no-store",
    });
    const result = await response.json();
    if (!response.ok || !result?.status || !result?.data?.link) throw new Error("Paystack did not return a management link");
    return NextResponse.json({ manageUrl: result.data.link });
  } catch (error) {
    console.error("Paystack subscription management failed", error);
    return NextResponse.json({ error: "Could not open Paystack subscription management" }, { status: 502 });
  }
}
