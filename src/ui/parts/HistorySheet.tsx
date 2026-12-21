// "历史对话" sheet: browse, reopen or delete persisted conversation threads.
import {
  Ionicons } from "@expo/vector-icons";
import { useState } from "react";
import { Pressable,
  StyleSheet,
  View,
} from "react-native";
import { Text } from "../i18n";
import { formatImportedAt } from "../../logic/importParser.ts";
import type { ThreadRecord } from "../../logic/threads.ts";
import { PressableScale, Sheet } from "../components.tsx";
import { colors, radius, space, type, fonts } from "../theme.ts";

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
  const [confirmId, setConfirmId] = useState<string | null>(null);
  return (
    <Sheet visible={visible} onClose={onClose} title="历史对话" subtitle="保存在本机 · 最多保留 30 个对话" icon="time-outline">
      <PressableScale onPress={onNew} style={styles.newBtn} accessibilityRole="button" accessibilityLabel="开始新对话">
        <Ionicons name="add" size={18} color={colors.white} />
        <Text style={styles.newText}>开始新对话</Text>
      </PressableScale>

      <View style={styles.listHead}>
        <Text style={type.overline}>最近 · {threads.length}</Text>
      </View>

      {threads.length === 0 ? (
        <View style={styles.empty}>
          <View style={styles.emptyArt}>
            <Ionicons name="chatbubbles-outline" size={24} color={colors.moss} />
          </View>
          <Text style={type.heading}>还没有历史对话</Text>
          <Text style={[type.small, { textAlign: "center" }]}>提问后会自动保存到本机，{"\n"}随时回到这里继续。</Text>
        </View>
      ) : (
        <View style={styles.list}>
          {threads.map((t, i) => {
            const current = t.id === currentId;
            return (
              <View key={t.id} style={[styles.row, i > 0 && styles.divider, current && styles.rowCurrent]}>
                {current ? <View style={styles.accent} /> : null}
                <Pressable
                  onPress={() => { setConfirmId(null); onOpen(t.id); }}
                  style={({ pressed }) => [styles.rowMain, pressed && { opacity: 0.6 }]}
                  accessibilityRole="button"
                  accessibilityLabel={"打开对话：" + t.title + (current ? "（当前）" : "")}
                >
                  <View style={{ flex: 1 }}>
                    <Text style={styles.title} numberOfLines={1}>{t.title}</Text>
                    <View style={styles.metaRow}>
                      <Text style={styles.meta}>{formatImportedAt(t.updatedAt)}</Text>
                      <Text style={styles.meta}>·</Text>
                      <Text style={styles.meta}>{t.turns.length} 轮</Text>
                      {current ? <Text style={styles.currentTag}>当前</Text> : null}
                    </View>
                  </View>
                </Pressable>
                {confirmId === t.id ? (
                  <Pressable
                    onPress={() => { setConfirmId(null); onDelete(t.id); }}
                    hitSlop={6}
                    style={styles.confirmBtn}
                    accessibilityRole="button"
                    accessibilityLabel={"确认删除对话：" + t.title}
                  >
                    <Text style={styles.confirmText}>确认删除</Text>
                  </Pressable>
                ) : (
                  <Pressable
                    onPress={() => setConfirmId(t.id)}
                    hitSlop={8}
                    style={({ pressed }) => [styles.del, pressed && { backgroundColor: colors.dangerSoft }]}
                    accessibilityRole="button"
                    accessibilityLabel={"删除对话：" + t.title}
                  >
                    {({ pressed }) => <Ionicons name="trash-outline" size={16} color={pressed ? colors.danger : colors.ink3} />}
                  </Pressable>
                )}
              </View>
            );
          })}
        </View>
      )}

      <View style={styles.lock}>
        <Ionicons name="lock-closed" size={11} color={colors.ink3} />
        <Text style={type.caption}>对话只保存在本机，不会上传</Text>
      </View>
    </Sheet>
  );
}

const styles = StyleSheet.create({
  newBtn: { flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 6, backgroundColor: colors.moss, borderRadius: radius.pill, paddingVertical: 14 },
  newText: { color: colors.white, fontSize: 15, fontWeight: "700", fontFamily: fonts.bold },

  listHead: { marginTop: space.xl, marginBottom: space.sm, paddingHorizontal: 2 },

  empty: { alignItems: "center", gap: 6, paddingVertical: space.xxl, paddingHorizontal: space.lg, borderRadius: radius.lg, backgroundColor: colors.paper, borderWidth: 1, borderColor: colors.line },
  emptyArt: { width: 56, height: 56, borderRadius: 28, backgroundColor: colors.mossTint, alignItems: "center", justifyContent: "center", marginBottom: 6 },

  list: { borderRadius: radius.lg, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.paper, overflow: "hidden" },
  row: { flexDirection: "row", alignItems: "center", paddingLeft: 14, paddingRight: 8 },
  rowCurrent: { backgroundColor: colors.mossTint },
  accent: { position: "absolute", left: 0, top: 10, bottom: 10, width: 3, borderTopRightRadius: 2, borderBottomRightRadius: 2, backgroundColor: colors.moss },
  divider: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.lineStrong },
  rowMain: { flex: 1, flexDirection: "row", alignItems: "center", gap: 12, paddingVertical: 13, paddingLeft: 0 },
  rowIcon: { width: 32, height: 32, borderRadius: 10, backgroundColor: colors.mossTint, alignItems: "center", justifyContent: "center" },
  title: { fontSize: 14.5, lineHeight: 20, fontWeight: "700", fontFamily: fonts.bold, color: colors.ink },
  metaRow: { flexDirection: "row", alignItems: "center", gap: 5, marginTop: 2 },
  meta: { fontSize: 12, color: colors.ink3 },
  currentTag: { marginLeft: 3, fontSize: 12, fontWeight: "600", fontFamily: fonts.semi, color: colors.moss, paddingHorizontal: 6, paddingVertical: 1, borderRadius: radius.pill, backgroundColor: colors.mossSoft, overflow: "hidden" },
  confirmBtn: { height: 30, paddingHorizontal: 10, borderRadius: radius.pill, backgroundColor: colors.dangerSoft, justifyContent: "center" },
  confirmText: { fontSize: 12, fontWeight: "700", fontFamily: fonts.bold, color: colors.danger },
  del: { width: 34, height: 34, borderRadius: 17, alignItems: "center", justifyContent: "center", marginLeft: 4 },

  lock: { flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 5, marginTop: space.lg },
});
