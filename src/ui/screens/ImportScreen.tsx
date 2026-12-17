import { Ionicons } from "@expo/vector-icons";
import * as DocumentPicker from "expo-document-picker";
import { File } from "expo-file-system";
import { useState } from "react";
import { ActivityIndicator, Platform, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import type { MemoryDoc } from "../../core/memory.ts";
import { formatImportedAt, parseImportFile } from "../../logic/importParser.ts";
import { saveMemoryDocs } from "../../storage/memoryStore.ts";
import { animateLayout, Banner, FadeIn, PressableScale, ScreenHeader } from "../components.tsx";
import { colors, radius, shadow, space, type } from "../theme.ts";

interface Props {
  docs: MemoryDoc[];
  loaded: boolean;
  onDocsChange: (docs: MemoryDoc[]) => void;
  onOpenQa: () => void;
}

type Tone = "success" | "warn" | "error";
interface Message { tone: Tone; text: string }

const FORMATS: { ext: string; desc: string }[] = [
  { ext: ".txt / .md", desc: "用文件名作为标题，全文作为内容" },
  { ext: ".json", desc: "{title, content} 或它们的数组" },
];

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

function errMsg(e: unknown): string {
  return e instanceof Error ? e.message : String(e);
}

function docIcon(d: MemoryDoc): keyof typeof Ionicons.glyphMap {
  const src = (d.source || d.title || "").toLowerCase();
  if (src.endsWith(".json")) return "code-slash-outline";
  if (src.endsWith(".md")) return "logo-markdown";
  return "document-text-outline";
}

export default function ImportScreen({ docs, loaded, onDocsChange, onOpenQa }: Props) {
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<Message | null>(null);
  const [confirmId, setConfirmId] = useState<string | null>(null);

  const persist = async (next: MemoryDoc[]): Promise<boolean> => {
    animateLayout();
    onDocsChange(next);
    try {
      await saveMemoryDocs(next);
      return true;
    } catch (e) {
      setMessage({ tone: "error", text: "已更新列表，但保存到本机失败：" + errMsg(e) });
      return false;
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
          errors.push(asset.name + "：读取失败（" + errMsg(e) + "）");
        }
      }
      const saved = added.length ? await persist([...docs, ...added]) : true;
      if (!saved) return; // persist() already set the error message
      const bits: string[] = [];
      if (added.length) bits.push("已导入 " + added.length + " 条资料");
      if (skipped) bits.push("跳过 " + skipped + " 条无效条目");
      if (errors.length) bits.push("未导入：" + errors.join("；"));
      const tone: Tone = !added.length ? "error" : errors.length || skipped ? "warn" : "success";
      setMessage({ tone, text: bits.length ? bits.join("；") : "未导入任何内容" });
    } catch (e) {
      setMessage({ tone: "error", text: "选择文件失败：" + errMsg(e) });
    } finally {
      setBusy(false);
    }
  };

  const askRemove = (id: string | null) => {
    animateLayout();
    setConfirmId(id);
  };

  const remove = async (id: string) => {
    setConfirmId(null);
    await persist(docs.filter((d) => d.id !== id));
  };

  return (
    <ScrollView style={styles.scroll} contentContainerStyle={styles.container} showsVerticalScrollIndicator={false}>
      <ScreenHeader title="我的记忆" subtitle="端侧 · 离线 · 只保存在本机" />

      <View style={styles.card}>
        <View style={styles.cardHead}>
          <View style={styles.cardIcon}><Ionicons name="cloud-upload-outline" size={20} color={colors.accent} /></View>
          <View style={{ flex: 1 }}>
            <Text style={styles.cardTitle}>导入笔记</Text>
            <Text style={styles.cardSub}>导入后按约 800 字切分并建立本地检索索引</Text>
          </View>
        </View>
        <View style={styles.formatList}>
          {FORMATS.map((f) => (
            <View key={f.ext} style={styles.formatRow}>
              <View style={styles.formatTag}><Text style={styles.formatTagText}>{f.ext}</Text></View>
              <Text style={styles.formatDesc}>{f.desc}</Text>
            </View>
          ))}
        </View>
        <PressableScale
          style={[styles.primaryBtn, busy && styles.primaryBtnDisabled]}
          onPress={pickAndImport}
          disabled={busy}
          accessibilityRole="button"
          accessibilityLabel={busy ? "正在读取文件" : "选择文件并导入"}
          accessibilityState={{ busy }}
        >
          {busy ? <ActivityIndicator size="small" color="#FFFFFF" /> : <Ionicons name="add-circle-outline" size={19} color="#FFFFFF" />}
          <Text style={styles.primaryBtnText}>{busy ? "正在读取…" : "选择文件并导入"}</Text>
        </PressableScale>
        {message ? (
          <FadeIn key={message.text}>
            <Banner tone={message.tone} text={message.text} style={{ marginTop: space.md }} />
          </FadeIn>
        ) : null}
      </View>

      <View style={styles.listHead}>
        <Text style={styles.listTitle} accessibilityRole="header">
          已导入资料<Text style={styles.listCount}>  {docs.length}</Text>
        </Text>
        {docs.length > 0 ? (
          <Pressable
            onPress={onOpenQa}
            accessibilityRole="button"
            accessibilityLabel="去问答"
            hitSlop={8}
            style={({ pressed }) => [styles.linkBtn, pressed && { opacity: 0.6 }]}
          >
            <Text style={styles.link}>去问答</Text>
            <Ionicons name="arrow-forward" size={14} color={colors.accent} />
          </Pressable>
        ) : null}
      </View>

      {!loaded ? (
        <View style={styles.empty}>
          <ActivityIndicator color={colors.accent} />
          <Text style={styles.emptyText}>正在读取本地资料…</Text>
        </View>
      ) : docs.length === 0 ? (
        <View style={styles.empty}>
          <View style={styles.emptyIcon}><Ionicons name="file-tray-outline" size={28} color={colors.faint} /></View>
          <Text style={styles.emptyTitle}>还没有导入资料</Text>
          <Text style={styles.emptyText}>支持 .txt / .md / .json。</Text>
        </View>
      ) : (
        docs.map((d) => {
          const confirming = confirmId === d.id;
          return (
            <View key={d.id} style={[styles.docCard, confirming && styles.docCardDanger]}>
              <View style={styles.docHead}>
                <View style={styles.docIcon}><Ionicons name={docIcon(d)} size={17} color={colors.accent} /></View>
                <View style={{ flex: 1 }}>
                  <Text style={styles.docTitle} numberOfLines={2}>{d.title}</Text>
                  <Text style={styles.docMeta} numberOfLines={1}>
                    {[d.source, formatImportedAt(d.importedAt), d.content.length + " 字"].filter(Boolean).join(" · ")}
                  </Text>
                </View>
                {!confirming ? (
                  <Pressable
                    onPress={() => askRemove(d.id)}
                    accessibilityRole="button"
                    accessibilityLabel={"删除 " + d.title}
                    hitSlop={8}
                    style={({ pressed }) => [styles.iconBtn, pressed && { backgroundColor: colors.dangerSoft }]}
                  >
                    <Ionicons name="trash-outline" size={17} color={colors.faint} />
                  </Pressable>
                ) : null}
              </View>
              <Text style={styles.docPreview} numberOfLines={2}>{d.content.replace(/\s+/g, " ").trim()}</Text>
              {confirming ? (
                <View style={styles.confirmRow}>
                  <Text style={styles.confirmText}>确定从本机删除这条资料？</Text>
                  <Pressable
                    onPress={() => askRemove(null)}
                    accessibilityRole="button"
                    accessibilityLabel="取消删除"
                    hitSlop={6}
                    style={({ pressed }) => [styles.cancelBtn, pressed && { opacity: 0.6 }]}
                  >
                    <Text style={styles.cancelText}>取消</Text>
                  </Pressable>
                  <Pressable
                    onPress={() => remove(d.id)}
                    accessibilityRole="button"
                    accessibilityLabel={"确认删除 " + d.title}
                    hitSlop={6}
                    style={({ pressed }) => [styles.deleteConfirm, pressed && { opacity: 0.8 }]}
                  >
                    <Text style={styles.deleteConfirmText}>确认删除</Text>
                  </Pressable>
                </View>
              ) : null}
            </View>
          );
        })
      )}

      <View style={styles.footerRow}>
        <Ionicons name="lock-closed-outline" size={12} color={colors.faint} />
        <Text style={styles.footer}>所有资料只保存在本机应用目录，不会上传。</Text>
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  scroll: { flex: 1, backgroundColor: colors.bg },
  container: { padding: 18, paddingBottom: 40 },
  card: { backgroundColor: colors.card, borderRadius: radius.lg, padding: 16, borderWidth: 1, borderColor: colors.border, marginBottom: 24, ...shadow(1) },
  cardHead: { flexDirection: "row", alignItems: "center", gap: 12 },
  cardIcon: { width: 40, height: 40, borderRadius: 13, backgroundColor: colors.accentSoft, alignItems: "center", justifyContent: "center" },
  cardTitle: type.title,
  cardSub: { ...type.small, marginTop: 2 },
  formatList: { marginTop: 14, gap: 8, padding: 12, borderRadius: radius.md, backgroundColor: colors.accentSofter },
  formatRow: { flexDirection: "row", alignItems: "center", gap: 10 },
  formatTag: { paddingHorizontal: 8, paddingVertical: 3, borderRadius: 7, backgroundColor: colors.card, borderWidth: 1, borderColor: colors.border, minWidth: 74, alignItems: "center" },
  formatTagText: { fontSize: 11.5, fontWeight: "700", color: colors.accentDark },
  formatDesc: { flex: 1, fontSize: 12.5, color: colors.muted, lineHeight: 18 },
  primaryBtn: { flexDirection: "row", gap: 8, backgroundColor: colors.accent, borderRadius: radius.md, paddingVertical: 14, alignItems: "center", justifyContent: "center", marginTop: 16 },
  primaryBtnDisabled: { opacity: 0.7 },
  primaryBtnText: { color: "#FFFFFF", fontSize: 15, fontWeight: "700" },
  listHead: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", marginBottom: 10, paddingHorizontal: 2 },
  listTitle: { fontSize: 15, fontWeight: "800", color: colors.text },
  listCount: { fontSize: 14, fontWeight: "700", color: colors.faint },
  linkBtn: { flexDirection: "row", alignItems: "center", gap: 3, paddingVertical: 4, paddingHorizontal: 10, borderRadius: radius.pill, backgroundColor: colors.accentSoft },
  link: { fontSize: 13, color: colors.accent, fontWeight: "700" },
  empty: { alignItems: "center", gap: 6, backgroundColor: colors.card, borderRadius: radius.lg, paddingVertical: 28, paddingHorizontal: 18, borderWidth: 1, borderColor: colors.border, borderStyle: "dashed" },
  emptyIcon: { width: 56, height: 56, borderRadius: 18, backgroundColor: colors.surfaceMuted, alignItems: "center", justifyContent: "center", marginBottom: 6 },
  emptyTitle: { fontSize: 14.5, fontWeight: "700", color: colors.text },
  emptyText: { fontSize: 12.5, color: colors.muted },
  docCard: { backgroundColor: colors.card, borderRadius: radius.md, padding: 14, borderWidth: 1, borderColor: colors.border, marginBottom: 10 },
  docCardDanger: { borderColor: colors.dangerBorder },
  docHead: { flexDirection: "row", alignItems: "flex-start", gap: 10 },
  docIcon: { width: 32, height: 32, borderRadius: 10, backgroundColor: colors.accentSofter, alignItems: "center", justifyContent: "center" },
  docTitle: { fontSize: 14.5, fontWeight: "700", color: colors.text, lineHeight: 20 },
  docMeta: { fontSize: 11, color: colors.faint, marginTop: 2 },
  iconBtn: { width: 32, height: 32, borderRadius: 10, alignItems: "center", justifyContent: "center", marginTop: -2, marginRight: -4 },
  docPreview: { fontSize: 12.5, color: colors.muted, marginTop: 8, lineHeight: 18 },
  confirmRow: { flexDirection: "row", alignItems: "center", gap: 8, marginTop: 12, paddingTop: 12, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.border },
  confirmText: { flex: 1, fontSize: 12.5, color: colors.danger },
  cancelBtn: { paddingHorizontal: 12, paddingVertical: 7, borderRadius: 9, backgroundColor: colors.surfaceMuted },
  cancelText: { fontSize: 13, color: colors.muted, fontWeight: "600" },
  deleteConfirm: { backgroundColor: colors.danger, borderRadius: 9, paddingHorizontal: 12, paddingVertical: 7 },
  deleteConfirmText: { fontSize: 13, color: "#FFFFFF", fontWeight: "700" },
  footerRow: { flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 5, marginTop: 18 },
  footer: { fontSize: 11, color: colors.faint },
});
