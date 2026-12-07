"use client";
import Link from "next/link";
import { useParams } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { getFreeBook } from "../../../src/lib/free-books";

type Chapter = { id: string; chapter_number: number; title: string; body: string; is_sample: boolean };

export default function ReaderPage() {
  const { id } = useParams<{ id: string }>();
  const classicFrame = useRef<HTMLIFrameElement>(null);
  const [dark, setDark] = useState(false); const [size, setSize] = useState(19); const [saved, setSaved] = useState(false);
  const freeBook = getFreeBook(id);
  const [title, setTitle] = useState("Your Myvel novel");
  const [chapters, setChapters] = useState<Chapter[]>([]);
  const [activeChapter, setActiveChapter] = useState(0);
  const [canReadFull, setCanReadFull] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    if (freeBook) return;
    let active = true;
    fetch(`/api/novels/${id}/chapters`, { cache: "no-store" })
      .then(async response => {
        const result = await response.json();
        if (!response.ok) throw new Error(result.error || "This novel could not be opened.");
        if (active) {
          setTitle(result.title);
          setChapters(result.chapters ?? []);
          setCanReadFull(Boolean(result.canReadFull));
        }
      })
      .catch(reason => { if (active) setError(reason instanceof Error ? reason.message : "This novel could not be opened."); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [id, freeBook]);

  if (freeBook) return <main className="classic-reader"><header className="reader-top"><Link href={`/books/${freeBook.id}`}>‹ Back to book</Link><strong className="brand">MYVEL · FREE CLASSICS</strong><a href={freeBook.standardEbooksUrl} target="_blank" rel="noopener noreferrer">Source & edition ↗</a></header><p className="reader-rights">{freeBook.title} by {freeBook.author} · {freeBook.ageNote} · Full text edition credited to Standard Ebooks.</p><iframe ref={classicFrame} onLoad={() => { const doc = classicFrame.current?.contentDocument; if (!doc) return; doc.getElementById("myvel-reader-style")?.remove(); const style = doc.createElement("style"); style.id = "myvel-reader-style"; style.textContent = `html{background:#fbf8f1;color:#273c39}body{max-width:700px;margin:0 auto;padding:28px 36px 64px;font:18px/1.85 Georgia,serif;color:#303d39}body>header,body>nav{display:none}h1,h2,h3{font-family:Georgia,serif;color:#203638;line-height:1.2}h1{font-size:2.3rem}h2{font-size:1.8rem;margin-top:2.6rem}#toc{background:#f1ede3;border:1px solid #e5ddcd;border-radius:12px;padding:24px 30px}#toc a,a{color:#315d5b;text-underline-offset:3px}p{margin:0.85em 0}img{max-width:100%;height:auto}@media(max-width:640px){body{padding:22px 19px 48px;font-size:17px}h1{font-size:1.8rem}#toc{padding:18px}}`; doc.head.appendChild(style); }} className="reader-frame" title={`Read ${freeBook.title}`} src={`/classics/${freeBook.id}.html`} loading="eager" sandbox="allow-same-origin" /><p className="reader-rights">The original edition’s imprint, source links, and CC0 dedication are preserved in the text.</p></main>;
  const chapter = chapters[activeChapter];
  return <main className={`reader ${dark ? "dark" : ""}`}><div className="reader-top"><Link href={`/books/${id}`}>‹ Back to book</Link><strong className="brand">{title.toUpperCase()}</strong><button aria-label="Toggle reading theme" onClick={() => setDark(v => !v)}>{dark ? "Light" : "Dark"}</button></div>
    {loading ? <article className="reader-body"><p className="notice">Opening your story…</p></article> : error ? <article className="reader-body"><p className="notice">{error}</p></article> : chapter ? <article className="reader-body"><div className="chapter">CHAPTER {String(chapter.chapter_number).padStart(2, "0")}{chapter.is_sample ? " · FREE SAMPLE" : ""}</div><h1>{chapter.title}</h1><div className="text" style={{ fontSize: size }}>{chapter.body}</div>{!canReadFull && <section className="notice reader-unlock"><strong>Enjoying the preview?</strong><br/>Buy the whole novel to unlock every chapter and keep it in your library.<br/><Link className="text-link" href={`/books/${id}`}>View book &amp; purchase&nbsp; →</Link></section>}</article> : <article className="reader-body"><p className="notice">No chapters are available yet.</p></article>}
    {!loading && !error && chapter && <div className="reader-tools"><button onClick={() => setSize(v => Math.max(15, v - 1))}>A−</button><span>{size}px</span><button onClick={() => setSize(v => Math.min(30, v + 1))}>A+</button><button onClick={() => setSaved(v => !v)}>{saved ? "★ Bookmarked" : "☆ Bookmark"}</button><select aria-label="Choose a chapter" value={activeChapter} onChange={event => setActiveChapter(Number(event.target.value))}>{chapters.map((item, index) => <option key={item.id} value={index}>Chapter {item.chapter_number}: {item.title}</option>)}</select></div>}
  </main>;
}
