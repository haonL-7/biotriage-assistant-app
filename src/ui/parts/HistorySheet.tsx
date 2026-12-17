// "历史对话" sheet: browse, reopen or delete persisted conversation threads.
import { Ionicons } from "@expo/vector-icons";
import { Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { formatImportedAt } from "../../logic/importParser.ts";
import type { ThreadRecord } from "../../logic/threads.ts";
import { PressableScale, Sheet, type IconName } from "../components.tsx";
import { colors, radius, space, type } from "../theme.ts";

interface Props {
  visible: boolean;
  onClose: () => void;
  threads: ThreadRecord[];
  currentId: string | null;
  onOpen: (id: string) => void;
  onDelete: (id: string) => void;
  onNew: () => void;
}

export default function HistorySheet({ visible, onClose, threads, currentId, onOpen, onDelete, onNew }: Props) {
  return (
    <Sheet visible={visible} onClose={onClose} title="历史对话" subtitle="保存在本机 · 最多保留 30 个对话" icon="time-outline">
      <PressableScale onPress={onNew} style={styles.newBtn} accessibilityRole="button" accessibilityLabel="开始新对话">
        <Ionicons name="add" size={16} color={colors.white} />
        <Text style={styles.newText}>开始新对话</Text>
      </PressableScale>
      {threads.length === 0 ? (
        <View style={styles.empty}>
          <Ionicons name="time-outline" size={22} color={colors.ink3} />
          <Text style={[type.small, { textAlign: "center" }]}>还没有历史对话。提问后会自动保存到本机。</Text>
        </View>
      ) : (
        <ScrollView style={{ maxHeight: 420 }} showsVerticalScrollIndicator={false}>
          <View style={styles.list}>
            {threads.map((t, i) => (
              <View key={t.id} style={[styles.row, i > 0 && styles.divider]}>
                <Pressable onPress={() => onOpen(t.id)} style={styles.rowMain} accessibilityRole="button" accessibilityLabel={"打开对话：" + t.title}>
                  <View style={styles.rowText}>
                    <Text style={styles.title} numberOfLines={1}>{t.title}</Text>
                    <Text style={type.caption}>{formatImportedAt(t.updatedAt)} · {t.turns.length} 轮{t.id === currentId ? " · 当前" : ""}</Text>
                  </View>
                </Pressable>
                <Pressable onPress={() => onDelete(t.id)} hitSlop={8} style={({ pressed }) => [styles.del, pressed && { backgroundColor: colors.dangerSoft }]} accessibilityRole="button" accessibilityLabel={"删除对话：" + t.title}>
                  <Ionicons name="trash-outline" size={16} color={colors.ink3} />
                </Pressable>
              </View>
            ))}
          </View>
        </ScrollView>
      )}
    </Sheet>
  );
}

const styles = StyleSheet.create({
  newBtn: { flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 6, backgroundColor: colors.moss, borderRadius: radius.md, paddingVertical: 12 },
  newText: { color: colors.white, fontSize: 14, fontWeight: "700" },
  empty: { alignItems: "center", gap: 8, paddingVertical: space.xxl },
  list: { marginTop: space.md, borderRadius: radius.lg, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.paper, overflow: "hidden" },
  row: { flexDirection: "row", alignItems: "center", paddingHorizontal: space.lg },
  divider: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.line },
  rowMain: { flex: 1, paddingVertical: 12 },
  rowText: { flex: 1 },
  title: { fontSize: 14.5, fontWeight: "600", color: colors.ink, marginBottom: 2 },
  del: { padding: 8, borderRadius: 8 },
});
