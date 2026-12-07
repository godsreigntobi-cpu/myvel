import { Link } from "expo-router";
import { ScrollView, StyleSheet, Text, View } from "react-native";

const books = [
  { id: "1", genre: "CONTEMPORARY FICTION", title: "The Quiet Between", author: "Mara Okafor", color: "#d7b493", note: "A tender story of home, distance, and the words we leave unsaid." },
  { id: "2", genre: "MYSTERY", title: "A Map of Small Lies", author: "Jonah Vale", color: "#8ba4a1", note: "One old photograph. Three impossible alibis." },
  { id: "3", genre: "FANTASY", title: "The Salt Kingdom", author: "Nia Adebayo", color: "#b7a1c3", note: "An exiled cartographer discovers the sea has been keeping secrets." },
];

export default function HomeScreen() {
  return <ScrollView style={s.page} contentContainerStyle={s.content}>
    <View style={s.header}>
      <Text style={s.brand}>MYVEL</Text>
      <Link href="/sign-in" style={s.headerLink}>Sign in</Link>
    </View>
    <View style={s.hero}>
      <Text style={s.kicker}>A HOME FOR STORIES</Text>
      <Text style={s.heroTitle}>Find your{`\n`}next somewhere.</Text>
      <Text style={s.heroCopy}>Fresh voices. Memorable worlds. A good book whenever you need one.</Text>
      <Link href="/library" style={s.primary}>Explore the library  →</Link>
    </View>
    <View style={s.sectionHead}><Text style={s.sectionTitle}>Picked for you</Text><Link href="/library" style={s.more}>Browse all</Link></View>
    {books.map(book => <Link key={book.id} href={`/books/${book.id}`} style={s.bookCard}>
      <View style={[s.cover, { backgroundColor: book.color }]}><Text style={s.coverMark}>M</Text><Text style={s.coverType}>MYVEL ORIGINAL</Text></View>
      <View style={s.bookInfo}><Text style={s.genre}>{book.genre}</Text><Text style={s.bookTitle}>{book.title}</Text><Text style={s.byline}>by {book.author}</Text><Text style={s.blurb}>{book.note}</Text><Text style={s.readLink}>Read a sample  →</Text></View>
    </Link>)}
    <View style={s.authorCallout}><Text style={s.calloutTitle}>Have a story to tell?</Text><Text style={s.calloutText}>Build your author profile and prepare a novel for review.</Text><Link href="/author" style={s.secondary}>Visit the writer studio  →</Link></View>
    <Text style={s.footer}>A little more wonder, one chapter at a time.</Text>
  </ScrollView>;
}

const s = StyleSheet.create({
  page: { flex: 1, backgroundColor: "#f6f3ec" }, content: { padding: 22, paddingBottom: 54, maxWidth: 760, width: "100%", alignSelf: "center" },
  header: { height: 48, flexDirection: "row", alignItems: "center", justifyContent: "space-between" }, brand: { color: "#173238", fontSize: 13, fontWeight: "900", letterSpacing: 2.1 }, headerLink: { color: "#536466", fontSize: 14, padding: 8 },
  hero: { marginTop: 24, padding: 27, borderRadius: 20, backgroundColor: "#18363a" }, kicker: { color: "#d3b891", fontSize: 10, fontWeight: "800", letterSpacing: 2.4 }, heroTitle: { color: "#f7f2e8", fontSize: 41, lineHeight: 45, fontFamily: "Georgia", marginTop: 14 }, heroCopy: { color: "#d1dcda", fontSize: 15, lineHeight: 23, marginTop: 14, maxWidth: 390 },
  primary: { color: "#18363a", backgroundColor: "#e2c398", overflow: "hidden", borderRadius: 9, paddingHorizontal: 16, paddingVertical: 13, marginTop: 23, alignSelf: "flex-start", fontWeight: "700" },
  sectionHead: { marginTop: 31, marginBottom: 14, flexDirection: "row", alignItems: "center", justifyContent: "space-between" }, sectionTitle: { color: "#1c3032", fontSize: 22, fontFamily: "Georgia" }, more: { color: "#687878", padding: 6 },
  bookCard: { flexDirection: "row", backgroundColor: "#fffdf8", borderRadius: 14, padding: 13, marginBottom: 12, gap: 15, borderWidth: 1, borderColor: "#eae5da" }, cover: { width: 102, height: 145, borderRadius: 7, justifyContent: "center", alignItems: "center", padding: 7 }, coverMark: { color: "#fffdf7", fontFamily: "Georgia", fontSize: 55 }, coverType: { color: "#fffdf7", fontSize: 6, letterSpacing: 1.3, position: "absolute", bottom: 11 },
  bookInfo: { flex: 1, justifyContent: "center" }, genre: { color: "#8d765b", fontSize: 9, letterSpacing: 1.3, fontWeight: "800" }, bookTitle: { color: "#223538", fontFamily: "Georgia", fontSize: 20, marginTop: 6 }, byline: { color: "#66716e", fontSize: 12, marginTop: 4 }, blurb: { color: "#555f5c", fontSize: 12, lineHeight: 18, marginTop: 9 }, readLink: { color: "#315d5b", fontSize: 12, fontWeight: "700", marginTop: 11 },
  authorCallout: { marginTop: 22, borderRadius: 15, padding: 21, backgroundColor: "#e8e6dc" }, calloutTitle: { color: "#203638", fontSize: 21, fontFamily: "Georgia" }, calloutText: { color: "#596260", lineHeight: 20, marginTop: 7 }, secondary: { color: "#315d5b", fontWeight: "700", marginTop: 13, paddingVertical: 7 }, footer: { color: "#8b8b7f", textAlign: "center", fontSize: 11, marginTop: 28 },
});
