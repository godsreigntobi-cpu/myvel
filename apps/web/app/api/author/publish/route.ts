import { inflateRawSync } from "node:zlib";
import { createAdminDb, getSignedInUser } from "../../../../src/lib/server-supabase";
import { NextResponse } from "next/server";

export const runtime = "nodejs";

type Chapter = { title: string; body: string };

function readZipEntry(bytes: Buffer, wanted: string): string | null {
  const end = Math.max(0, bytes.length - 65_557);
  let eocd = -1;
  for (let i = bytes.length - 22; i >= end; i--) if (bytes.readUInt32LE(i) === 0x06054b50) { eocd = i; break; }
  if (eocd < 0) return null;
  const count = bytes.readUInt16LE(eocd + 10);
  let offset = bytes.readUInt32LE(eocd + 16);
  for (let entry = 0; entry < count; entry++) {
    if (bytes.readUInt32LE(offset) !== 0x02014b50) return null;
    const method = bytes.readUInt16LE(offset + 10);
    const size = bytes.readUInt32LE(offset + 20);
    const nameLength = bytes.readUInt16LE(offset + 28);
    const extraLength = bytes.readUInt16LE(offset + 30);
    const commentLength = bytes.readUInt16LE(offset + 32);
    const localOffset = bytes.readUInt32LE(offset + 42);
    const name = bytes.toString("utf8", offset + 46, offset + 46 + nameLength);
    if (name === wanted) {
      const localNameLength = bytes.readUInt16LE(localOffset + 26);
      const localExtraLength = bytes.readUInt16LE(localOffset + 28);
      const start = localOffset + 30 + localNameLength + localExtraLength;
      const data = bytes.subarray(start, start + size);
      if (method === 0) return data.toString("utf8");
      if (method === 8) return inflateRawSync(data).toString("utf8");
      return null;
    }
    offset += 46 + nameLength + extraLength + commentLength;
  }
  return null;
}

