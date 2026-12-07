import { Link } from "expo-router";
import { ScrollView, StyleSheet, Text, View } from "react-native";

const sample = [{ id: "1", title: "The Quiet Between", author: "Mara Okafor", genre: "Contemporary fiction", color: "#d7b493", price: "Free sample" }, { id: "2", title: "A Map of Small Lies", author: "Jonah Vale", genre: "Mystery", color: "#8ba4a1", price: "₦1,200" }, { id: "3", title: "The Salt Kingdom", author: "Nia Adebayo", genre: "Fantasy", color: "#b7a1c3", price: "₦1,500" }];
export default function LibraryScreen() {
  return <ScrollView style={s.page} contentContainerStyle={s.content}>
    <Link href="/" style={s.back}>‹  Home</Link><Text style={s.kicker}>THE MYVEL CATALOG</Text><Text style={s.title}>Find a story{`\n`}to get lost in.</Text>
    <View style={s.filters}><Text style={s.filterActive}>All stories</Text><Text style={s.filter}>Romance</Text><Text style={s.filter}>Mystery</Text><Text style={s.filter}>Fantasy</Text></View>
    {sample.map(book => <Link key={book.id} href={`/books/${book.id}`} style={s.card}>
      <View style={[s.cover, { backgroundColor: book.color }]}><Text style={s.coverMark}>M</Text></View>
      <View style={s.info}><Text style={s.genre}>{book.genre.toUpperCase()}</Text><Text style={s.bookTitle}>{book.title}</Text><Text style={s.author}>by {book.author}</Text><Text style={s.price}>{book.price}</Text></View>
    </Link>)}
  </ScrollView>;
}
const s = StyleSheet.create({ page: { flex: 1, backgroundColor: "#f6f3ec" }, content: { padding: 22, paddingBottom: 50, maxWidth: 760, width: "100%", alignSelf: "center" }, back: { color: "#315d5b", paddingVertical: 12, fontWeight: "700" }, kicker: { color: "#967b58", fontSize: 10, letterSpacing: 1.8, fontWeight: "800", marginTop: 20 }, title: { color: "#203638", fontSize: 35, lineHeight: 41, fontFamily: "Georgia", marginTop: 10 }, filters: { flexDirection: "row", flexWrap: "wrap", gap: 8, marginTop: 22, marginBottom: 20 }, filter: { color: "#64716e", backgroundColor: "#e9e6dd", paddingVertical: 9, paddingHorizontal: 13, borderRadius: 18, overflow: "hidden", fontSize: 12 }, filterActive: { color: "#fffdf7", backgroundColor: "#24474a", paddingVertical: 9, paddingHorizontal: 13, borderRadius: 18, overflow: "hidden", fontSize: 12, fontWeight: "700" }, card: { flexDirection: "row", gap: 16, padding: 14, backgroundColor: "#fffdf8", borderRadius: 14, borderColor: "#eae5da", borderWidth: 1, marginBottom: 12 }, cover: { width: 94, height: 132, borderRadius: 7, alignItems: "center", justifyContent: "center" }, coverMark: { color: "#fffdf7", fontFamily: "Georgia", fontSize: 54 }, info: { justifyContent: "center", flex: 1 }, genre: { color: "#967b58", fontSize: 9, fontWeight: "800", letterSpacing: 1.2 }, bookTitle: { color: "#203638", fontFamily: "Georgia", fontSize: 19, marginTop: 7 }, author: { color: "#6c7773", fontSize: 12, marginTop: 5 }, price: { color: "#315d5b", fontSize: 12, fontWeight: "700", marginTop: 15 } });
