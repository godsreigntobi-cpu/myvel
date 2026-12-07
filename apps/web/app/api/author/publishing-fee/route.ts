import { NextResponse } from "next/server";

export async function GET() {
  const amountMinor = Number(process.env.PUBLISHING_FEE_MINOR?.trim() || "2700");
  const currency = (process.env.PUBLISHING_FEE_CURRENCY || "USD").toUpperCase();
  const configured = Number.isSafeInteger(amountMinor) && amountMinor > 0 && /^[A-Z]{3}$/.test(currency);
  const providers = [
    ...(process.env.PAYSTACK_SECRET_KEY ? ["paystack"] : []),
    ...(process.env.STRIPE_SECRET_KEY ? ["stripe"] : []),
  ];
  return NextResponse.json({ configured, amountMinor: configured ? amountMinor : null, currency, providers }, {
    headers: { "Cache-Control": "no-store" },
  });
}
