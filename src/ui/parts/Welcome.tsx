// Empty-thread state: biotriage starfield hero, library at a glance, suggested questions, positioning note.
import { Ionicons } from "@expo/vector-icons";
import { LinearGradient } from "expo-linear-gradient";
import { StyleSheet, Text, View } from "react-native";
import { CORPUS_DOC_COUNT, DIFFERENTIATION_NOTE } from "../../constants.ts";
import { FadeIn, PressableScale } from "../components.tsx";
import { colors, radius, shadow, space, type } from "../theme.ts";

const SUGGESTIONS = ["单细胞去卷积有哪些方法？", "肠道菌群与 IBD 的关联证据", "CRISPR 脱靶效应如何评估", "蛋白质结构预测的最新进展"];
const STARS: { top: number; left: number; s: number; o: number }[] = [
  { top: 22, left: 28, s: 2, o: 0.7 }, { top: 46, left: 132, s: 1.5, o: 0.5 }, { top: 64, left: 86, s: 2, o: 0.6 },
  { top: 26, left: 232, s: 1.5, o: 0.55 }, { top: 92, left: 318, s: 2, o: 0.7 }, { top: 40, left: 356, s: 1.5, o: 0.5 },
  { top: 110, left: 168, s: 1.5, o: 0.45 }, { top: 14, left: 300, s: 1.5, o: 0.5 }, { top: 78, left: 246, s: 1, o: 0.5 },
];

interface Props {
  memoryCount: number;
  memoryLoaded: boolean;
  onAsk: (q: string) => void;
  onOpenLibrary: (tab: "memory" | "corpus") => void;
}

