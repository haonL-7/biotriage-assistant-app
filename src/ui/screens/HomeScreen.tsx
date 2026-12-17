import { Ionicons } from "@expo/vector-icons";
import { LinearGradient } from "expo-linear-gradient";
import { Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { APP_NAME, CORPUS_DOC_COUNT, DIFFERENTIATION_NOTE, LLM_PLACEHOLDER } from "../../constants.ts";
import { colors, radius } from "../theme.ts";

interface Props {
  memoryCount: number;
  memoryLoaded: boolean;
  onOpenMemory: () => void;
  onOpenCorpus: () => void;
  onOpenQa: () => void;
}

const CHIPS: { icon: keyof typeof Ionicons.glyphMap; label: string }[] = [
  { icon: "cloud-offline-outline", label: "离线运行" },
  { icon: "shield-checkmark-outline", label: "无遥测" },
  { icon: "link-outline", label: "引用可查" },
];

export default function HomeScreen({ memoryCount, memoryLoaded, onOpenMemory, onOpenCorpus, onOpenQa }: Props) {
  return (
    <ScrollView style={styles.scroll} contentContainerStyle={styles.container}>
      <LinearGradient colors={["#083E36", "#0E7C6B"]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={styles.hero}>
        <View style={styles.brandRow}>
          <View style={styles.logoDot}><Text style={styles.logoLetter}>B</Text></View>
          <Text style={styles.brandName}>{APP_NAME}</Text>
          <View style={styles.brandChip}><Text style={styles.brandChipText}>v1.0</Text></View>
        </View>
        <Text style={styles.heroTitle}>文献记忆</Text>
        <Text style={styles.heroSub}>端侧离线问答 · 只引用你的资料</Text>
        <View style={styles.chipRow}>
          {CHIPS.map((c) => (
            <View key={c.label} style={styles.chip}>
              <Ionicons name={c.icon} size={12} color="#D8F2EC" />
              <Text style={styles.chipText}>{c.label}</Text>
            </View>
          ))}
        </View>
      </LinearGradient>

      <View style={styles.body}>
        <View style={styles.noteBox}>
          <View style={styles.noteIcon}><Ionicons name="information-circle-outline" size={18} color={colors.amber} /></View>
          <View style={styles.noteBody}>
            <Text style={styles.noteTitle}>与站点「证据评估助手」的区别</Text>
            <Text style={styles.noteText}>{DIFFERENTIATION_NOTE}</Text>
          </View>
        </View>

        <Text style={styles.sectionLabel}>开始使用</Text>

        <Pressable style={({ pressed }) => [styles.entry, pressed && styles.entryPressed]} onPress={onOpenMemory} accessibilityRole="button">
          <View style={[styles.entryIcon, { backgroundColor: colors.accentSoft }]}>
            <Ionicons name="journal-outline" size={22} color={colors.accent} />
          </View>
          <View style={styles.entryBody}>
            <View style={styles.entryHead}>
              <Text style={styles.entryTitle}>我的记忆</Text>
              <View style={styles.badge}><Text style={styles.badgeText}>本地 · 端侧</Text></View>
            </View>
            <Text style={styles.entryDesc}>{memoryLoaded ? "已导入 " + memoryCount + " 条资料 · 只保存在本机" : "正在读取本地资料…"}</Text>
            <Text style={styles.entryHint}>导入 .txt / .md / .json 建立本地索引</Text>
          </View>
          <Ionicons name="chevron-forward" size={18} color={colors.faint} />
        </Pressable>

        <Pressable style={({ pressed }) => [styles.entry, pressed && styles.entryPressed]} onPress={onOpenCorpus} accessibilityRole="button">
          <View style={[styles.entryIcon, { backgroundColor: "#EAF1FB" }]}>
            <Ionicons name="library-outline" size={22} color="#2F5FA8" />
          </View>
          <View style={styles.entryBody}>
            <View style={styles.entryHead}>
              <Text style={styles.entryTitle}>站点语料</Text>
              <View style={[styles.badge, { backgroundColor: "#EAF1FB" }]}><Text style={[styles.badgeText, { color: "#2F5FA8" }]}>{CORPUS_DOC_COUNT} 篇</Text></View>
            </View>
            <Text style={styles.entryDesc}>内置 bioTriage 论文摘要 · 离线可检索</Text>
            <Text style={styles.entryHint}>检索论文摘要并给出引用</Text>
          </View>
          <Ionicons name="chevron-forward" size={18} color={colors.faint} />
        </Pressable>

        <Pressable onPress={onOpenQa} accessibilityRole="button">
          <LinearGradient colors={["#0E7C6B", "#0A5A4E"]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }} style={styles.cta}>
            <View style={{ flex: 1 }}>
              <Text style={styles.ctaTitle}>进入问答</Text>
              <Text style={styles.ctaSub}>我的记忆 + 站点语料，一条检索通道</Text>
            </View>
            <View style={styles.ctaArrow}><Ionicons name="arrow-forward" size={18} color="#0A5A4E" /></View>
          </LinearGradient>
        </Pressable>

        <View style={styles.disabledRow} accessibilityState={{ disabled: true }}>
          <Ionicons name="sparkles-outline" size={14} color={colors.muted} />
          <Text style={styles.disabledText}>{LLM_PLACEHOLDER}</Text>
        </View>

        <Text style={styles.footer}>端侧运行 · 无网络请求 · 无遥测 · 仅用于研究辅助，不构成医疗建议</Text>
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  scroll: { flex: 1, backgroundColor: colors.bg },
  container: { flexGrow: 1, paddingBottom: 24 },
  hero: { paddingTop: 18, paddingBottom: 26, paddingHorizontal: 20, borderBottomLeftRadius: 28, borderBottomRightRadius: 28 },
  brandRow: { flexDirection: "row", alignItems: "center", gap: 8 },
  logoDot: { width: 26, height: 26, borderRadius: 9, backgroundColor: "rgba(255,255,255,0.16)", alignItems: "center", justifyContent: "center" },
  logoLetter: { color: "#fff", fontWeight: "800", fontSize: 14 },
  brandName: { color: "#EAF8F5", fontSize: 13, fontWeight: "700", letterSpacing: 0.3, flex: 1 },
  brandChip: { paddingHorizontal: 8, paddingVertical: 2, borderRadius: 999, backgroundColor: "rgba(255,255,255,0.14)" },
  brandChipText: { color: "#CFEFE8", fontSize: 11, fontWeight: "600" },
  heroTitle: { color: "#FFFFFF", fontSize: 34, fontWeight: "800", marginTop: 20, letterSpacing: 0.5 },
  heroSub: { color: "rgba(233,248,244,0.86)", fontSize: 14, marginTop: 6 },
  chipRow: { flexDirection: "row", gap: 8, marginTop: 16 },
  chip: { flexDirection: "row", alignItems: "center", gap: 5, paddingHorizontal: 10, paddingVertical: 5, borderRadius: 999, backgroundColor: "rgba(255,255,255,0.12)" },
  chipText: { color: "#D8F2EC", fontSize: 12, fontWeight: "600" },
  body: { paddingHorizontal: 18, marginTop: 16 },
  noteBox: { flexDirection: "row", gap: 10, backgroundColor: colors.amberSoft, borderRadius: radius.md, padding: 13, borderWidth: 1, borderColor: colors.amberBorder },
  noteIcon: { marginTop: 1 },
  noteBody: { flex: 1 },
  noteTitle: { fontSize: 13, fontWeight: "700", color: colors.amber, marginBottom: 4 },
  noteText: { fontSize: 12.5, lineHeight: 19, color: "#5C4300" },
  sectionLabel: { fontSize: 12, fontWeight: "700", color: colors.faint, letterSpacing: 1.2, marginTop: 20, marginBottom: 10 },
  entry: { flexDirection: "row", alignItems: "center", gap: 12, backgroundColor: colors.card, borderRadius: radius.lg, padding: 14, borderWidth: 1, borderColor: colors.border, marginBottom: 10, shadowColor: colors.shadow, shadowOpacity: 0.05, shadowRadius: 10, shadowOffset: { width: 0, height: 4 }, elevation: 1 },
  entryPressed: { opacity: 0.88, transform: [{ scale: 0.995 }] },
  entryIcon: { width: 46, height: 46, borderRadius: 14, alignItems: "center", justifyContent: "center" },
  entryBody: { flex: 1 },
  entryHead: { flexDirection: "row", alignItems: "center", gap: 8, marginBottom: 3 },
  entryTitle: { fontSize: 17, fontWeight: "800", color: colors.text },
  badge: { paddingHorizontal: 8, paddingVertical: 2, borderRadius: 999, backgroundColor: colors.accentSoft },
  badgeText: { fontSize: 11, color: colors.accent, fontWeight: "700" },
  entryDesc: { fontSize: 13.5, color: colors.text, marginBottom: 2 },
  entryHint: { fontSize: 12, color: colors.muted },
  cta: { flexDirection: "row", alignItems: "center", borderRadius: radius.lg, paddingHorizontal: 18, paddingVertical: 15, marginTop: 6, shadowColor: colors.accentDark, shadowOpacity: 0.25, shadowRadius: 12, shadowOffset: { width: 0, height: 6 }, elevation: 3 },
  ctaTitle: { color: "#FFFFFF", fontSize: 16, fontWeight: "800" },
  ctaSub: { color: "rgba(235,250,246,0.8)", fontSize: 12, marginTop: 2 },
  ctaArrow: { width: 32, height: 32, borderRadius: 16, backgroundColor: "#E9F7F4", alignItems: "center", justifyContent: "center" },
  disabledRow: { flexDirection: "row", alignItems: "center", gap: 7, marginTop: 16, paddingHorizontal: 12, paddingVertical: 10, borderRadius: radius.sm, backgroundColor: "#EDF2F1" },
  disabledText: { flex: 1, fontSize: 12, color: colors.muted, lineHeight: 17 },
  footer: { fontSize: 11, color: colors.faint, marginTop: 18, textAlign: "center", lineHeight: 17, paddingHorizontal: 12 },
});
