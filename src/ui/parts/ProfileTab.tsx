// "我的" tab — model state, history, storage summary and the 星辇 / STATE story.
import { Ionicons } from "@expo/vector-icons";
import { LinearGradient } from "expo-linear-gradient";
import { StyleSheet, Text, View } from "react-native";
import { PressableScale, type IconName } from "../components.tsx";
import { colors, space, type } from "../theme.ts";

interface Props {
  memoryCount: number;
  corpusCount: number;
  domains: number;
  modelLabel: string;
  modelSub: string;
  threadCount: number;
  onOpenModel: () => void;
  onOpenHistory: () => void;
  onOpenLibrary: () => void;
}

function Row({ icon, tint, bg, title, sub, onPress, last }: { icon: IconName; tint: string; bg: string; title: string; sub?: string; onPress: () => void; last?: boolean }) {
  return (
    <PressableScale onPress={onPress} style={[styles.row, !last && styles.rowDivider]} accessibilityRole="button" accessibilityLabel={title}>
      <View style={[styles.rowIcon, { backgroundColor: bg }]}><Ionicons name={icon} size={18} color={tint} /></View>
      <View style={{ flex: 1 }}>
        <Text style={styles.rowTitle}>{title}</Text>
        {sub ? <Text style={styles.rowSub} numberOfLines={1}>{sub}</Text> : null}
      </View>
      <Ionicons name="chevron-forward" size={17} color="#C4C8D0" />
    </PressableScale>
  );
}

export default function ProfileTab({ memoryCount, corpusCount, domains, modelLabel, modelSub, threadCount, onOpenModel, onOpenHistory, onOpenLibrary }: Props) {
  return (
    <View>
      <LinearGradient colors={[colors.night, colors.night2]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={styles.card}>
        <Text style={styles.cardName}>星辇</Text>
        <Text style={styles.cardTag}>以意驭形</Text>
        <Text style={styles.cardLine}>星辇的初心，是把 Cell 的 State 模型放进手机：用自然语言驾驭生信分析，人人掌上生信。</Text>
        <View style={styles.cardChips}>
          <View style={styles.stateChip}><Text style={styles.stateChipText}>STATE 模型 · 即将接入</Text></View>
          <View style={styles.ghostChip}><Text style={styles.ghostChipText}>眼下先把文献记忆做扎实</Text></View>
        </View>
      </LinearGradient>

      <Text style={styles.group}>功能</Text>
      <View style={styles.groupCard}>
        <Row icon="hardware-chip" tint={colors.white} bg={colors.moss} title="端侧模型" sub={modelLabel + " · " + modelSub} onPress={onOpenModel} />
        <Row icon="time" tint={colors.white} bg={colors.success} title="历史对话" sub={threadCount + " 个对话 · 保存在本机"} onPress={onOpenHistory} />
        <Row icon="library" tint={colors.white} bg={colors.gold} title="文库" sub={corpusCount.toLocaleString("en-US") + " 篇论文 · " + domains + " 个领域 · " + memoryCount + " 条笔记"} onPress={onOpenLibrary} last />
      </View>

      <Text style={styles.group}>关于星辇</Text>
      <View style={styles.aboutCard}>
        <Text style={styles.aboutH}>掌上生信</Text>
        <Text style={styles.aboutP}>星辇把 Cell 的 State 模型装进手机，让每个人都能用自然语言驾驭生信分析。STATE 模型接入之前，先把本地文献记忆做扎实：检索、溯源、离线可用。</Text>
        <View style={styles.aboutDivider} />
        <Text style={styles.aboutMeta}>语料 · bioTriage 摘要与 Aella 生物医学子集（LAION / Inference.net，MIT）。仅用于研究辅助，不构成医疗建议。</Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  card: { borderRadius: 20, padding: space.lg, marginTop: space.sm },
  cardName: { fontSize: 24, lineHeight: 30, fontWeight: "700", color: colors.white },
  cardTag: { fontSize: 14, fontWeight: "500", color: "rgba(255,255,255,0.7)", marginTop: 2 },
  cardLine: { fontSize: 14, lineHeight: 21, color: "rgba(255,255,255,0.86)", marginTop: 12 },
  cardChips: { flexDirection: "row", flexWrap: "wrap", gap: 8, marginTop: 14 },
  stateChip: { height: 26, paddingHorizontal: 10, borderRadius: 13, borderWidth: 1, borderColor: "rgba(240,180,41,0.7)", justifyContent: "center" },
  stateChipText: { fontSize: 12, fontWeight: "700", color: "#F0B429" },
  ghostChip: { height: 26, paddingHorizontal: 10, borderRadius: 13, backgroundColor: "rgba(255,255,255,0.12)", justifyContent: "center" },
  ghostChipText: { fontSize: 12, fontWeight: "500", color: "rgba(255,255,255,0.8)" },

  group: { fontSize: 13, fontWeight: "700", color: colors.ink3, marginTop: space.xxl, marginBottom: 8, marginLeft: 4 },
  groupCard: { backgroundColor: colors.surface, borderRadius: 16, overflow: "hidden" },
  row: { flexDirection: "row", alignItems: "center", gap: 12, paddingHorizontal: 14, paddingVertical: 12, minHeight: 60 },
  rowDivider: { borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.line },
  rowIcon: { width: 32, height: 32, borderRadius: 8, alignItems: "center", justifyContent: "center" },
  rowTitle: { fontSize: 16, lineHeight: 21, fontWeight: "600", color: colors.ink },
  rowSub: { fontSize: 13, lineHeight: 18, color: colors.ink3, marginTop: 1 },

  aboutCard: { backgroundColor: colors.surface, borderRadius: 16, padding: space.lg },
  aboutH: { fontSize: 17, fontWeight: "700", color: colors.ink },
  aboutP: { fontSize: 14, lineHeight: 21, color: colors.ink2, marginTop: 6 },
  aboutDivider: { height: StyleSheet.hairlineWidth, backgroundColor: colors.line, marginVertical: 12 },
  aboutMeta: { fontSize: 12, lineHeight: 18, color: colors.ink3 },
});
