import { createServerClient, type CookieOptions } from "@supabase/ssr";
import { cookies } from "next/headers";
import { NextResponse } from "next/server";

export const runtime = "nodejs";

export async function POST(request: Request) {
  const amount = await request.json().catch(() => null) as { amountMinor?: number } | null;
  if (!Number.isSafeInteger(amount?.amountMinor) || Number(amount?.amountMinor) < 50000) {
    return NextResponse.json({ error: "Payout requests start at ₦500" }, { status: 400 });
  }
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !anonKey) return NextResponse.json({ error: "Payouts are not configured" }, { status: 503 });

  const cookieStore = await cookies();
  const supabase = createServerClient(url, anonKey, {
    cookies: {
      getAll: () => cookieStore.getAll(),
      setAll: (items: Array<{ name: string; value: string; options: CookieOptions }>) =>
        items.forEach(({ name, value, options }) => cookieStore.set(name, value, options)),
    },
  });
  const { data: { user }, error: authError } = await supabase.auth.getUser();
  if (authError || !user) return NextResponse.json({ error: "Sign in required" }, { status: 401 });
  const { data, error } = await supabase.rpc("request_author_payout", { p_amount_minor: amount!.amountMinor });
  if (error) return NextResponse.json({ error: error.message }, { status: 409 });
  return NextResponse.json({ requestId: data, status: "requested" }, { status: 201 });
}
