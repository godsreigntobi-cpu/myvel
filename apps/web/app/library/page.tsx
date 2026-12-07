import Link from "next/link";
import { createClient } from "@supabase/supabase-js";
import { freeBooks } from "../../src/lib/free-books";
import { formatMinorAmount } from "../../src/lib/money";
import { createAdminDb, getSignedInUser } from "../../src/lib/server-supabase";
import ReaderSubscriptionCard from "./ReaderSubscriptionCard";

export default async function LibraryPage() {
  let paidBooks: Array<{ id: string; title: string; synopsis: string; author_id: string; author_pen_name: string | null; cover_key: string | null; full_price_minor: number; currency: string }> = [];
  let ownedBooks: typeof paidBooks = [];
  let authorNames = new Map<string, string>();
  let hasPremium = false;
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (supabaseUrl && anonKey) {
    const supabase = createClient(supabaseUrl, anonKey);
    const { data } = await supabase.from("novels")
      .select("id,title,synopsis,author_id,author_pen_name,cover_key,full_price_minor,currency")
      .eq("status", "published").gt("full_price_minor", 0).order("published_at", { ascending: false });
    paidBooks = (data ?? []) as typeof paidBooks;
    if (paidBooks.length) {
      authorNames = new Map(paidBooks.map(book => [book.author_id, book.author_pen_name ?? "Myvel author"]));
    }
  }
  try {
    const user = await getSignedInUser();
    if (user) {
      const db = createAdminDb();
      const { data: subscription } = await db.from("reader_subscriptions").select("id")
        .eq("user_id", user.id).in("status", ["active", "non_renewing", "attention"])
        .gt("current_period_end", new Date().toISOString()).limit(1).maybeSingle();
      hasPremium = Boolean(subscription);
      const { data: purchases } = await db.from("purchases").select("novel_id")
        .eq("buyer_id", user.id).is("chapter_id", null);
      const novelIds = [...new Set((purchases ?? []).map(purchase => purchase.novel_id))];
      if (novelIds.length) {
        const { data } = await db.from("novels")
          .select("id,title,synopsis,author_id,author_pen_name,cover_key,full_price_minor,currency")
          .in("id", novelIds);
        ownedBooks = (data ?? []) as typeof paidBooks;
      }
    }
  } catch {
    // Public catalog remains available if the private library service is not configured.
  }

  const providers: Array<"paystack" | "stripe"> = [
    ...(process.env.PAYSTACK_SECRET_KEY && process.env.PAYSTACK_READER_MONTHLY_PLAN_CODE ? ["paystack" as const] : []),
    ...(process.env.STRIPE_SECRET_KEY ? ["stripe" as const] : []),
  ];
  if (hasPremium) ownedBooks = paidBooks;
  return <main className="shell"><header className="topbar"><Link className="brand" href="/">MYVEL</Link><nav className="nav"><Link href="/author">Writer Studio</Link><Link className="pill-link" href="/sign-in">Sign in</Link></nav></header>
    <section className="narrow" style={{ maxWidth: 1040 }}><span className="eyebrow">THE MYVEL CATALOG</span><h1 className="page-title">Stories worth staying for.</h1><p className="subtle">Browse independent voices and free classics. Preview a story before you decide to buy.</p>
      <ReaderSubscriptionCard providers={providers} />
      {ownedBooks.length > 0 && <><div className="section-head"><h2>Your library</h2></div><div className="book-grid">{ownedBooks.map(book => <Link className="book-card" href={`/read/${book.id}`} key={book.id}><div className="cover cover-paid" style={book.cover_key ? { backgroundImage: `linear-gradient(180deg,rgba(15,28,24,.12),rgba(15,28,24,.88)),url(${supabaseUrl}/storage/v1/object/public/novel-covers/${book.cover_key})`, backgroundSize: "cover", backgroundPosition: "center" } : undefined}><span className="cover-art"/><span className="cover-kicker">IN YOUR LIBRARY</span><strong>{book.title}</strong><small>BY {(authorNames.get(book.author_id) ?? "MYVEL AUTHOR").toUpperCase()}</small></div><div className="book-meta"><h3>{book.title}</h3><span className="byline">by {authorNames.get(book.author_id) ?? "Myvel author"}</span><span className="text-link">Continue reading&nbsp; →</span></div></Link>)}</div></>}
      {paidBooks.length > 0 && <><div className="section-head"><h2>Independent novels</h2></div><div className="book-grid">{paidBooks.map(book => <Link className="book-card" href={`/books/${book.id}`} key={book.id}><div className="cover cover-paid" style={book.cover_key ? { backgroundImage: `linear-gradient(180deg,rgba(15,28,24,.12),rgba(15,28,24,.88)),url(${supabaseUrl}/storage/v1/object/public/novel-covers/${book.cover_key})`, backgroundSize: "cover", backgroundPosition: "center" } : undefined}><span className="cover-art"/><span className="cover-kicker">MYVEL ORIGINAL</span><strong>{book.title}</strong><small>BY {(authorNames.get(book.author_id) ?? "MYVEL AUTHOR").toUpperCase()}</small></div><div className="book-meta"><span className="eyebrow">INDEPENDENT FICTION</span><h3>{book.title}</h3><span className="byline">by {authorNames.get(book.author_id) ?? "Myvel author"}</span><p>{book.synopsis || "Discover this new story from a Myvel writer."}</p><strong>{formatMinorAmount(Number(book.full_price_minor), book.currency)}</strong><span className="text-link">Preview &amp; buy&nbsp; →</span></div></Link>)}</div></>}
      <div className="section-head"><h2>Free classics</h2></div><div className="book-grid">{freeBooks.map(book => <Link className="book-card" href={`/books/${book.id}`} key={book.id}><div className={`cover cover-${book.color}`}><span className="cover-art"/><span className="cover-kicker">FREE CLASSIC</span><strong>{book.title}</strong><small>BY {book.author.toUpperCase()}</small></div><div className="book-meta"><span className="eyebrow">{book.genre}</span><h3>{book.title}</h3><span className="byline">by {book.author}</span><p>{book.synopsis}</p><span className="age-note">{book.ageNote}</span><span className="text-link">Read free&nbsp; →</span></div></Link>)}</div>
      <p className="catalog-note">These editions are free to read at Standard Ebooks. Copyright status can vary by country; each book links to its source edition for details.</p>
    </section><footer className="footer">A little more wonder, one chapter at a time.</footer></main>;
}
