import { useMemo, useState } from "react";
import { Pressable, ScrollView, StyleSheet, Text, View } from "react-native";

export type ReaderChapter = {
  bookTitle: string;
  chapterTitle: string;
  chapterNumber: number;
  body: string;
};

type Props = {
  chapter: ReaderChapter;
  onBack?: () => void;
  onBookmark?: () => void;
  onPrevious?: () => void;
  onNext?: () => void;
  onProgress?: (position: number) => void;
};

/** UI-only starter. Fetch chapter text through an authenticated entitlement-checking API. */
export function ReaderScreen({ chapter, onBack, onBookmark, onPrevious, onNext, onProgress }: Props) {
  const [fontSize, setFontSize] = useState(19);
  const [dark, setDark] = useState(false);
  const [saved, setSaved] = useState(false);
  const palette = useMemo(() => dark ? {
    background: "#111315", panel: "#1b1e21", text: "#e9e6df", muted: "#a8a49c", accent: "#d8ae68", border: "#34383c",
  } : {
    background: "#f5f1e9", panel: "#fffdf8", text: "#292721", muted: "#777268", accent: "#76552a", border: "#e3ded3",
  }, [dark]);
  const styles = useMemo(() => makeStyles(palette), [palette]);

  return (
    <View style={styles.screen}>
      <View style={styles.topBar}>
        {onBack && <Pressable accessibilityRole="button" accessibilityLabel="Back to book" onPress={onBack} style={styles.backButton}><Text style={styles.backText}>‹</Text></Pressable>}
        <View style={styles.titleBlock}>
          <Text style={styles.eyebrow}>NOW READING</Text>
          <Text style={styles.bookTitle} numberOfLines={1}>{chapter.bookTitle}</Text>
        </View>
        <Pressable accessibilityRole="button" accessibilityLabel="Toggle dark mode" style={styles.iconButton} onPress={() => setDark(value => !value)}>
          <Text style={styles.iconText}>{dark ? "☼" : "◐"}</Text>
        </Pressable>
      </View>

      <ScrollView
        style={styles.scroll}
        contentContainerStyle={styles.readingColumn}
        onScroll={event => onProgress?.(Math.round(event.nativeEvent.contentOffset.y))}
        scrollEventThrottle={300}
      >
        <Text style={styles.chapterLabel}>CHAPTER {String(chapter.chapterNumber).padStart(2, "0")}</Text>
        <Text style={styles.chapterTitle}>{chapter.chapterTitle}</Text>
        <View style={styles.rule} />
        <Text selectable style={[styles.body, { fontSize, lineHeight: Math.round(fontSize * 1.72) }]}>{chapter.body}</Text>
        <View style={styles.endMark}><Text style={styles.endMarkText}>• • •</Text></View>
      </ScrollView>

      <View style={styles.toolbar}>
        <View style={styles.fontControls}>
          <Pressable accessibilityRole="button" accessibilityLabel="Decrease text size" style={styles.toolButton} onPress={() => setFontSize(size => Math.max(15, size - 1))}>
            <Text style={styles.toolText}>A−</Text>
          </Pressable>
          <Text style={styles.sizeLabel}>{fontSize}</Text>
          <Pressable accessibilityRole="button" accessibilityLabel="Increase text size" style={styles.toolButton} onPress={() => setFontSize(size => Math.min(30, size + 1))}>
            <Text style={styles.toolText}>A+</Text>
          </Pressable>
        </View>
        <Pressable accessibilityRole="button" accessibilityLabel={saved ? "Remove bookmark" : "Add bookmark"} style={styles.bookmarkButton}
          onPress={() => { setSaved(value => !value); onBookmark?.(); }}>
          <Text style={styles.bookmarkText}>{saved ? "★  Saved" : "☆  Bookmark"}</Text>
        </Pressable>
      </View>
      <View style={styles.navigation}>
        <Pressable accessibilityRole="button" onPress={onPrevious} style={styles.navButton}><Text style={styles.navText}>‹ Previous</Text></Pressable>
        <Pressable accessibilityRole="button" onPress={onNext} style={[styles.navButton, styles.nextButton]}><Text style={styles.nextText}>Next chapter  ›</Text></Pressable>
      </View>
    </View>
  );
}

type Palette = { background: string; panel: string; text: string; muted: string; accent: string; border: string };
function makeStyles(p: Palette) {
  return StyleSheet.create({
    screen: { flex: 1, backgroundColor: p.background },
    topBar: { minHeight: 78, paddingHorizontal: 22, paddingTop: 14, paddingBottom: 12, flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 12, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: p.border },
    backButton: { width: 35, height: 40, justifyContent: "center" }, backText: { color: p.text, fontSize: 30, fontWeight: "300" },
    titleBlock: { flex: 1, paddingRight: 12 }, eyebrow: { color: p.muted, fontSize: 10, fontWeight: "700", letterSpacing: 1.5, marginBottom: 4 },
    bookTitle: { color: p.text, fontSize: 16, fontWeight: "600" }, iconButton: { width: 42, height: 42, alignItems: "center", justifyContent: "center", borderRadius: 21, backgroundColor: p.panel },
    iconText: { fontSize: 21, color: p.text }, scroll: { flex: 1 }, readingColumn: { width: "100%", maxWidth: 680, alignSelf: "center", paddingHorizontal: 26, paddingTop: 38, paddingBottom: 56 },
    chapterLabel: { color: p.accent, fontSize: 11, fontWeight: "700", letterSpacing: 2, textAlign: "center" }, chapterTitle: { color: p.text, fontFamily: "Georgia", fontSize: 29, lineHeight: 37, textAlign: "center", marginTop: 12 },
    rule: { width: 42, height: 2, backgroundColor: p.accent, alignSelf: "center", marginTop: 21, marginBottom: 25, opacity: 0.7 }, body: { color: p.text, fontFamily: "Georgia", textAlign: "left" },
    endMark: { alignItems: "center", paddingTop: 34 }, endMarkText: { color: p.accent, letterSpacing: 7, fontSize: 13 }, toolbar: { minHeight: 60, paddingHorizontal: 20, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: p.border, flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
    fontControls: { flexDirection: "row", alignItems: "center", gap: 6 }, toolButton: { minWidth: 42, minHeight: 40, alignItems: "center", justifyContent: "center" }, toolText: { color: p.text, fontSize: 16, fontWeight: "600" }, sizeLabel: { color: p.muted, fontSize: 12, minWidth: 20, textAlign: "center" },
    bookmarkButton: { paddingHorizontal: 14, paddingVertical: 10, borderRadius: 18, backgroundColor: p.panel }, bookmarkText: { color: p.text, fontSize: 13, fontWeight: "600" }, navigation: { flexDirection: "row", gap: 10, paddingHorizontal: 18, paddingTop: 4, paddingBottom: 12 },
    navButton: { flex: 1, minHeight: 46, justifyContent: "center", alignItems: "center", borderRadius: 10, borderWidth: 1, borderColor: p.border }, nextButton: { borderColor: p.accent, backgroundColor: p.accent }, navText: { color: p.text, fontSize: 14, fontWeight: "600" }, nextText: { color: "#fff", fontSize: 14, fontWeight: "700" },
  });
}
