// Empty-thread state: white editorial hero, two hairline library tiles, suggested questions.
import { Ionicons } from "@expo/vector-icons";
import { StyleSheet, Text, View } from "react-native";
import { FadeIn, PressableScale } from "../components.tsx";
import { colors, radius, space, type } from "../theme.ts";

const SUGGESTIONS = ["单细胞去卷积有哪些方法？", "肠道菌群与 IBD 的关联证据", "CRISPR 脱靶效应如何评估", "蛋白质结构预测的最新进展"];

interface Props {
  memoryCount: number;
  memoryLoaded: boolean;
  corpusCount: number;
  onAsk: (q: string) => void;
  onOpenLibrary: (tab: "memory" | "corpus") => void;
}

export default function Welcome({ memoryCount, memoryLoaded, corpusCount, onAsk, onOpenLibrary }: Props) {
  return (
    <View style={styles.wrap}>
      <FadeIn>
        <Text style={styles.heroTitle} accessibilityRole="header">
          掌上生信{"\n"}<Text style={{ color: colors.moss }}>以意驭形</Text>
        </Text>
        <Text style={styles.heroLede}>星辇的初心，是把 Cell 的 State 模型放进手机：用自然语言驾驭生信分析，人人掌上生信。眼下先把文献记忆做扎实——本地检索 {corpusCount.toLocaleString("en-US")} 篇论文，回答附原文出处。</Text>
        <View style={styles.heroMeta}>
          <Ionicons name="phone-portrait-outline" size={13} color={colors.ink3} />
          <Text style={styles.heroMetaText}>本地 · 离线 · 附出处</Text>
        </View>
        <View style={styles.rule} />
      </FadeIn>

      <FadeIn delay={70} style={styles.tiles}>
        <PressableScale
          wrapStyle={styles.tileWrap}
          onPress={() => onOpenLibrary("memory")}
          scaleTo={0.985}
          accessibilityRole="button"
          accessibilityLabel={memoryLoaded ? "我的记忆，" + memoryCount + " 条资料，打开管理" : "我的记忆，正在读取"}
        >
          <View style={styles.tile}>
            <View style={[styles.tileBar, { backgroundColor: colors.moss }]} />
            <View style={styles.tileTop}>
              <Text style={styles.tileLabel}>我的记忆</Text>
              <Ionicons name="add-circle-outline" size={18} color={colors.ink3} />
            </View>
            <Text style={styles.tileNum}>{memoryLoaded ? memoryCount : "–"}</Text>
            <Text style={styles.tileSub}>{memoryCount > 0 ? "条资料 · 仅存本机" : "导入笔记开始"}</Text>
          </View>
        </PressableScale>
        <PressableScale
          wrapStyle={styles.tileWrap}
          onPress={() => onOpenLibrary("corpus")}
          scaleTo={0.985}
          accessibilityRole="button"
          accessibilityLabel={"论文语料库，内置 " + corpusCount + " 篇论文摘要"}
        >
          <View style={styles.tile}>
            <View style={[styles.tileBar, { backgroundColor: colors.indigo }]} />
            <View style={styles.tileTop}>
              <Text style={styles.tileLabel}>论文语料库</Text>
              <Ionicons name="library-outline" size={18} color={colors.ink3} />
            </View>
            <Text style={styles.tileNum}>{corpusCount.toLocaleString("en-US")}</Text>
            <Text style={styles.tileSub}>篇论文摘要 · 内置</Text>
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
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { paddingTop: space.lg },
  heroTitle: { fontSize: 34, lineHeight: 42, fontWeight: "600", letterSpacing: -0.2, color: colors.ink, fontFamily: type.serif.fontFamily },
  heroLede: { fontSize: 15, lineHeight: 23, color: colors.ink2, marginTop: space.md, maxWidth: 520 },
  heroMeta: { flexDirection: "row", alignItems: "center", gap: 6, marginTop: 14 },
  heroMetaText: { fontSize: 13, fontWeight: "600", color: colors.ink2 },
  rule: { height: 1, backgroundColor: colors.line, marginTop: space.lg },

  tiles: { flexDirection: "row", gap: space.md, marginTop: space.lg },
  tileWrap: { flex: 1 },
  tile: { backgroundColor: colors.paper, borderRadius: radius.lg, borderWidth: 1, borderColor: colors.line, padding: space.lg, minHeight: 132 },
  tileBar: { position: "absolute", left: 0, top: 14, bottom: 14, width: 3, borderTopRightRadius: 2, borderBottomRightRadius: 2 },
  tileTop: { flexDirection: "row", justifyContent: "space-between", alignItems: "center" },
  tileLabel: { fontSize: 13, fontWeight: "600", color: colors.ink2 },
  tileNum: { fontSize: 34, lineHeight: 40, fontWeight: "600", color: colors.ink, fontFamily: type.serif.fontFamily, marginTop: space.md },
  tileSub: { fontSize: 12, color: colors.ink3, marginTop: 2 },

  section: { marginTop: space.xxl, marginBottom: space.sm, marginLeft: 2 },
  list: { backgroundColor: colors.paper, borderRadius: radius.lg, borderWidth: 1, borderColor: colors.line, overflow: "hidden" },
  sugg: { flexDirection: "row", alignItems: "center", gap: space.md, paddingHorizontal: space.lg, paddingVertical: 15 },
  suggDivider: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.lineStrong },
  suggText: { flex: 1, fontSize: 15, color: colors.ink, fontWeight: "500" },
});
