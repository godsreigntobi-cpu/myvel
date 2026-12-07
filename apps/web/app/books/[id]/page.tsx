import Link from "next/link";
import { notFound } from "next/navigation";
import { createClient } from "@supabase/supabase-js";
import { getFreeBook } from "../../../src/lib/free-books";
import { formatMinorAmount } from "../../../src/lib/money";
import PurchaseButton from "./PurchaseButton";

export default async function BookPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const book = getFreeBook(id);
  if (book) return <main className="shell"><header className="topbar"><Link className="brand" href="/">MYVEL</Link><Link className="text-link" href="/library">← Free classics</Link></header>
    <section className="narrow detail"><div className={`cover cover-${book.color}`}><span className="cover-art"/><span className="cover-kicker">FREE CLASSIC</span><strong>{book.title}</strong><small>BY {book.author.toUpperCase()}</small></div><div className="detail-copy"><span className="eyebrow">{book.genre}</span><h1>{book.title}</h1><p className="byline">A novel by {book.author}</p><p className="synopsis">{book.synopsis}</p><div className="detail-meta">Free to read&nbsp; · &nbsp;{book.ageNote}</div><Link className="button dark" href={`/read/${book.id}`}>Read the full book&nbsp; →</Link><p className="subtle source-credit">Full text and edition credit: <a href={book.standardEbooksUrl} target="_blank" rel="noopener noreferrer">Standard Ebooks</a>. Availability can differ by country.</p></div></section>
  </main>;
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !anonKey) notFound();
  const supabase = createClient(url, anonKey);
  const { data: novel } = await supabase.from("novels")
    .select("id,title,synopsis,author_id,full_price_minor,currency,content_rating,status")
    .eq("id", id).eq("status", "published").maybeSingle();
  if (!novel) notFound();
  const { data: author } = await supabase.from("author_directory").select("pen_name")
    .eq("user_id", novel.author_id).maybeSingle();
  const providers: Array<"paystack" | "stripe"> = [];
  if (process.env.PAYSTACK_SECRET_KEY) providers.push("paystack");
  if (process.env.STRIPE_SECRET_KEY) providers.push("stripe");

  return <main className="shell"><header className="topbar"><Link className="brand" href="/">MYVEL</Link><Link className="text-link" href="/library">← Catalog</Link></header>
    <section className="narrow detail"><div className="cover cover-paid"><span className="cover-art"/><span className="cover-kicker">MYVEL ORIGINAL</span><strong>{novel.title}</strong><small>BY {(author?.pen_name ?? "MYVEL AUTHOR").toUpperCase()}</small></div><div className="detail-copy"><span className="eyebrow">INDEPENDENT NOVEL</span><h1>{novel.title}</h1><p className="byline">A novel by {author?.pen_name ?? "Myvel author"}</p><p className="synopsis">{novel.synopsis || "Discover this story from an independent Myvel writer."}</p><div className="detail-meta">{novel.content_rating || "General audience"} · English</div><Link className="button outline" href={`/read/${novel.id}`}>Read the free sample&nbsp; →</Link><div className="purchase-row"><div><strong>Own the whole novel</strong><div className="byline" style={{ marginTop: 5 }}>One payment · lifetime access in your library</div></div><strong>{formatMinorAmount(Number(novel.full_price_minor), novel.currency)}</strong></div><PurchaseButton novelId={novel.id} amountMinor={Number(novel.full_price_minor)} currency={novel.currency} providers={providers}/><p className="subtle" style={{ fontSize: 11 }}>Authors receive 80% of each completed sale. Myvel’s 20% share covers payment processing and operating costs; taxes and payout costs may also apply.</p></div></section>
  </main>;
}
