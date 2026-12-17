import { Ionicons } from "@expo/vector-icons";
import { LinearGradient } from "expo-linear-gradient";
import { ScrollView, StyleSheet, Text, View } from "react-native";
import { APP_NAME, CORPUS_DOC_COUNT, DIFFERENTIATION_NOTE, LLM_PLACEHOLDER } from "../../constants.ts";
import { FadeIn, PressableScale } from "../components.tsx";
import { colors, radius, shadow, space, type } from "../theme.ts";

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
  const memoryDesc = memoryLoaded ? "已导入 " + memoryCount + " 条资料 · 只保存在本机" : "正在读取本地资料…";
  return (
    <ScrollView style={styles.scroll} contentContainerStyle={styles.container} showsVerticalScrollIndicator={false}>
      <LinearGradient colors={[colors.accentDeep, colors.accent]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={styles.hero}>
        {/* decorative rings */}
        <View pointerEvents="none" style={[styles.ring, { width: 220, height: 220, right: -70, top: -60 }]} />
        <View pointerEvents="none" style={[styles.ring, { width: 140, height: 140, right: 30, top: 70, opacity: 0.6 }]} />

        <View style={styles.brandRow}>
          <View style={styles.logoDot}><Text style={styles.logoLetter}>B</Text></View>
          <Text style={styles.brandName}>{APP_NAME}</Text>
          <View style={styles.brandChip}><Text style={styles.brandChipText}>v1.0</Text></View>
        </View>
        <Text style={styles.heroTitle} accessibilityRole="header">文献记忆</Text>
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
        <FadeIn delay={40}>
          <View style={styles.noteBox} accessible accessibilityLabel={"与站点「证据评估助手」的区别。" + DIFFERENTIATION_NOTE}>
            <Ionicons name="information-circle" size={18} color={colors.amber} style={{ marginTop: 1 }} />
            <View style={styles.noteBody}>
              <Text style={styles.noteTitle}>与站点「证据评估助手」的区别</Text>
              <Text style={styles.noteText}>{DIFFERENTIATION_NOTE}</Text>
            </View>
          </View>
        </FadeIn>

        <Text style={styles.sectionLabel}>开始使用</Text>

        <FadeIn delay={80}>
          <PressableScale
            style={styles.entry}
            onPress={onOpenMemory}
            accessibilityRole="button"
            accessibilityLabel={"我的记忆，" + memoryDesc}
            accessibilityHint="打开导入与管理页"
          >
            <View style={[styles.entryIcon, { backgroundColor: colors.accentSoft }]}>
              <Ionicons name="journal-outline" size={22} color={colors.accent} />
            </View>
            <View style={styles.entryBody}>
              <View style={styles.entryHead}>
                <Text style={styles.entryTitle}>我的记忆</Text>
                <View style={styles.badge}><Text style={styles.badgeText}>本地 · 端侧</Text></View>
              </View>
              <Text style={styles.entryDesc}>{memoryDesc}</Text>
              <Text style={styles.entryHint}>导入 .txt / .md / .json 建立本地索引</Text>
            </View>
            <Ionicons name="chevron-forward" size={18} color={colors.faint} />
          </PressableScale>
        </FadeIn>

        <FadeIn delay={120}>
          <PressableScale
            style={styles.entry}
            onPress={onOpenCorpus}
            accessibilityRole="button"
            accessibilityLabel={"站点语料，内置 " + CORPUS_DOC_COUNT + " 篇 bioTriage 论文摘要"}
            accessibilityHint="在问答页检索站点语料"
          >
            <View style={[styles.entryIcon, { backgroundColor: colors.blueSoft }]}>
              <Ionicons name="library-outline" size={22} color={colors.blue} />
            </View>
            <View style={styles.entryBody}>
              <View style={styles.entryHead}>
                <Text style={styles.entryTitle}>站点语料</Text>
                <View style={[styles.badge, { backgroundColor: colors.blueSoft }]}>
                  <Text style={[styles.badgeText, { color: colors.blue }]}>{CORPUS_DOC_COUNT} 篇</Text>
                </View>
              </View>
              <Text style={styles.entryDesc}>内置 bioTriage 论文摘要 · 离线可检索</Text>
              <Text style={styles.entryHint}>检索论文摘要并给出引用</Text>
            </View>
            <Ionicons name="chevron-forward" size={18} color={colors.faint} />
          </PressableScale>
        </FadeIn>

        <FadeIn delay={160}>
          <PressableScale onPress={onOpenQa} accessibilityRole="button" accessibilityLabel="进入问答：我的记忆加站点语料，一条检索通道" style={styles.ctaShadow}>
            <LinearGradient colors={[colors.accent, colors.accentDark]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }} style={styles.cta}>
              <View style={styles.ctaIcon}><Ionicons name="search" size={18} color="#FFFFFF" /></View>
              <View style={{ flex: 1 }}>
                <Text style={styles.ctaTitle}>进入问答</Text>
                <Text style={styles.ctaSub}>我的记忆 + 站点语料，一条检索通道</Text>
              </View>
              <View style={styles.ctaArrow}><Ionicons name="arrow-forward" size={18} color={colors.accentDark} /></View>
            </LinearGradient>
          </PressableScale>
        </FadeIn>

        <View style={styles.llmRow} accessible accessibilityLabel={LLM_PLACEHOLDER}>
          <View style={styles.llmIcon}><Ionicons name="sparkles-outline" size={14} color={colors.muted} /></View>
          <Text style={styles.llmText}>{LLM_PLACEHOLDER}</Text>
        </View>

        <Text style={styles.footer}>端侧运行 · 无网络请求 · 无遥测 · 仅用于研究辅助，不构成医疗建议</Text>
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  scroll: { flex: 1, backgroundColor: colors.bg },
  container: { flexGrow: 1, paddingBottom: space.xxl },
  hero: { paddingTop: 14, paddingBottom: 28, paddingHorizontal: 22, borderBottomLeftRadius: 28, borderBottomRightRadius: 28, overflow: "hidden" },
  ring: { position: "absolute", borderRadius: 999, borderWidth: 1, borderColor: "rgba(255,255,255,0.09)", backgroundColor: "rgba(255,255,255,0.03)" },
  brandRow: { flexDirection: "row", alignItems: "center", gap: 8 },
  logoDot: { width: 28, height: 28, borderRadius: 9, backgroundColor: "rgba(255,255,255,0.16)", borderWidth: 1, borderColor: "rgba(255,255,255,0.18)", alignItems: "center", justifyContent: "center" },
  logoLetter: { color: "#fff", fontWeight: "800", fontSize: 14 },
  brandName: { color: "#EAF8F5", fontSize: 13, fontWeight: "700", letterSpacing: 0.3, flex: 1 },
  brandChip: { paddingHorizontal: 8, paddingVertical: 2, borderRadius: radius.pill, backgroundColor: "rgba(255,255,255,0.14)" },
  brandChipText: { color: "#CFEFE8", fontSize: 11, fontWeight: "600" },
  heroTitle: { color: "#FFFFFF", fontSize: 34, fontWeight: "800", marginTop: 22, letterSpacing: 0.5 },
  heroSub: { color: "rgba(233,248,244,0.86)", fontSize: 14, marginTop: 6 },
  chipRow: { flexDirection: "row", flexWrap: "wrap", gap: 8, marginTop: 18 },
  chip: { flexDirection: "row", alignItems: "center", gap: 5, paddingHorizontal: 10, paddingVertical: 5, borderRadius: radius.pill, backgroundColor: "rgba(255,255,255,0.12)", borderWidth: StyleSheet.hairlineWidth, borderColor: "rgba(255,255,255,0.22)" },
  chipText: { color: "#D8F2EC", fontSize: 12, fontWeight: "600" },
  body: { paddingHorizontal: 18, marginTop: 18 },
  noteBox: { flexDirection: "row", gap: 10, backgroundColor: colors.amberSoft, borderRadius: radius.md, padding: 14, borderWidth: 1, borderColor: colors.amberBorder },
  noteBody: { flex: 1 },
  noteTitle: { fontSize: 13, fontWeight: "700", color: colors.amber, marginBottom: 4 },
  noteText: { fontSize: 12.5, lineHeight: 19, color: colors.amberInk },
  sectionLabel: { ...type.overline, marginTop: 24, marginBottom: 10, marginLeft: 2 },
  entry: { flexDirection: "row", alignItems: "center", gap: 14, backgroundColor: colors.card, borderRadius: radius.lg, padding: 16, borderWidth: 1, borderColor: colors.border, marginBottom: 12, ...shadow(1) },
  entryIcon: { width: 48, height: 48, borderRadius: 15, alignItems: "center", justifyContent: "center" },
  entryBody: { flex: 1 },
  entryHead: { flexDirection: "row", alignItems: "center", gap: 8, marginBottom: 4 },
  entryTitle: type.title,
  badge: { paddingHorizontal: 8, paddingVertical: 2, borderRadius: radius.pill, backgroundColor: colors.accentSoft },
  badgeText: { fontSize: 11, color: colors.accent, fontWeight: "700" },
  entryDesc: { fontSize: 13.5, color: colors.text, marginBottom: 2 },
  entryHint: { fontSize: 12, color: colors.muted },
  ctaShadow: { marginTop: 4, borderRadius: radius.lg, ...shadow(2) },
  cta: { flexDirection: "row", alignItems: "center", gap: 12, borderRadius: radius.lg, paddingHorizontal: 16, paddingVertical: 16 },
  ctaIcon: { width: 36, height: 36, borderRadius: 12, backgroundColor: "rgba(255,255,255,0.16)", alignItems: "center", justifyContent: "center" },
  ctaTitle: { color: "#FFFFFF", fontSize: 16, fontWeight: "800" },
  ctaSub: { color: "rgba(235,250,246,0.82)", fontSize: 12, marginTop: 2 },
  ctaArrow: { width: 32, height: 32, borderRadius: 16, backgroundColor: "#E9F7F4", alignItems: "center", justifyContent: "center" },
  llmRow: { flexDirection: "row", alignItems: "center", gap: 9, marginTop: 18, paddingHorizontal: 12, paddingVertical: 11, borderRadius: radius.md, backgroundColor: colors.surfaceMuted, borderWidth: 1, borderColor: colors.border, borderStyle: "dashed" },
  llmIcon: { width: 24, height: 24, borderRadius: 8, backgroundColor: colors.card, alignItems: "center", justifyContent: "center" },
  llmText: { flex: 1, fontSize: 12, color: colors.muted, lineHeight: 17 },
  footer: { ...type.caption, marginTop: 20, textAlign: "center", lineHeight: 17, paddingHorizontal: 12 },
});
