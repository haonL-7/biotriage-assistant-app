// 问答 tab — empty-thread state: night brand card (星辇 · 以意驭形 · Cell STATE), quick actions, recent threads, suggestion cards.
import { Ionicons } from "@expo/vector-icons";
import { LinearGradient } from "expo-linear-gradient";
import { Image, ScrollView, StyleSheet, Text, View } from "react-native";
import { formatImportedAt } from "../../logic/importParser.ts";
import { FadeIn, PressableScale } from "../components.tsx";
import { colors, radius, space, type } from "../theme.ts";

const SUGGESTIONS: [string, string][] = [
  ["单细胞去卷积", "有哪些方法？"],
  ["肠道菌群与 IBD", "的关联证据"],
  ["CRISPR 脱靶效应", "如何评估"],
  ["蛋白质结构预测", "的最新进展"],
];
const STARS: { top: number; left: number; s: number; o: number }[] = [
  { top: 18, left: 210, s: 2, o: 0.7 }, { top: 44, left: 268, s: 1.5, o: 0.5 }, { top: 30, left: 318, s: 2, o: 0.65 },
  { top: 70, left: 232, s: 1.5, o: 0.45 }, { top: 92, left: 300, s: 1.5, o: 0.55 }, { top: 120, left: 342, s: 2, o: 0.4 },
  { top: 16, left: 128, s: 1.5, o: 0.45 }, { top: 58, left: 170, s: 1, o: 0.4 }, { top: 104, left: 262, s: 1, o: 0.35 },
  { top: 132, left: 288, s: 1.5, o: 0.3 }, { top: 76, left: 352, s: 1, o: 0.35 }, { top: 138, left: 222, s: 1, o: 0.3 },
];

interface Props {
  memoryCount: number;
  memoryLoaded: boolean;
  corpusCount: number;
  modelLabel: string;
  recent?: { id: string; title: string; updatedAt: number }[];
  onOpenThread?: (id: string) => void;
  onAllHistory?: () => void;
  onOpenGalaxy: () => void;
  onOpenLibrary: (tab: "memory" | "corpus") => void;
  onOpenModel: () => void;
  onAsk: (q: string) => void;
}

