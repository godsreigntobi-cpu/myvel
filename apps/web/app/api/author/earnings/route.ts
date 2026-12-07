import { NextResponse } from "next/server";
import { createAdminDb, getSignedInUser } from "../../../../src/lib/server-supabase";

export const runtime = "nodejs";

export async function GET() {
  const user = await getSignedInUser();
  if (!user) return NextResponse.json({ error: "Sign in required" }, { status: 401 });
  const db = createAdminDb();
  const { data: wallets, error: walletError } = await db.from("wallets").select("id,currency")
    .eq("author_id", user.id);
  if (walletError) return NextResponse.json({ error: "Could not load earnings" }, { status: 500 });

  const balances = await Promise.all((wallets ?? []).map(async wallet => {
    const [{ data: entries }, { data: requests }] = await Promise.all([
      db.from("wallet_entries").select("amount_minor").eq("wallet_id", wallet.id),
      db.from("payout_requests").select("amount_minor,status").eq("wallet_id", wallet.id),
    ]);
    const ledgerBalance = (entries ?? []).reduce((sum, entry) => sum + Number(entry.amount_minor), 0);
    const pendingPayout = (requests ?? []).filter(request => ["requested", "processing"].includes(request.status))
      .reduce((sum, request) => sum + Number(request.amount_minor), 0);
    return { currency: wallet.currency, earnedMinor: ledgerBalance, pendingPayoutMinor: pendingPayout,
      availableMinor: Math.max(0, ledgerBalance - pendingPayout) };
  }));
  return NextResponse.json({ balances }, { headers: { "Cache-Control": "private, no-store" } });
}
