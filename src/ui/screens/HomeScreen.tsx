import { Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { APP_NAME, CORPUS_DOC_COUNT, DIFFERENTIATION_NOTE, LLM_PLACEHOLDER } from "../../constants.ts";
import { colors } from "../theme.ts";

interface Props {
  memoryCount: number;
  memoryLoaded: boolean;
  onOpenMemory: () => void;
  onOpenCorpus: () => void;
  onOpenQa: () => void;
}

export default function HomeScreen({ memoryCount, memoryLoaded, onOpenMemory, onOpenCorpus, onOpenQa }: Props) {
  return (
    <ScrollView style={styles.scroll} contentContainerStyle={styles.container}>
      <Text style={styles.title}>{APP_NAME}</Text>
      <Text style={styles.subtitle}>文献记忆 · 端侧离线问答</Text>

      <View style={styles.noteBox}>
        <Text style={styles.noteTitle}>与站点「证据评估助手」的区别</Text>
        <Text style={styles.noteText}>{DIFFERENTIATION_NOTE}</Text>
      </View>

      <Pressable style={styles.entry} onPress={onOpenMemory} accessibilityRole="button">
        <View style={styles.entryHead}>
          <Text style={styles.entryTitle}>我的记忆</Text>
          <Text style={styles.badge}>本地 · 端侧</Text>
        </View>
        <Text style={styles.entryDesc}>
          {memoryLoaded ? "已导入 " + memoryCount + " 条资料 · 只保存在本机" : "正在读取本地资料…"}
        </Text>
        <Text style={styles.entryHint}>导入 .txt / .md / .json，切分后建立本地索引 →</Text>
      </Pressable>

      <Pressable style={styles.entry} onPress={onOpenCorpus} accessibilityRole="button">
        <View style={styles.entryHead}>
          <Text style={styles.entryTitle}>站点语料</Text>
          <Text style={styles.badge}>{CORPUS_DOC_COUNT} 篇 bioTriage 论文</Text>
        </View>
        <Text style={styles.entryDesc}>内置 · 离线 · 不走网络</Text>
        <Text style={styles.entryHint}>检索内置论文摘要并给出引用 →</Text>
      </Pressable>

      <Pressable style={styles.qaRow} onPress={onOpenQa} accessibilityRole="button">
        <Text style={styles.qaRowText}>进入问答（我的记忆 + 站点语料）</Text>
        <Text style={styles.qaRowArrow}>→</Text>
      </Pressable>

      <View style={styles.disabledRow} accessibilityState={{ disabled: true }}>
        <Text style={styles.disabledText}>{LLM_PLACEHOLDER}</Text>
      </View>

      <Text style={styles.footer}>端侧运行 · 无网络请求 · 无遥测 · 仅用于研究辅助，不构成医疗建议</Text>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  scroll: { flex: 1, backgroundColor: colors.bg },
  container: { padding: 20, paddingBottom: 32 },
  title: { fontSize: 28, fontWeight: "700", color: colors.text, marginTop: 8 },
  subtitle: { fontSize: 14, color: colors.muted, marginTop: 4, marginBottom: 18 },
  noteBox: { backgroundColor: colors.amberSoft, borderRadius: 12, padding: 14, borderWidth: 1, borderColor: "#F1D9A6", marginBottom: 16 },
  noteTitle: { fontSize: 13, fontWeight: "700", color: colors.amber, marginBottom: 6 },
  noteText: { fontSize: 13, lineHeight: 20, color: "#5C4300" },
  entry: { backgroundColor: colors.card, borderRadius: 14, padding: 16, borderWidth: 1, borderColor: colors.border, marginBottom: 12 },
  entryHead: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", marginBottom: 8 },
  entryTitle: { fontSize: 19, fontWeight: "700", color: colors.text },
  badge: { fontSize: 12, color: colors.accent, backgroundColor: colors.accentSoft, paddingHorizontal: 8, paddingVertical: 3, borderRadius: 999, overflow: "hidden" },
  entryDesc: { fontSize: 14, color: colors.text, marginBottom: 4 },
  entryHint: { fontSize: 12, color: colors.muted },
  qaRow: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", backgroundColor: colors.accent, borderRadius: 12, paddingHorizontal: 16, paddingVertical: 13, marginTop: 4 },
  qaRowText: { color: "#FFFFFF", fontSize: 14, fontWeight: "600" },
  qaRowArrow: { color: "#FFFFFF", fontSize: 16, fontWeight: "700" },
  disabledRow: { marginTop: 16, borderRadius: 12, paddingHorizontal: 14, paddingVertical: 12, borderWidth: 1, borderStyle: "dashed", borderColor: colors.border, backgroundColor: "#EDF0F3", opacity: 0.7 },
  disabledText: { fontSize: 13, color: colors.muted },
  footer: { fontSize: 11, color: colors.muted, marginTop: 18, textAlign: "center", lineHeight: 17 },
});