export default function Welcome({ memoryCount, memoryLoaded, corpusCount, modelLabel, recent, onOpenThread, onAllHistory, onOpenGalaxy, onOpenLibrary, onOpenModel, onAsk }: Props) {
  return (
    <View style={styles.wrap}>
      <FadeIn>
        <LinearGradient colors={[colors.night, colors.night2]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={styles.brandCard}>
          {STARS.map((st, i) => (
            <View key={i} pointerEvents="none" style={{ position: "absolute", top: st.top, left: st.left, width: st.s, height: st.s, borderRadius: st.s, backgroundColor: colors.white, opacity: st.o }} />
          ))}
          <View style={styles.brandHead}>
            <Image source={require("../../../assets/logo-mark.png")} style={styles.logo} resizeMode="contain" accessibilityIgnoresInvertColors />
            <Text style={styles.brandName}>星辇</Text>
            <Text style={styles.brandTag}>以意驭形</Text>
          </View>
          <Text style={styles.brandLine}>把 Cell STATE 装进口袋，人人掌上生信。</Text>
          <View style={styles.brandChips}>
            <View style={styles.stateChip}><Text style={styles.stateChipText}>STATE 模型 · 即将接入</Text></View>
            <View style={styles.ghostChip}><Text style={styles.ghostChipText}>离线 · {corpusCount.toLocaleString("en-US")} 篇</Text></View>
          </View>
        </LinearGradient>
      </FadeIn>

      <FadeIn delay={60} style={styles.quickRow}>
        <PressableScale wrapStyle={styles.quickWrap} onPress={onOpenGalaxy} accessibilityRole="button" accessibilityLabel="星图漫游">
          <View style={styles.quickCard}>
            <View style={[styles.quickIcon, { backgroundColor: "#EFEBFF" }]}><Ionicons name="planet" size={22} color={colors.violet} /></View>
            <Text style={styles.quickTitle}>星图漫游</Text>
            <Text style={styles.quickSub} numberOfLines={1}>3 万篇的星系</Text>
          </View>
        </PressableScale>
        <PressableScale wrapStyle={styles.quickWrap} onPress={() => onOpenLibrary("memory")} accessibilityRole="button" accessibilityLabel="导入笔记">
          <View style={styles.quickCard}>
            <View style={[styles.quickIcon, { backgroundColor: colors.successSoft }]}><Ionicons name="document-text" size={22} color={colors.success} /></View>
            <Text style={styles.quickTitle}>导入笔记</Text>
            <Text style={styles.quickSub} numberOfLines={1}>{memoryLoaded ? memoryCount + " 条" : "读取中…"}</Text>
          </View>
        </PressableScale>
        <PressableScale wrapStyle={styles.quickWrap} onPress={onOpenModel} accessibilityRole="button" accessibilityLabel="端侧模型">
          <View style={styles.quickCard}>
            <View style={[styles.quickIcon, { backgroundColor: colors.mossSoft }]}><Ionicons name="hardware-chip" size={22} color={colors.moss} /></View>
            <Text style={styles.quickTitle}>端侧模型</Text>
            <Text style={styles.quickSub} numberOfLines={1}>{modelLabel}</Text>
          </View>
        </PressableScale>
      </FadeIn>

      {recent && recent.length > 0 ? (
        <FadeIn delay={110}>
          <View style={styles.sectionRow}>
            <Text style={styles.sectionTitle}>最近对话</Text>
            {onAllHistory ? <PressableScale onPress={onAllHistory} accessibilityRole="button" accessibilityLabel="全部历史对话"><Text style={styles.sectionMore}>全部 ›</Text></PressableScale> : null}
          </View>
          <View style={styles.recentCard}>
            {recent.slice(0, 2).map((t, i) => (
              <PressableScale key={t.id} onPress={() => onOpenThread?.(t.id)} style={[styles.recentRow, i > 0 && styles.recentDivider]} accessibilityRole="button" accessibilityLabel={"继续对话：" + t.title}>
                <View style={styles.recentDot}><Ionicons name="chatbubble-ellipses" size={16} color={colors.moss} /></View>
                <View style={{ flex: 1 }}>
                  <Text style={styles.recentTitle} numberOfLines={1}>{t.title}</Text>
                  <Text style={styles.recentMeta}>{formatImportedAt(t.updatedAt)}</Text>
                </View>
                <Ionicons name="chevron-forward" size={16} color="#C4C8D0" />
              </PressableScale>
            ))}
          </View>
        </FadeIn>
      ) : null}

      <FadeIn delay={150}>
        <Text style={[styles.sectionTitle, { marginTop: space.xxl }]}>试试这样问</Text>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.suggRow}>
          {SUGGESTIONS.map(([a, b]) => (
            <PressableScale key={a} onPress={() => onAsk(a + b)} style={styles.suggCard} pressedStyle={{ backgroundColor: colors.mossTint }} accessibilityRole="button" accessibilityLabel={"提问：" + a + b}>
              <Text style={styles.suggA} numberOfLines={2}>{a}</Text>
              <Text style={styles.suggB} numberOfLines={2}>{b}</Text>
            </PressableScale>
          ))}
        </ScrollView>
      </FadeIn>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { paddingTop: space.sm },
  brandCard: { borderRadius: 20, padding: space.lg, minHeight: 176, overflow: "hidden" },
  logo: { width: 30, height: 30, borderRadius: 8, marginRight: 8 },
  brandHead: { flexDirection: "row", alignItems: "center" },
  brandName: { fontSize: 26, lineHeight: 32, fontWeight: "700", color: colors.white },
  brandTag: { marginLeft: 10, fontSize: 15, fontWeight: "500", color: "rgba(255,255,255,0.7)" },
  brandLine: { marginTop: 14, fontSize: 15, lineHeight: 22, color: "rgba(255,255,255,0.86)" },
  brandChips: { flexDirection: "row", gap: 8, marginTop: 16 },
  stateChip: { height: 26, paddingHorizontal: 10, borderRadius: 13, borderWidth: 1, borderColor: "rgba(240,180,41,0.7)", justifyContent: "center" },
  stateChipText: { fontSize: 12, fontWeight: "700", color: "#F0B429" },
  ghostChip: { height: 26, paddingHorizontal: 10, borderRadius: 13, backgroundColor: "rgba(255,255,255,0.12)", justifyContent: "center" },
  ghostChipText: { fontSize: 12, fontWeight: "500", color: "rgba(255,255,255,0.8)" },

  quickRow: { flexDirection: "row", gap: 10, marginTop: space.lg },
  quickWrap: { flex: 1 },
  quickCard: { backgroundColor: colors.surface, borderRadius: 16, padding: 12, gap: 6 },
  quickIcon: { width: 40, height: 40, borderRadius: 12, alignItems: "center", justifyContent: "center", marginBottom: 4 },
  quickTitle: { fontSize: 14, lineHeight: 19, fontWeight: "700", color: colors.ink },
  quickSub: { fontSize: 12, lineHeight: 16, color: colors.ink3 },

  sectionRow: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", marginTop: space.xxl, marginBottom: 8 },
  sectionTitle: { fontSize: 13, fontWeight: "700", color: colors.ink3, marginBottom: 8 },
  sectionMore: { fontSize: 13, fontWeight: "700", color: colors.moss },
  recentCard: { backgroundColor: colors.surface, borderRadius: 16, overflow: "hidden" },
  recentRow: { flexDirection: "row", alignItems: "center", gap: 12, paddingHorizontal: 14, paddingVertical: 12 },
  recentDivider: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.line },
  recentDot: { width: 32, height: 32, borderRadius: 10, backgroundColor: colors.mossSoft, alignItems: "center", justifyContent: "center" },
  recentTitle: { fontSize: 15, lineHeight: 20, fontWeight: "600", color: colors.ink },
  recentMeta: { fontSize: 12, lineHeight: 16, color: colors.ink3, marginTop: 2 },

  suggRow: { gap: 10, paddingRight: 4, paddingBottom: 2 },
  suggCard: { width: 200, minHeight: 64, backgroundColor: colors.surface, borderRadius: 16, paddingHorizontal: 14, paddingVertical: 10, justifyContent: "center" },
  suggA: { fontSize: 14, lineHeight: 19, fontWeight: "700", color: colors.ink },
  suggB: { fontSize: 13, lineHeight: 18, color: colors.ink3 },
});
