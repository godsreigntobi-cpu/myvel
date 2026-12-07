import Link from "next/link";
import { freeBooks } from "../src/lib/free-books";

export default function HomePage() {
  return <main className="shell">
    <header className="topbar"><Link className="brand" href="/">MYVEL</Link><nav className="nav"><Link className="hide-mobile" href="/library">Discover</Link><Link className="hide-mobile" href="/author">Writer Studio</Link><Link className="pill-link" href="/sign-in">Sign in</Link></nav></header>
    <section className="hero"><div className="hero-copy"><span className="eyebrow">A HOME FOR STORIES</span><h1>Find your next <em>somewhere.</em></h1><p>Fresh voices. Memorable worlds. A good book whenever you need one.</p><Link className="button" href="/library">Explore the library&nbsp; →</Link><div className="hero-note"><span className="reader-dots"><i>M</i><i>A</i><i>+</i></span><span>Stories worth staying up for</span></div></div><div className="hero-art" aria-hidden="true"><div className="halo"/><div className="hero-book"><span>MYVEL EDITION</span><strong>Somewhere<br/>Between<br/>the Tides</strong><small>A NOVEL BY N. ADEBAYO</small></div><div className="hero-caption">A world is waiting<br/><b>Turn the first page ↗</b></div></div></section>
    <div className="genre-strip"><span>WHAT ARE YOU IN THE MOOD FOR?</span>{["Romance", "Mystery", "Fantasy", "Literary", "Sci-fi"].map(genre => <Link href="/library" key={genre}>{genre} <span>↗</span></Link>)}</div>
    <div className="section-head"><div><span className="eyebrow">FREE CLASSICS · FAMILY PICKS</span><h2>Start with a story</h2></div><Link className="text-link" href="/library">Browse all&nbsp; →</Link></div>
    <section className="book-grid">{freeBooks.slice(0, 3).map(book => <Link className="book-card" href={`/books/${book.id}`} key={book.id}>
      <div className={`cover cover-${book.color}`}><span className="cover-art"/><span className="cover-kicker">FREE CLASSIC</span><strong>{book.title}</strong><small>BY {book.author.toUpperCase()}</small></div><div className="book-meta"><span className="eyebrow">{book.genre}</span><h3>{book.title}</h3><span className="byline">by {book.author}</span><p>{book.synopsis}</p><span className="text-link">Read free&nbsp; →</span></div>
    </Link>)}</section>
    <section className="writer-cta"><div><span className="eyebrow">YOUR STORY, YOUR WAY</span><h2>Have a story to tell?</h2><p>Build your writer profile and prepare your novel for review.</p></div><Link className="button dark" href="/author">Visit Writer Studio&nbsp; →</Link></section>
    <footer className="footer">A little more wonder, one chapter at a time.</footer>
  </main>;
}
