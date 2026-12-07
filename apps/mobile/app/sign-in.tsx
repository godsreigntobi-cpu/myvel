import { useState } from "react";
import { Alert, Pressable, StyleSheet, Text, TextInput, View } from "react-native";

export default function SignInScreen() {
  const [email, setEmail] = useState("");
  return <View style={s.page}>
    <Pressable onPress={() => Alert.alert("Demo", "Home navigation is not configured yet.")}><Text style={s.back}>‹  Myvel</Text></Pressable>
    <View style={s.card}>
      <Text style={s.kicker}>WELCOME BACK</Text><Text style={s.title}>Your next chapter{`\n`}is waiting.</Text>
      <Text style={s.label}>EMAIL ADDRESS</Text><TextInput value={email} onChangeText={setEmail} placeholder="you@example.com" keyboardType="email-address" autoCapitalize="none" style={s.input} />
      <Text style={s.label}>PASSWORD</Text><TextInput placeholder="Enter your password" secureTextEntry style={s.input} />
      <Pressable style={s.button} onPress={() => Alert.alert("Demo sign-in", "Authentication will connect to Supabase in the next setup step.")}><Text style={s.buttonText}>Sign in</Text></Pressable>
      <Text style={s.note}>Demo screen — no account or password is sent anywhere.</Text>
      <View style={s.row}><Text style={s.muted}>Here to publish? </Text><Pressable onPress={() => Alert.alert("Demo", "Writer Studio navigation is not configured yet.")}><Text style={s.link}>Open Writer Studio</Text></Pressable></View>
    </View>
  </View>;
}
const s = StyleSheet.create({ page: { flex: 1, backgroundColor: "#f6f3ec", padding: 22 }, back: { color: "#315d5b", paddingVertical: 12, fontWeight: "700" }, card: { maxWidth: 460, width: "100%", alignSelf: "center", marginTop: 48, backgroundColor: "#fffdf8", borderRadius: 18, padding: 25, borderWidth: 1, borderColor: "#eae5da" }, kicker: { color: "#967b58", fontSize: 10, letterSpacing: 1.8, fontWeight: "800" }, title: { color: "#203638", fontSize: 31, lineHeight: 37, fontFamily: "Georgia", marginTop: 12, marginBottom: 25 }, label: { color: "#697572", fontSize: 10, letterSpacing: 1.2, fontWeight: "800", marginTop: 13, marginBottom: 7 }, input: { backgroundColor: "#f7f5ef", borderWidth: 1, borderColor: "#e5e0d5", borderRadius: 9, padding: 13, color: "#203638" }, button: { backgroundColor: "#1c4142", borderRadius: 9, padding: 14, alignItems: "center", marginTop: 20 }, buttonText: { color: "white", fontWeight: "800" }, note: { color: "#8a8b82", textAlign: "center", fontSize: 11, marginTop: 12 }, row: { flexDirection: "row", justifyContent: "center", marginTop: 24 }, muted: { color: "#68716d" }, link: { color: "#315d5b", fontWeight: "700" } });