function cleanMarkup(value: string) {
  return value.replace(/<script[\s\S]*?<\/script>/gi, " ").replace(/<style[\s\S]*?<\/style>/gi, " ")
    .replace(/<[^>]+>/g, " ").replace(/&nbsp;/g, " ").replace(/&amp;/g, "&").replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&#39;|&apos;/g, "'")
    .replace(/&#(\d+);/g, (_, n: string) => String.fromCodePoint(Number(n)))
    .replace(/[ \t]+/g, " ").replace(/\n\s*\n+/g, "\n\n").trim();
}

function manuscriptChapters(fileName: string, bytes: Buffer): Chapter[] {
  const extension = fileName.toLowerCase().split(".").pop();
  let text = "";
  if (extension === "txt") text = bytes.toString("utf8");
  else if (extension === "docx") {
    const xml = readZipEntry(bytes, "word/document.xml");
    if (!xml) throw new Error("The DOCX file could not be read. Save it as a standard Word document and try again.");
    text = cleanMarkup(xml.replace(/<\/w:p>/g, "\n\n").replace(/<w:tab\b[^>]*\/>/g, "\t"));
  } else if (extension === "epub") {
    const container = readZipEntry(bytes, "META-INF/container.xml");
    const opfPath = container?.match(/full-path=["']([^"']+\.opf)["']/i)?.[1];
    const opf = opfPath ? readZipEntry(bytes, opfPath) : null;
    if (!opf) throw new Error("The EPUB file could not be opened. Check that it is a valid EPUB and try again.");
    const base = opfPath!.includes("/") ? opfPath!.slice(0, opfPath!.lastIndexOf("/") + 1) : "";
    const manifest = new Map<string, string>();
    for (const match of opf.matchAll(/<item\b([^>]+)\/?\s*>/gi)) {
      const id = match[1].match(/\bid=["']([^"']+)["']/i)?.[1];
      const href = match[1].match(/\bhref=["']([^"']+)["']/i)?.[1];
      if (id && href && /xhtml|html/i.test(match[1])) manifest.set(id, decodeURIComponent(base + href));
    }
    const ids = [...opf.matchAll(/<itemref\b[^>]*\bidref=["']([^"']+)["'][^>]*\/?\s*>/gi)].map(m => m[1]);
    text = ids.map(id => {
      const path = manifest.get(id);
      const html = path ? readZipEntry(bytes, path) : null;
      return html ? cleanMarkup(html) : "";
    }).filter(Boolean).join("\n\n");
  } else throw new Error("Choose an EPUB, DOCX, or TXT manuscript.");

  const normalized = text.replace(/\r/g, "").replace(/\f/g, "\n\n").trim();
  const chunks = normalized.split(/(?=^\s*(?:chapter\s+(?:\d+|[ivxlcdm]+|one|two|three|four|five|six|seven|eight|nine|ten)\b[^\n]*|prologue\b[^\n]*|epilogue\b[^\n]*)\s*$)/gim)
    .map(chunk => chunk.trim()).filter(Boolean);
  if (chunks.length > 1) return chunks.slice(0, 200).map((body, index) => {
    const firstLine = body.split("\n")[0].trim();
    const hasTitle = /^(chapter\s|prologue|epilogue)/i.test(firstLine);
    return { title: hasTitle && firstLine.length < 180 ? firstLine : `Chapter ${index + 1}`, body: hasTitle ? body.slice(firstLine.length).trim() || body : body };
  });
  if (normalized.length < 400) throw new Error("Add at least 400 characters so Myvel can create a free sample and a paid chapter.");
  const paragraphs = normalized.split(/\n\s*\n/).filter(Boolean);
  let split = 0;
  const halfway = Math.floor(normalized.length / 2);
  let consumed = 0;
  for (const paragraph of paragraphs) { consumed += paragraph.length + 2; if (consumed >= halfway) { split = consumed; break; } }
  const first = normalized.slice(0, split).trim();
  const second = normalized.slice(split).trim();
  return [{ title: "Chapter One · Sample", body: first }, { title: "Chapter Two", body: second }];
}

export async function POST(request: Request) {
  const user = await getSignedInUser();
  if (!user) return NextResponse.json({ error: "Sign in before publishing a book." }, { status: 401 });
  let coverPath = "";
  let manuscriptPath: string | null = null;
  let novelId: string | null = null;
  try {
    const form = await request.formData();
    const title = String(form.get("title") ?? "").trim();
    const penName = String(form.get("penName") ?? "").trim();
    const genreSlug = String(form.get("genre") ?? "");
    const synopsis = String(form.get("synopsis") ?? "").trim();
    const price = Math.round(Number(form.get("price")) * 100);
    const cover = form.get("cover");
    const manuscript = form.get("manuscript");
    if (title.length < 2 || title.length > 180 || penName.length < 2 || penName.length > 80) throw new Error("Enter a book title and pen name between 2 and 180 characters.");
    if (synopsis.length > 5000 || !Number.isFinite(price) || price < 100000 || price > 100000000) throw new Error("Set a synopsis under 5,000 characters and a price from ₦1,000 to ₦1,000,000.");
    if (!(cover instanceof File) || cover.size === 0 || cover.size > 5 * 1024 * 1024 || !["image/jpeg", "image/png", "image/webp"].includes(cover.type)) throw new Error("Upload a JPG, PNG, or WebP cover image under 5 MB.");
    const typedChapters: Chapter[] = [
      { title: "Chapter One · Sample", body: String(form.get("sampleChapter") ?? "").trim() },
      { title: "Chapter Two", body: String(form.get("paidChapter") ?? "").trim() },
    ];
    let chapters = typedChapters;
    let manuscriptBytes: Buffer | null = null;
    if (manuscript instanceof File && manuscript.size > 0) {
      if (manuscript.size > 25 * 1024 * 1024) throw new Error("Manuscripts must be under 25 MB.");
      manuscriptBytes = Buffer.from(await manuscript.arrayBuffer());
      chapters = manuscriptChapters(manuscript.name, manuscriptBytes);
      if (chapters.length < 2) throw new Error("The manuscript needs at least two chapters, or enough text for Myvel to split a sample and a paid chapter.");
    }
    if (chapters.length < 2 || chapters[0].body.length < 200 || chapters[1].body.length < 200) throw new Error("Add a free sample and a paid chapter, each with at least 200 characters, or upload a manuscript file.");
    if (chapters.some(chapter => chapter.body.length > 200000)) throw new Error("Each chapter must be under 200,000 characters.");

    const db = createAdminDb();
    const [{ data: author }, { data: role }, { data: genre }] = await Promise.all([
      db.from("author_profiles").select("rights_accepted_at").eq("user_id", user.id).maybeSingle(),
      db.from("user_roles").select("role").eq("user_id", user.id).eq("role", "author").maybeSingle(),
      db.from("genres").select("id").eq("slug", genreSlug).maybeSingle(),
    ]);
    if (!author?.rights_accepted_at || !role) return NextResponse.json({ error: "Complete writer onboarding and accept the publishing rights declaration first." }, { status: 403 });
    if (!genre) throw new Error("Choose a valid genre.");
    novelId = crypto.randomUUID();
    const coverExtension = cover.type === "image/png" ? "png" : cover.type === "image/webp" ? "webp" : "jpg";
    coverPath = `${user.id}/${novelId}/cover.${coverExtension}`;
    const coverUpload = await db.storage.from("novel-covers").upload(coverPath, cover, { contentType: cover.type, upsert: false });
    if (coverUpload.error) throw new Error("Could not store the cover image. Check the novel-covers storage bucket migration.");
    if (manuscriptBytes && manuscript instanceof File) {
      const ext = manuscript.name.toLowerCase().split(".").pop()!;
      manuscriptPath = `${user.id}/${novelId}/source.${ext}`;
      const mime = ext === "epub" ? "application/epub+zip" : ext === "docx" ? "application/vnd.openxmlformats-officedocument.wordprocessingml.document" : "text/plain";
      const upload = await db.storage.from("manuscripts").upload(manuscriptPath, manuscriptBytes, { contentType: mime, upsert: false });
      if (upload.error) throw new Error("Could not store the private manuscript. Check the manuscripts storage bucket migration.");
    }
    const slugBase = title.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "novel";
    const novel = await db.from("novels").insert({
      id: novelId, author_id: user.id, genre_id: genre.id, title, slug: `${slugBase}-${novelId.slice(0, 8)}`,
      synopsis, author_pen_name: penName, cover_key: coverPath, status: "draft", currency: "NGN", full_price_minor: price,
    }).select("id").single();
    if (novel.error) throw novel.error;
    const chapterRows = chapters.map((chapter, index) => ({
      novel_id: novelId!, chapter_number: index + 1, title: chapter.title.slice(0, 180), body: chapter.body,
      word_count: chapter.body.trim().split(/\s+/).length, is_sample: index === 0,
    }));
    const chapterInsert = await db.from("chapters").insert(chapterRows);
    if (chapterInsert.error) throw chapterInsert.error;
    if (manuscriptPath) {
      const ext = manuscript instanceof File ? manuscript.name.toLowerCase().split(".").pop()! : "txt";
      await db.from("manuscript_assets").insert({ novel_id: novelId, storage_key: manuscriptPath, format: ext, parse_status: "parsed" });
    }
    return NextResponse.json({ novelId });
  } catch (error) {
    if (novelId) {
      const db = createAdminDb();
      await db.from("novels").delete().eq("id", novelId).eq("author_id", user.id);
      if (coverPath) await db.storage.from("novel-covers").remove([coverPath]);
      if (manuscriptPath) await db.storage.from("manuscripts").remove([manuscriptPath]);
    }
    const message = error instanceof Error ? error.message : "Could not save this book.";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
