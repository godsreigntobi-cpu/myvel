import { NextResponse } from "next/server";
import { createAdminDb, getSignedInUser } from "../../../../src/lib/server-supabase";

export const runtime = "nodejs";

async function getAdmin() {
  const user = await getSignedInUser();
  if (!user) return { user: null, db: null, response: NextResponse.json({ error: "Sign in required" }, { status: 401 }) };
  const db = createAdminDb();
  const { data: role } = await db.from("user_roles").select("role")
    .eq("user_id", user.id).eq("role", "admin").maybeSingle();
  if (!role) return { user: null, db: null, response: NextResponse.json({ error: "Admin access required" }, { status: 403 }) };
  return { user, db, response: null };
}

export async function GET() {
  const access = await getAdmin();
  if (access.response) return access.response;
  const { data: novels, error } = await access.db!.from("novels")
    .select("id,title,synopsis,author_id,full_price_minor,currency,updated_at")
    .eq("status", "pending_review").order("updated_at", { ascending: true }).limit(50);
  if (error) return NextResponse.json({ error: "Could not load submissions" }, { status: 500 });
  const authorIds = [...new Set((novels ?? []).map(novel => novel.author_id))];
  const { data: authors } = authorIds.length
    ? await access.db!.from("author_directory").select("user_id,pen_name").in("user_id", authorIds)
    : { data: [] };
  const authorNames = new Map((authors ?? []).map(author => [author.user_id, author.pen_name]));
  const novelIds = (novels ?? []).map(novel => novel.id);
  const [{ data: chapters }, { data: authorProfiles }] = novelIds.length ? await Promise.all([
    access.db!.from("chapters").select("novel_id,chapter_number,title,body,is_sample")
      .in("novel_id", novelIds).order("chapter_number", { ascending: true }),
    access.db!.from("author_profiles").select("user_id,rights_accepted_at").in("user_id", authorIds),
  ]) : [{ data: [] }, { data: [] }];
  const chaptersByNovel = new Map<string, Array<{ chapter_number: number; title: string; is_sample: boolean; excerpt: string }>>();
  for (const chapter of chapters ?? []) {
    const list = chaptersByNovel.get(chapter.novel_id) ?? [];
    list.push({ chapter_number: chapter.chapter_number, title: chapter.title,
      is_sample: chapter.is_sample, excerpt: chapter.body.slice(0, 1200) });
    chaptersByNovel.set(chapter.novel_id, list);
  }
  const rightsAccepted = new Set((authorProfiles ?? []).filter(profile => profile.rights_accepted_at).map(profile => profile.user_id));
  const { data: requests } = await access.db!.from("payout_requests")
    .select("id,wallet_id,amount_minor,currency,status,requested_at")
    .in("status", ["requested", "processing"]).order("requested_at", { ascending: true });
  const walletIds = [...new Set((requests ?? []).map(request => request.wallet_id))];
  const { data: wallets } = walletIds.length
    ? await access.db!.from("wallets").select("id,author_id").in("id", walletIds)
    : { data: [] };
  const walletOwners = new Map((wallets ?? []).map(wallet => [wallet.id, wallet.author_id]));
  const payoutAuthors = [...new Set((wallets ?? []).map(wallet => wallet.author_id))];
  const { data: payoutAuthorProfiles } = payoutAuthors.length
    ? await access.db!.from("author_directory").select("user_id,pen_name").in("user_id", payoutAuthors)
    : { data: [] };
  const payoutNames = new Map((payoutAuthorProfiles ?? []).map(author => [author.user_id, author.pen_name]));
  const payoutEmails = new Map(await Promise.all(payoutAuthors.map(async authorId => {
    const { data } = await access.db!.auth.admin.getUserById(authorId);
    return [authorId, data.user?.email ?? ""] as const;
  })));
  return NextResponse.json({ submissions: (novels ?? []).map(novel => ({
    ...novel, author_name: authorNames.get(novel.author_id) ?? "Myvel author",
    rights_accepted: rightsAccepted.has(novel.author_id), chapters: chaptersByNovel.get(novel.id) ?? [],
  })), payoutRequests: (requests ?? []).map(payout => {
    const authorId = walletOwners.get(payout.wallet_id);
    return { ...payout, author_name: authorId ? payoutNames.get(authorId) ?? "Myvel author" : "Myvel author",
      author_email: authorId ? payoutEmails.get(authorId) ?? "" : "" };
  }) }, { headers: { "Cache-Control": "private, no-store" } });
}

export async function POST(request: Request) {
  const access = await getAdmin();
  if (access.response) return access.response;
  const body = await request.json().catch(() => null) as {
    novelId?: string; action?: "approve" | "reject" | "request_changes" | "complete_payout";
    reason?: string; requestId?: string; transferReference?: string;
  } | null;
  if (body?.action === "complete_payout") {
    if (!body.requestId || !body.transferReference?.trim()) {
      return NextResponse.json({ error: "Enter a payout request and completed transfer reference" }, { status: 400 });
    }
    const { error } = await access.db!.rpc("complete_manual_author_payout", {
      p_request_id: body.requestId, p_admin_id: access.user!.id,
      p_transfer_reference: body.transferReference.trim().slice(0, 160),
    });
    if (error) return NextResponse.json({ error: error.message }, { status: 409 });
    return NextResponse.json({ paid: true });
  }
  if (!body?.novelId || !["approve", "reject", "request_changes"].includes(body.action ?? "")) {
    return NextResponse.json({ error: "Choose a novel and review action" }, { status: 400 });
  }
  const { error } = await access.db!.rpc("moderate_novel_submission", {
    p_novel_id: body.novelId, p_admin_id: access.user!.id,
    p_action: body.action!, p_reason: (body.reason ?? "").slice(0, 2000),
  });
  if (error) return NextResponse.json({ error: error.message }, { status: 409 });
  return NextResponse.json({ reviewed: true });
}
