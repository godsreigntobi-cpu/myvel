import { Link, useLocalSearchParams } from "expo-router";
import { ScrollView, StyleSheet, Text, View } from "react-native";

const book = { title: "The Quiet Between", author: "Mara Okafor", genre: "CONTEMPORARY FICTION", color: "#d7b493", synopsis: "When Amara returns to the coast to settle her mother's house, she finds a bundle of letters that tell a different story about the family she thought she knew. A tender novel about home, distance, and the words we leave unsaid.", chapters: 24 };
export default function BookDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  return <ScrollView style={s.page} contentContainerStyle={s.content}>
    <Link href="/library" style={s.back}>‹  Catalog</Link>
    <View style={s.coverWrap}><View style={[s.cover, { backgroundColor: book.color }]}><Text style={s.coverMark}>M</Text><Text style={s.coverLabel}>A MYVEL ORIGINAL</Text></View></View>
    <Text style={s.genre}>{book.genre}</Text><Text style={s.title}>{book.title}</Text><Text style={s.author}>A novel by {book.author}</Text>
    <Text style={s.synopsis}>{book.synopsis}</Text>
    <View style={s.meta}><Text style={s.metaText}>{book.chapters} chapters</Text><Text style={s.metaDot}>•</Text><Text style={s.metaText}>English</Text><Text style={s.metaDot}>•</Text><Text style={s.metaText}>General</Text></View>
    <Link href={`/reader/${id || "1"}`} style={s.primary}>Read the free sample  →</Link>
    <View style={s.purchase}><View><Text style={s.purchaseTitle}>Own the whole novel</Text><Text style={s.purchaseSub}>Pick up where the sample ends</Text></View><Text style={s.price}>₦2,400</Text></View>
    <Text style={s.policy}>Purchases will be connected to the relevant app-store billing or web checkout when payments are implemented.</Text>
  </ScrollView>;
}
const s = StyleSheet.create({ page: { flex: 1, backgroundColor: "#f6f3ec" }, content: { padding: 22, paddingBottom: 50, maxWidth: 680, width: "100%", alignSelf: "center" }, back: { color: "#315d5b", paddingVertical: 12, fontWeight: "700" }, coverWrap: { alignItems: "center", marginVertical: 20 }, cover: { width: 178, height: 248, borderRadius: 10, alignItems: "center", justifyContent: "center", elevation: 4 }, coverMark: { color: "#fffdf7", fontFamily: "Georgia", fontSize: 92 }, coverLabel: { color: "#fffdf7", fontSize: 7, letterSpacing: 1.5, position: "absolute", bottom: 17 }, genre: { color: "#967b58", letterSpacing: 1.6, fontSize: 10, fontWeight: "800", textAlign: "center", marginTop: 14 }, title: { color: "#203638", fontFamily: "Georgia", fontSize: 32, textAlign: "center", marginTop: 8 }, author: { color: "#697572", textAlign: "center", marginTop: 8 }, synopsis: { color: "#495653", fontFamily: "Georgia", fontSize: 16, lineHeight: 26, marginTop: 24 }, meta: { flexDirection: "row", justifyContent: "center", gap: 11, marginTop: 20 }, metaText: { color: "#77807a", fontSize: 11 }, metaDot: { color: "#b09a7c" }, primary: { color: "#fffdf7", backgroundColor: "#1c4142", overflow: "hidden", textAlign: "center", borderRadius: 9, padding: 15, marginTop: 24, fontWeight: "700" }, purchase: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", borderRadius: 12, borderWidth: 1, borderColor: "#e3ded3", backgroundColor: "#fffdf8", padding: 16, marginTop: 12 }, purchaseTitle: { color: "#203638", fontWeight: "700" }, purchaseSub: { color: "#81867f", fontSize: 11, marginTop: 5 }, price: { color: "#315d5b", fontSize: 15, fontWeight: "800" }, policy: { color: "#8a8b82", fontSize: 10, lineHeight: 15, textAlign: "center", marginTop: 12 } });
