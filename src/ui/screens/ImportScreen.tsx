import * as DocumentPicker from "expo-document-picker";
import { File } from "expo-file-system";
import { useState } from "react";
import { Platform, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import type { MemoryDoc } from "../../core/memory.ts";
import { formatImportedAt, parseImportFile } from "../../logic/importParser.ts";
import { saveMemoryDocs } from "../../storage/memoryStore.ts";
import { colors, radius } from "../theme.ts";

interface Props {
  docs: MemoryDoc[];
  onDocsChange: (docs: MemoryDoc[]) => void;
  onOpenQa: () => void;
}

function decodeBase64Utf8(b64: string): string {
  const bin = atob(b64);
  const bytes = Uint8Array.from(bin, (ch) => ch.charCodeAt(0));
  return new TextDecoder("utf-8").decode(bytes);
}

async function readAssetText(asset: DocumentPicker.DocumentPickerAsset): Promise<string> {
  if (Platform.OS === "web" && asset.file) return await asset.file.text();
  if (asset.uri.startsWith("data:")) return decodeBase64Utf8(asset.uri.slice(asset.uri.indexOf(",") + 1));
  return await new File(asset.uri).text();
}

export default function ImportScreen({ docs, onDocsChange, onOpenQa }: Props) {
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [confirmId, setConfirmId] = useState<string | null>(null);

  const persist = async (next: MemoryDoc[]) => {
    onDocsChange(next);
    try {
      await saveMemoryDocs(next);
    } catch (e) {
      setMessage("已更新列表，但保存到本机失败：" + (e instanceof Error ? e.message : String(e)));
    }
  };

  const pickAndImport = async () => {
    if (busy) return;
    setBusy(true);
    setMessage(null);
    try {
      const result = await DocumentPicker.getDocumentAsync({
        type: ["text/*", "application/json"],
        multiple: true,
        copyToCacheDirectory: true,
      });
      if (result.canceled) return;
      const added: MemoryDoc[] = [];
      const errors: string[] = [];
      let skipped = 0;
      for (const asset of result.assets) {
        try {
          const text = await readAssetText(asset);
          const parsed = parseImportFile(asset.name, text, { now: Date.now() });
          if (parsed.error) {
            errors.push(asset.name + "：" + parsed.error);
            continue;
          }
          added.push(...parsed.docs);
          skipped += parsed.skipped;
        } catch (e) {
          errors.push(asset.name + "：读取失败（" + (e instanceof Error ? e.message : String(e)) + "）");
        }
      }
      if (added.length) await persist([...docs, ...added]);
      const bits: string[] = [];
      if (added.length) bits.push("已导入 " + added.length + " 条资料");
      if (skipped) bits.push("跳过 " + skipped + " 条无效条目");
      if (errors.length) bits.push("未导入：" + errors.join("；"));
      setMessage(bits.length ? bits.join("；") : "未导入任何内容");
    } catch (e) {
      setMessage("选择文件失败：" + (e instanceof Error ? e.message : String(e)));
    } finally {
      setBusy(false);
    }
  };

  const remove = async (id: string) => {
    await persist(docs.filter((d) => d.id !== id));
    setConfirmId(null);
  };

  return (
    <ScrollView style={styles.scroll} contentContainerStyle={styles.container}>
      <Text style={styles.title}>我的记忆</Text>
      <Text style={styles.subtitle}>端侧 · 离线 · 只保存在本机</Text>

      <View style={styles.card}>
        <Text style={styles.cardTitle}>导入笔记</Text>
        <Text style={styles.cardText}>• .txt / .md：用文件名作为标题，全文作为内容</Text>
        <Text style={styles.cardText}>• .json：{"{title, content}"} 或它们的数组</Text>
        <Text style={styles.cardText}>• 导入后按约 800 字切分并建立本地检索索引</Text>
        <Pressable style={[styles.primaryBtn, busy && styles.primaryBtnDisabled]} onPress={pickAndImport} disabled={busy} accessibilityRole="button">
          <Text style={styles.primaryBtnText}>{busy ? "正在读取…" : "选择文件并导入"}</Text>
        </Pressable>
        {message ? <Text style={styles.message}>{message}</Text> : null}
      </View>

      <View style={styles.listHead}>
        <Text style={styles.listTitle}>已导入资料（{docs.length}）</Text>
        {docs.length > 0 ? (
          <Pressable onPress={onOpenQa} accessibilityRole="button">
            <Text style={styles.link}>去问答 →</Text>
          </Pressable>
        ) : null}
      </View>

      {docs.length === 0 ? (
        <View style={styles.empty}>
          <Text style={styles.emptyText}>还没有导入资料。支持 .txt / .md / .json。</Text>
        </View>
      ) : (
        docs.map((d) => (
          <View key={d.id} style={styles.docCard}>
            <Text style={styles.docTitle}>{d.title}</Text>
            <Text style={styles.docMeta}>
              {[d.source, formatImportedAt(d.importedAt), d.content.length + " 字"].filter(Boolean).join(" · ")}
            </Text>
            <Text style={styles.docPreview} numberOfLines={2}>{d.content.replace(/\s+/g, " ").trim()}</Text>
            <View style={styles.docActions}>
              {confirmId === d.id ? (
                <>
                  <Pressable onPress={() => remove(d.id)} style={styles.deleteConfirm} accessibilityRole="button">
                    <Text style={styles.deleteConfirmText}>确认删除</Text>
                  </Pressable>
                  <Pressable onPress={() => setConfirmId(null)} accessibilityRole="button">
                    <Text style={styles.cancelText}>取消</Text>
                  </Pressable>
                </>
              ) : (
                <Pressable onPress={() => setConfirmId(d.id)} accessibilityRole="button">
                  <Text style={styles.deleteText}>删除</Text>
                </Pressable>
              )}
            </View>
          </View>
        ))
      )}

      <Text style={styles.footer}>所有资料只保存在本机应用目录，不会上传。</Text>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  scroll: { flex: 1, backgroundColor: colors.bg },
  container: { padding: 18, paddingBottom: 36 },
  title: { fontSize: 26, fontWeight: "800", color: colors.text, marginTop: 6 },
  subtitle: { fontSize: 12.5, color: colors.muted, marginTop: 4, marginBottom: 14 },
  card: { backgroundColor: colors.card, borderRadius: radius.lg, padding: 16, borderWidth: 1, borderColor: colors.border, marginBottom: 18, shadowColor: colors.shadow, shadowOpacity: 0.04, shadowRadius: 8, shadowOffset: { width: 0, height: 2 }, elevation: 1 },
  cardTitle: { fontSize: 16, fontWeight: "800", color: colors.text, marginBottom: 8 },
  cardText: { fontSize: 12.5, color: colors.muted, lineHeight: 20 },
  primaryBtn: { backgroundColor: colors.accent, borderRadius: radius.md, paddingVertical: 13, alignItems: "center", marginTop: 14 },
  primaryBtnDisabled: { opacity: 0.6 },
  primaryBtnText: { color: "#FFFFFF", fontSize: 15, fontWeight: "700" },
  message: { fontSize: 12.5, color: colors.text, marginTop: 10, lineHeight: 19 },
  listHead: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", marginBottom: 10 },
  listTitle: { fontSize: 15, fontWeight: "800", color: colors.text },
  link: { fontSize: 13, color: colors.accent, fontWeight: "700" },
  empty: { backgroundColor: colors.card, borderRadius: radius.md, padding: 18, borderWidth: 1, borderColor: colors.border },
  emptyText: { fontSize: 13, color: colors.muted },
  docCard: { backgroundColor: colors.card, borderRadius: radius.md, padding: 14, borderWidth: 1, borderColor: colors.border, marginBottom: 10 },
  docTitle: { fontSize: 15, fontWeight: "700", color: colors.text },
  docMeta: { fontSize: 11, color: colors.muted, marginTop: 3 },
  docPreview: { fontSize: 12, color: colors.muted, marginTop: 6, lineHeight: 18 },
  docActions: { flexDirection: "row", alignItems: "center", marginTop: 10, gap: 14 },
  deleteText: { fontSize: 13, color: colors.danger, fontWeight: "600" },
  deleteConfirm: { backgroundColor: colors.dangerSoft, borderRadius: 8, paddingHorizontal: 10, paddingVertical: 5 },
  deleteConfirmText: { fontSize: 13, color: colors.danger, fontWeight: "700" },
  cancelText: { fontSize: 13, color: colors.muted },
  footer: { fontSize: 11, color: colors.faint, marginTop: 18, textAlign: "center" },
});