export default function Welcome({ memoryCount, memoryLoaded, onAsk, onOpenLibrary }: Props) {
  return (
    <View style={styles.wrap}>
      <FadeIn>
        <LinearGradient colors={["#050e19", "#0b2037", "#112f50", "#1a4971"]} start={{ x: 0, y: 0 }} end={{ x: 0, y: 1 }} style={styles.heroBand}>
          {STARS.map((st, i) => (
            <View key={i} pointerEvents="none" style={{ position: "absolute", top: st.top, left: st.left, width: st.s, height: st.s, borderRadius: st.s, backgroundColor: "#FFFFFF", opacity: st.o }} />
          ))}
          <Text style={styles.eyebrow}>ON-DEVICE · OFFLINE · CITED</Text>
          <Text style={styles.heroTitle} accessibilityRole="header">
            问问你的{"\n"}<Text style={{ color: "#C9A24A" }}>文献记忆</Text>
          </Text>
          <Text style={styles.heroLede}>在手机本地检索你导入的笔记和内置的 bioTriage 论文摘要。每个回答都附上原文出处，不联网、不上传。</Text>
        </LinearGradient>
      </FadeIn>

      <FadeIn delay={70} style={styles.tiles}>
        <PressableScale
          wrapStyle={styles.tileWrap}
          style={styles.tileShadow}
          onPress={() => onOpenLibrary("memory")}
          accessibilityRole="button"
          accessibilityLabel={memoryLoaded ? "我的记忆，" + memoryCount + " 条资料，打开管理" : "我的记忆，正在读取"}
        >
          <LinearGradient colors={[colors.mossDeep, colors.moss]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={styles.tile}>
            <View style={styles.tileTop}>
              <Ionicons name="journal-outline" size={16} color={colors.lime} />
              <Ionicons name="add-circle" size={20} color="rgba(255,255,255,0.7)" />
            </View>
            <Text style={styles.tileNum}>{memoryLoaded ? memoryCount : "–"}</Text>
            <Text style={styles.tileLabel}>我的记忆</Text>
            <Text style={styles.tileSub}>{memoryCount > 0 ? "条资料 · 仅存本机" : "导入笔记开始"}</Text>
          </LinearGradient>
        </PressableScale>
        <PressableScale
          wrapStyle={styles.tileWrap}
          style={styles.tileShadow}
          onPress={() => onOpenLibrary("corpus")}
          accessibilityRole="button"
          accessibilityLabel={"站点语料，内置 " + CORPUS_DOC_COUNT + " 篇 bioTriage 论文摘要"}
        >
          <View style={[styles.tile, styles.tileLight]}>
            <View style={styles.tileTop}>
              <Ionicons name="library" size={16} color={colors.indigo} />
              <Ionicons name="chevron-forward-circle" size={20} color={colors.indigo} />
            </View>
            <Text style={[styles.tileNum, { color: colors.ink }]}>{CORPUS_DOC_COUNT}</Text>
            <Text style={[styles.tileLabel, { color: colors.ink }]}>站点语料</Text>
            <Text style={[styles.tileSub, { color: colors.ink3 }]}>篇论文摘要 · 内置</Text>
          </View>
        </PressableScale>
      </FadeIn>

      <FadeIn delay={140}>
        <Text style={[type.overline, styles.section]}>试着问</Text>
        <View style={styles.list}>
          {SUGGESTIONS.map((s, i) => (
            <PressableScale
              key={s}
              onPress={() => onAsk(s)}
              scaleTo={0.985}
              style={[styles.sugg, i > 0 && styles.suggDivider]}
              pressedStyle={{ backgroundColor: colors.sunken }}
              accessibilityRole="button"
              accessibilityLabel={"提问：" + s}
            >
              <Text style={styles.suggText}>{s}</Text>
              <Ionicons name="arrow-forward" size={16} color={colors.ink3} />
            </PressableScale>
          ))}
        </View>
      </FadeIn>

      <FadeIn delay={200}>
        <View style={styles.note} accessible accessibilityLabel={"关于定位。" + DIFFERENTIATION_NOTE}>
          <Ionicons name="compass-outline" size={16} color={colors.ink2} style={{ marginTop: 1 }} />
          <View style={{ flex: 1 }}>
            <Text style={styles.noteTitle}>这里是「文献记忆」，不是云端证据评估</Text>
            <Text style={styles.noteText}>{DIFFERENTIATION_NOTE}</Text>
          </View>
        </View>
        <Text style={styles.footer}>无网络请求 · 无遥测 · 仅供研究辅助，不构成医疗建议</Text>
      </FadeIn>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { paddingTop: space.md },
  heroBand: { marginHorizontal: -space.xl, borderRadius: radius.xl, paddingHorizontal: space.xl, paddingTop: space.xxl, paddingBottom: space.xxl, overflow: "hidden" },
  eyebrow: { fontSize: 10.5, lineHeight: 14, fontWeight: "700", letterSpacing: 1.6, color: "rgba(255,255,255,0.62)" },
  heroTitle: { fontSize: 34, lineHeight: 42, fontWeight: "600", letterSpacing: -0.2, color: "#FFFFFF", marginTop: space.md, fontFamily: type.serif.fontFamily },
  heroLede: { fontSize: 14, lineHeight: 22, color: "rgba(255,255,255,0.78)", marginTop: space.md, maxWidth: 520 },

  tiles: { flexDirection: "row", gap: space.md, marginTop: space.xxl },
  tileWrap: { flex: 1 },
  tileShadow: { borderRadius: radius.lg, ...shadow(2) },
  tile: { borderRadius: radius.lg, padding: space.lg, minHeight: 148, overflow: "hidden" },
  tileLight: { backgroundColor: colors.indigoSoft, borderWidth: 1, borderColor: "#E7DCC0" },
  tileTop: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", marginBottom: space.lg },
  tileNum: { fontSize: 34, lineHeight: 38, fontWeight: "800", letterSpacing: -1, color: colors.white },
  tileLabel: { fontSize: 15, fontWeight: "800", color: colors.white, marginTop: 4 },
  tileSub: { fontSize: 12, color: "rgba(255,255,255,0.72)", marginTop: 2 },

  section: { marginTop: space.xxl, marginBottom: space.sm, marginLeft: 2 },
  list: { backgroundColor: colors.paper, borderRadius: radius.lg, borderWidth: 1, borderColor: colors.line, overflow: "hidden" },
  sugg: { flexDirection: "row", alignItems: "center", gap: space.md, paddingHorizontal: space.lg, paddingVertical: 15 },
  suggDivider: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.lineStrong },
  suggText: { flex: 1, fontSize: 15, color: colors.ink, fontWeight: "500" },

  note: { flexDirection: "row", gap: 10, marginTop: space.xxl, padding: space.lg, borderRadius: radius.md, backgroundColor: colors.sunken },
  noteTitle: { fontSize: 13.5, fontWeight: "700", color: colors.ink, marginBottom: 4 },
  noteText: { fontSize: 12.5, lineHeight: 19, color: colors.ink2 },
  footer: { ...type.caption, textAlign: "center", marginTop: space.lg },
});
