// 问答 tab — empty thread: short prompt, one-tap suggestions, quick shortcuts, recents.
import {
  Ionicons } from "@expo/vector-icons";
import { StyleSheet,
  View,
} from "react-native";
import { Text } from "../i18n";
import { formatImportedAt } from "../../logic/importParser.ts";
import { FadeIn, PressableScale } from "../components.tsx";
import { colors, space, type, fonts } from "../theme.ts";

const SUGGESTIONS = ["单细胞去卷积有哪些方法？", "肠道菌群与 IBD 的关联证据", "CRISPR 脱靶效应如何评估", "蛋白质结构预测的最新进展"];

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

export default function Welcome({ memoryCount, memoryLoaded, corpusCount, recent, onOpenThread, onAllHistory, onOpenGalaxy, onOpenLibrary, onAsk }: Props) {
  return (
    <View style={styles.wrap}>
      <FadeIn>
        <Text style={styles.title}>问点什么</Text>
        <Text style={styles.sub}>以意驭形 · 本地检索 {corpusCount.toLocaleString("en-US")} 篇论文，回答附出处</Text>
      </FadeIn>

      <FadeIn delay={50} style={styles.quickRow}>
        <PressableScale wrapStyle={styles.quickWrap} onPress={onOpenGalaxy} accessibilityRole="button" accessibilityLabel="打开星图">
          <View style={styles.quickCard}>
            <View style={[styles.quickIcon, { backgroundColor: "#EFEBFF" }]}><Ionicons name="planet" size={20} color={colors.violet} /></View>
            <Text style={styles.quickTitle}>星图</Text>
          </View>
        </PressableScale>
        <PressableScale wrapStyle={styles.quickWrap} onPress={() => onOpenLibrary("memory")} accessibilityRole="button" accessibilityLabel="导入笔记">
          <View style={styles.quickCard}>
            <View style={[styles.quickIcon, { backgroundColor: colors.successSoft }]}><Ionicons name="document-text" size={20} color={colors.success} /></View>
            <Text style={styles.quickTitle}>{memoryLoaded && memoryCount > 0 ? "笔记 " + memoryCount : "导入笔记"}</Text>
          </View>
        </PressableScale>
        <PressableScale wrapStyle={styles.quickWrap} onPress={() => onOpenLibrary("corpus")} accessibilityRole="button" accessibilityLabel="打开论文语料">
          <View style={styles.quickCard}>
            <View style={[styles.quickIcon, { backgroundColor: colors.indigoSoft }]}><Ionicons name="library" size={20} color={colors.gold} /></View>
            <Text style={styles.quickTitle}>论文语料</Text>
          </View>
        </PressableScale>
      </FadeIn>

      <FadeIn delay={100}>
        <Text style={styles.section}>试试</Text>
        <View style={styles.list}>
          {SUGGESTIONS.map((s, i) => (
            <PressableScale key={s} onPress={() => onAsk(s)} style={[styles.sugg, i > 0 && styles.divider]} pressedStyle={{ backgroundColor: colors.mossTint }} accessibilityRole="button" accessibilityLabel={"提问：" + s}>
              <Text style={styles.suggText}>{s}</Text>
              <Ionicons name="arrow-forward" size={16} color={colors.ink3} />
            </PressableScale>
          ))}
        </View>
      </FadeIn>

      {recent && recent.length > 0 ? (
        <FadeIn delay={140}>
          <View style={styles.sectionRow}>
            <Text style={styles.section}>最近</Text>
            {onAllHistory ? <PressableScale onPress={onAllHistory} accessibilityRole="button" accessibilityLabel="全部历史对话"><Text style={styles.more}>全部 ›</Text></PressableScale> : null}
          </View>
          <View style={styles.list}>
            {recent.slice(0, 2).map((t, i) => (
              <PressableScale key={t.id} onPress={() => onOpenThread?.(t.id)} style={[styles.sugg, i > 0 && styles.divider]} pressedStyle={{ backgroundColor: colors.mossTint }} accessibilityRole="button" accessibilityLabel={"继续对话：" + t.title}>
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
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { paddingTop: space.sm },
  title: { ...type.display },
  sub: { fontSize: 14, lineHeight: 20, color: colors.ink3, marginTop: 4 },
  quickRow: { flexDirection: "row", gap: 10, marginTop: space.lg },
  quickWrap: { flex: 1 },
  quickCard: { flexDirection: "row", alignItems: "center", gap: 8, backgroundColor: colors.surface, borderRadius: 14, paddingHorizontal: 10, paddingVertical: 10 },
  quickIcon: { width: 34, height: 34, borderRadius: 10, alignItems: "center", justifyContent: "center" },
  quickTitle: { flex: 1, fontSize: 14, lineHeight: 18, fontWeight: "700", fontFamily: fonts.bold, color: colors.ink },
  sectionRow: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", marginTop: space.xxl },
  section: { fontSize: 13, fontWeight: "700", fontFamily: fonts.bold, color: colors.ink3, marginTop: space.xxl, marginBottom: 8 },
  more: { fontSize: 13, fontWeight: "700", fontFamily: fonts.bold, color: colors.moss, marginTop: space.xxl },
  list: { backgroundColor: colors.surface, borderRadius: 16, overflow: "hidden" },
  sugg: { flexDirection: "row", alignItems: "center", gap: 10, paddingHorizontal: 14, paddingVertical: 14 },
  divider: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.line },
  suggText: { flex: 1, fontSize: 15, lineHeight: 21, fontWeight: "500", fontFamily: fonts.medium, color: colors.ink },
  recentTitle: { fontSize: 15, lineHeight: 20, fontWeight: "600", fontFamily: fonts.semi, color: colors.ink },
  recentMeta: { fontSize: 12, lineHeight: 16, color: colors.ink3, marginTop: 2 },
});
