import { Link, useRouter } from "expo-router";
import { useState } from "react";
import { Alert, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from "react-native";

export default function NewNovelScreen() {
  const router = useRouter();
  const [title, setTitle] = useState("");
  const [synopsis, setSynopsis] = useState("");
  const [chapter, setChapter] = useState("");
  return <ScrollView style={s.page} contentContainerStyle={s.content}>
    <Link href="/author" style={s.back}>‹  Writer Studio</Link>
    <Text style={s.kicker}>NEW MANUSCRIPT</Text><Text style={s.title}>Start with a story.</Text><Text style={s.intro}>Add the basics now. You can refine your manuscript before submitting it for review.</Text>
    <Text style={s.label}>NOVEL TITLE</Text><TextInput style={s.input} value={title} onChangeText={setTitle} placeholder="Give your story a name" />
    <Text style={s.label}>GENRE</Text><View style={s.select}><Text style={s.selectText}>Contemporary fiction  ▾</Text></View>
    <Text style={s.label}>SHORT DESCRIPTION</Text><TextInput style={[s.input, s.multiline]} value={synopsis} onChangeText={setSynopsis} placeholder="What is your novel about?" multiline textAlignVertical="top" />
    <View style={s.chapterHeading}><Text style={s.label}>CHAPTER ONE</Text><Text style={s.optional}>A sample chapter</Text></View>
    <TextInput style={[s.input, s.chapter]} value={chapter} onChangeText={setChapter} placeholder="Begin writing here…" multiline textAlignVertical="top" />
    <Text style={s.helper}>This local demo keeps the form on screen only. Manuscript saving and EPUB/DOCX upload will connect to secure storage later.</Text>
    <Pressable style={[s.button, !title.trim() && s.disabled]} disabled={!title.trim()} onPress={() => Alert.alert("Demo draft", "The screen is ready. Draft saving will be connected to Supabase next.", [{ text: "Go to Writer Studio", onPress: () => router.replace("/author") }])}><Text style={s.buttonText}>Save draft</Text></Pressable>
  </ScrollView>;
}
const s = StyleSheet.create({ page: { flex: 1, backgroundColor: "#f6f3ec" }, content: { padding: 22, paddingBottom: 50, maxWidth: 680, width: "100%", alignSelf: "center" }, back: { color: "#315d5b", paddingVertical: 12, fontWeight: "700" }, kicker: { color: "#967b58", fontSize: 10, letterSpacing: 1.8, fontWeight: "800", marginTop: 20 }, title: { color: "#203638", fontFamily: "Georgia", fontSize: 32, marginTop: 8 }, intro: { color: "#65716c", lineHeight: 21, marginTop: 9, marginBottom: 14 }, label: { color: "#68736f", fontSize: 10, letterSpacing: 1.2, fontWeight: "800", marginTop: 17, marginBottom: 8 }, input: { borderWidth: 1, borderColor: "#e2ddd2", borderRadius: 9, padding: 13, backgroundColor: "#fffdf8", color: "#203638" }, select: { borderWidth: 1, borderColor: "#e2ddd2", borderRadius: 9, padding: 14, backgroundColor: "#fffdf8" }, selectText: { color: "#475653" }, multiline: { minHeight: 104 }, chapterHeading: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", marginTop: 5 }, optional: { color: "#8c8d84", fontSize: 10 }, chapter: { minHeight: 225, fontFamily: "Georgia", lineHeight: 23 }, helper: { color: "#8a8b82", fontSize: 11, lineHeight: 17, marginTop: 9 }, button: { backgroundColor: "#1c4142", borderRadius: 9, padding: 15, alignItems: "center", marginTop: 20 }, disabled: { opacity: 0.45 }, buttonText: { color: "#fffdf7", fontWeight: "800" } });
