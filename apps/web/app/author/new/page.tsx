"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState, type FormEvent } from "react";
import { getSupabaseBrowserClient } from "../../../src/lib/supabase-browser";

export default function NewNovelPage() {
  const router = useRouter();
  const [userId, setUserId] = useState<string | null>(null);
  const [writerName, setWriterName] = useState("");
  const [title, setTitle] = useState("");
  const [genre, setGenre] = useState("contemporary-fiction");
  const [synopsis, setSynopsis] = useState("");
  const [chapter, setChapter] = useState("");
  const [paidChapter, setPaidChapter] = useState("");
  const [cover, setCover] = useState<File | null>(null);
  const [manuscript, setManuscript] = useState<File | null>(null);
  const [price, setPrice] = useState("2400");
  const [rightsAccepted, setRightsAccepted] = useState(false);
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    getSupabaseBrowserClient().auth.getUser().then(({ data, error }) => {
      if (error) setMessage(error.message);
      setUserId(data.user?.id ?? null);
    }).catch(error => setMessage(error instanceof Error ? error.message : "Could not read your sign-in session."));
  }, []);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); setMessage("");
    if (!userId) { setMessage("Sign in before saving a writer profile or draft."); return; }
    if (!rightsAccepted) { setMessage("Confirm that you have the rights to publish this work."); return; }
    setBusy(true);
    try {
      const supabase = getSupabaseBrowserClient();
      const { error: authorError } = await supabase.rpc("become_author", {
        p_pen_name: writerName.trim(), p_rights_accepted: true,
      });
      if (authorError) throw authorError;
      if (!cover) throw new Error("Upload a cover image for your book.");
      if (!manuscript && (chapter.trim().length < 200 || paidChapter.trim().length < 200)) throw new Error("Add a free sample and a paid chapter with at least 200 characters each, or upload a manuscript.");
      const form = new FormData();
      form.set("title", title.trim()); form.set("penName", writerName.trim()); form.set("genre", genre);
      form.set("synopsis", synopsis.trim()); form.set("price", price);
      form.set("sampleChapter", chapter); form.set("paidChapter", paidChapter);
      form.set("cover", cover);
      if (manuscript) form.set("manuscript", manuscript);
      const response = await fetch("/api/author/publish", { method: "POST", body: form });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "Could not save your book.");
      router.replace(`/author?draft=${result.novelId}`); router.refresh();
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Could not save your draft. Check that the Myvel database migration has been applied.");
    } finally { setBusy(false); }
  }

  return <main className="shell"><header className="topbar"><Link className="brand" href="/">MYVEL</Link><Link className="text-link" href="/author">← Writer Studio</Link></header>
    <form className="form-card" onSubmit={submit}><span className="eyebrow">PUBLISH YOUR BOOK</span><h1>Bring your story to Myvel.</h1><p className="subtle">Create a private draft, add a cover, then pay the publishing fee to send it for review.</p>
      {!userId && <p className="notice">Sign in first to save your work. <Link className="text-link" href="/sign-in">Go to sign in&nbsp; →</Link></p>}
      <div className="field"><label htmlFor="writerName">WRITER NAME</label><input id="writerName" value={writerName} onChange={event => setWriterName(event.target.value)} required minLength={2} maxLength={80} placeholder="Your name on the book" /></div>
      <div className="field"><label htmlFor="title">NOVEL TITLE</label><input id="title" value={title} onChange={event => setTitle(event.target.value)} required minLength={2} maxLength={180} placeholder="Give your story a name" /></div>
      <div className="field"><label htmlFor="genre">GENRE</label><select id="genre" value={genre} onChange={event => setGenre(event.target.value)}><option value="contemporary-fiction">Contemporary Fiction</option><option value="romance">Romance</option><option value="mystery-thriller">Mystery &amp; Thriller</option><option value="fantasy">Fantasy</option><option value="science-fiction">Science Fiction</option><option value="young-adult">Young Adult</option><option value="literary-fiction">Literary Fiction</option><option value="horror">Horror</option></select></div>
      <div className="field"><label htmlFor="synopsis">SHORT DESCRIPTION</label><textarea id="synopsis" value={synopsis} onChange={event => setSynopsis(event.target.value)} maxLength={5000} placeholder="What is your novel about?" /></div>
      <div className="field"><label htmlFor="cover">COVER IMAGE</label><input id="cover" type="file" accept="image/jpeg,image/png,image/webp" onChange={event => setCover(event.target.files?.[0] ?? null)} required /><span className="field-hint">JPG, PNG, or WebP · up to 5 MB</span></div>
      <div className="field"><label htmlFor="manuscript">UPLOAD MANUSCRIPT (OPTIONAL)</label><input id="manuscript" type="file" accept=".epub,.docx,.txt,application/epub+zip,application/vnd.openxmlformats-officedocument.wordprocessingml.document,text/plain" onChange={event => setManuscript(event.target.files?.[0] ?? null)} /><span className="field-hint">EPUB, DOCX, or TXT · up to 25 MB. Myvel imports chapter text into its secure reader and keeps the original file private.</span></div>
      <div className="notice">Or write or paste your chapters below. A free sample and at least one paid chapter are required.</div>
      <div className="field"><label htmlFor="chapter">CHAPTER ONE · FREE SAMPLE</label><textarea id="chapter" value={chapter} onChange={event => setChapter(event.target.value)} style={{ minHeight: 230, fontFamily: "var(--serif)" }} placeholder="Begin writing here…" /></div>
      <div className="field"><label htmlFor="paidChapter">CHAPTER TWO · PAID</label><textarea id="paidChapter" value={paidChapter} onChange={event => setPaidChapter(event.target.value)} style={{ minHeight: 230, fontFamily: "var(--serif)" }} placeholder="Continue your novel here…" /></div>
      <div className="field"><label htmlFor="price">FULL NOVEL PRICE (₦)</label><input id="price" type="number" min="1000" max="1000000" step="50" value={price} onChange={event => setPrice(event.target.value)} required /><span className="field-hint">You set the price. Authors receive 80% of sale value; Myvel’s 20% covers operating and payment costs.</span></div>
      <label style={{ display: "flex", alignItems: "flex-start", gap: 10, color: "#596864", fontSize: 12, lineHeight: 1.55, margin: "17px 0" }}><input type="checkbox" checked={rightsAccepted} onChange={event => setRightsAccepted(event.target.checked)} required style={{ marginTop: 2 }} />I confirm that I wrote this work or have the rights and permission to publish it.</label>
      <div className="notice">Save your draft, then open Writer Studio to pay the publishing fee with Paystack or Stripe. Paid submissions enter moderation; they become public after approval.</div>
      {message && <p className="notice" role="status" style={{ marginTop: 14 }}>{message}</p>}
      <button className="button dark" type="submit" disabled={busy || !userId}>{busy ? "Saving securely…" : "Save private draft"}</button>
    </form></main>;
}
