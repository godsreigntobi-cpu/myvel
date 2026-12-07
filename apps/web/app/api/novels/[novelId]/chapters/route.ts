import { NextResponse } from "next/server";
import { createAdminDb, getSignedInUser } from "../../../../../src/lib/server-supabase";

export const runtime = "nodejs";

export async function GET(_request: Request, context: { params: Promise<{ novelId: string }> }) {
  let db;
  try { db = createAdminDb(); }
  catch { return NextResponse.json({ error: "Reading service is not configured" }, { status: 503 }); }

  const { novelId } = await context.params;
  const { data: novel } = await db.from("novels").select("id,author_id,title,status")
    .eq("id", novelId).eq("status", "published").maybeSingle();
  if (!novel) return NextResponse.json({ error: "Book not found" }, { status: 404 });

  const user = await getSignedInUser();
  let canReadFull = Boolean(user && user.id === novel.author_id);
  if (user && !canReadFull) {
    const { data: purchase } = await db.from("purchases").select("id")
      .eq("buyer_id", user.id).eq("novel_id", novelId).is("chapter_id", null).maybeSingle();
    canReadFull = Boolean(purchase);
    if (!canReadFull) {
      const { data: subscription } = await db.from("reader_subscriptions").select("id")
        .eq("user_id", user.id).in("status", ["active", "non_renewing", "attention"])
        .gt("current_period_end", new Date().toISOString()).limit(1).maybeSingle();
      canReadFull = Boolean(subscription);
    }
  }

  let query = db.from("chapters").select("id,chapter_number,title,body,is_sample")
    .eq("novel_id", novelId).order("chapter_number", { ascending: true });
  if (!canReadFull) query = query.eq("is_sample", true);
  const { data: chapters, error } = await query;
  if (error) return NextResponse.json({ error: "Could not load this book" }, { status: 500 });

  return NextResponse.json({ title: novel.title, canReadFull, chapters: chapters ?? [] }, {
    headers: { "Cache-Control": "private, no-store, max-age=0" },
  });
}
