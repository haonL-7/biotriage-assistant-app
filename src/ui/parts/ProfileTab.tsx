// "我的" tab — just the three things that matter: model, history, library. Plus a one-line footnote.
import { Ionicons } from "@expo/vector-icons";
import { StyleSheet, Text, View } from "react-native";
import { PressableScale, type IconName } from "../components.tsx";
import { colors, space, fonts } from "../theme.ts";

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
      <View style={styles.groupCard}>
        <Row icon="hardware-chip" tint={colors.white} bg={colors.moss} title="端侧模型" sub={modelLabel + " · " + modelSub} onPress={onOpenModel} />
        <Row icon="time" tint={colors.white} bg={colors.success} title="历史对话" sub={threadCount + " 个对话"} onPress={onOpenHistory} />
        <Row icon="library" tint={colors.white} bg={colors.gold} title="文库" sub={corpusCount.toLocaleString("en-US") + " 篇论文 · " + domains + " 个领域 · " + memoryCount + " 条笔记"} onPress={onOpenLibrary} last />
      </View>
      <Text style={styles.foot}>语料：bioTriage 摘要 + Aella 生物医学子集（LAION / Inference.net，MIT）· 仅供研究辅助，不构成医疗建议</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  groupCard: { backgroundColor: colors.surface, borderRadius: 16, overflow: "hidden", marginTop: space.sm },
  row: { flexDirection: "row", alignItems: "center", gap: 12, paddingHorizontal: 14, paddingVertical: 12, minHeight: 60 },
  rowDivider: { borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.line },
  rowIcon: { width: 32, height: 32, borderRadius: 8, alignItems: "center", justifyContent: "center" },
  rowTitle: { fontSize: 16, lineHeight: 21, fontWeight: "600", fontFamily: fonts.semi, color: colors.ink },
  rowSub: { fontSize: 13, lineHeight: 18, color: colors.ink3, marginTop: 1 },
  foot: { fontSize: 12, lineHeight: 18, color: colors.ink3, marginTop: space.xxl, paddingHorizontal: 4 },
});
