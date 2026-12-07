"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { useEffect, useState, type FormEvent } from "react";
import { getSupabaseBrowserClient } from "../../../../../src/lib/supabase-browser";

type Chapter = { id: string; chapter_number: number; title: string; word_count: number; is_sample: boolean };

export default function AuthorChaptersPage() {
  const { novelId } = useParams<{ novelId: string }>();
  const [title, setTitle] = useState("");
  const [chapters, setChapters] = useState<Chapter[]>([]);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");

  async function loadChapters() {
    const supabase = getSupabaseBrowserClient();
    const { data: novel, error: novelError } = await supabase.from("novels")
      .select("title,status").eq("id", novelId).maybeSingle();
    if (novelError || !novel) { setMessage(novelError?.message ?? "Novel not found."); return; }
    setTitle(novel.title);
    if (!["draft", "changes_requested"].includes(novel.status)) {
      setMessage("This novel is locked while it is in review or published.");
      return;
    }
    const { data, error } = await supabase.rpc("get_author_novel_chapters", { p_novel_id: novelId });
    if (error) setMessage(error.message);
    else setChapters(data ?? []);
  }

  useEffect(() => { void loadChapters(); }, [novelId]);

  async function addChapter(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); setBusy(true); setMessage("");
    const formElement = event.currentTarget;
    const form = new FormData(formElement);
    const supabase = getSupabaseBrowserClient();
    const { error } = await supabase.rpc("add_novel_chapter", {
      p_novel_id: novelId,
      p_title: String(form.get("chapterTitle") ?? "").trim(),
      p_body: String(form.get("chapterBody") ?? "").trim(),
      p_is_sample: false,
    });
    if (error) setMessage(error.message);
    else { formElement.reset(); setMessage("Chapter saved to your private draft."); await loadChapters(); }
    setBusy(false);
  }

  return <main className="shell"><header className="topbar"><Link className="brand" href="/">MYVEL</Link><Link className="text-link" href="/author">← Writer Studio</Link></header>
    <section className="narrow" style={{ maxWidth: 900 }}><span className="eyebrow">MANUSCRIPT EDITOR</span><h1 className="page-title">{title || "Novel chapters"}</h1><p className="subtle">Your free sample is visible to everyone. Paid chapters stay private until readers purchase the novel.</p>
      {message && <p className="notice" role="status">{message}</p>}
      <div className="chapter-list">{chapters.map(chapter => <div className="draft-row" key={chapter.id}><div><strong>Chapter {chapter.chapter_number}: {chapter.title}</strong><div className="byline">{chapter.word_count.toLocaleString()} words · {chapter.is_sample ? "Free sample" : "Paid after purchase"}</div></div><span className="status">SAVED</span></div>)}</div>
      <form className="form-card chapter-form" onSubmit={addChapter}><span className="eyebrow">CONTINUE THE STORY</span><h2>Add a chapter</h2><div className="field"><label htmlFor="chapterTitle">CHAPTER TITLE</label><input id="chapterTitle" name="chapterTitle" minLength={2} maxLength={180} required placeholder="A title for this chapter" /></div><div className="field"><label htmlFor="chapterBody">CHAPTER TEXT</label><textarea id="chapterBody" name="chapterBody" minLength={200} maxLength={200000} required style={{ minHeight: 300, fontFamily: "var(--serif)" }} placeholder="Write at least 200 characters…" /></div><button className="button dark" disabled={busy}>{busy ? "Saving chapter…" : "Save private chapter"}</button></form>
    </section></main>;
}
