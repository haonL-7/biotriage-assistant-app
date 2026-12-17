import { useEffect, useState } from "react";
import * as DocumentPicker from "expo-document-picker";
import { Directory, File, Paths } from "expo-file-system";
import { Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from "react-native";
import { CORPUS_DOC_COUNT } from "../../constants.ts";
import type { MemoryDoc } from "../../core/memory.ts";
import { getCorpusIndex } from "../../data/corpus.ts";
import { llmProvider } from "../../llm/provider";
import { buildLlmMessages, isGgufFile } from "../../llm/prompt.ts";
import { DEFAULT_SETTINGS, loadSettings, saveSettings, type AppSettings } from "../../storage/settings.ts";
import { answerQuery, type LocalCitation, type QAResult, type QAScope } from "../../logic/qa.ts";
import { colors, radius } from "../theme.ts";

const SCOPES: { key: QAScope; label: string }[] = [
  { key: "all", label: "全部" },
  { key: "memory", label: "我的记忆" },
  { key: "corpus", label: "站点语料" },
];

type LlmStatus = "idle" | "loading" | "ready" | "error";

interface Props {
  docs: MemoryDoc[];
  initialScope: QAScope;
  onGoImport: () => void;
}

function metaLine(c: LocalCitation): string {
  const bits: string[] = [c.origin === "memory" ? "我的记忆" : "站点语料"];
  if (c.origin === "corpus" && c.domain) bits.push(c.domain);
  const year = c.year ? " (" + c.year + ")" : "";
  if (c.journal) bits.push(c.journal + year);
  else if (c.year) bits.push(String(c.year));
  if (c.origin === "memory" && c.source && c.source !== c.title) bits.push(c.source);
  return bits.join(" · ");
}

function scopeHint(scope: QAScope, memoryCount: number): string {
  if (scope === "memory") return "检索我的记忆（" + memoryCount + " 条已导入资料）";
  if (scope === "corpus") return "检索站点语料（" + CORPUS_DOC_COUNT + " 篇 bioTriage 论文，内置）";
  return "检索我的记忆（" + memoryCount + " 条）与站点语料（" + CORPUS_DOC_COUNT + " 篇）";
}

function errText(e: unknown): string {
  return String((e as { message?: string } | null)?.message ?? e ?? "未知错误").slice(0, 160);
}

export default function QAScreen({ docs, initialScope, onGoImport }: Props) {
  const [scope, setScope] = useState<QAScope>(initialScope);
  const [query, setQuery] = useState("");
  const [result, setResult] = useState<QAResult | null>(null);
  const [expanded, setExpanded] = useState<string | null>(null);
  const [settings, setSettings] = useState<AppSettings>(DEFAULT_SETTINGS);
  const [llmStatus, setLlmStatus] = useState<LlmStatus>("idle");
  const [llmError, setLlmError] = useState<string | null>(null);
  const [generating, setGenerating] = useState(false);
  const [llmAnswer, setLlmAnswer] = useState<string | null>(null);

  const supported = llmProvider.isSupported();

  useEffect(() => {
    let alive = true;
    (async () => {
      const s = await loadSettings();
      if (!alive) return;
      setSettings(s);
      if (s.llmEnabled && s.modelPath && llmProvider.isSupported()) {
        setLlmStatus("loading");
        try {
          await llmProvider.load(s.modelPath);
          if (alive) setLlmStatus("ready");
        } catch (e) {
          if (alive) { setLlmStatus("error"); setLlmError(errText(e)); }
        }
      }
    })();
    return () => { alive = false; };
  }, []);

  const loadModel = async (modelPath: string) => {
    setLlmStatus("loading");
    setLlmError(null);
    try {
      await llmProvider.load(modelPath);
      setLlmStatus("ready");
    } catch (e) {
      setLlmStatus("error");
      setLlmError(errText(e));
    }
  };

  const pickModel = async () => {
    try {
      const res = await DocumentPicker.getDocumentAsync({ type: "*/*", multiple: false, copyToCacheDirectory: true });
      if (res.canceled || !res.assets || res.assets.length === 0) return;
      const asset = res.assets[0];
      if (!isGgufFile(asset.name)) {
        setLlmError("请选择 .gguf 模型文件（如 Qwen3-0.6B Q4_K_M）");
        return;
      }
      // Persist the GGUF into the app's document dir (picked URIs live in cache and may be evicted).
      let modelPath = asset.uri;
      if (Platform.OS !== "web") {
        try {
          const src = new File(asset.uri);
          const dir = new Directory(Paths.document, "models");
          if (!dir.exists) dir.create({ intermediates: true });
          const dest = new File(dir, asset.name);
          if (src.uri !== dest.uri) await src.copy(dest, { overwrite: true });
          modelPath = dest.uri;
        } catch {
          modelPath = asset.uri;
        }
      }
      const next: AppSettings = { ...settings, modelPath, modelName: asset.name };
      setSettings(next);
      await saveSettings(next);
      await loadModel(modelPath);
    } catch (e) {
      setLlmError(errText(e));
    }
  };

  const toggleLlm = async () => {
    const next: AppSettings = { ...settings, llmEnabled: !settings.llmEnabled };
    setSettings(next);
    await saveSettings(next);
    if (next.llmEnabled && !llmProvider.isLoaded() && settings.modelPath) {
      await loadModel(settings.modelPath);
    }
  };

  const run = async () => {
    const q = query.trim();
    if (!q) return;
    const corpusIndex = scope === "memory" ? null : getCorpusIndex();
    const r = answerQuery({ query: q, scope, memoryDocs: docs, corpusIndex });
    setResult(r);
    setExpanded(null);
    setLlmAnswer(null);
    setLlmError(null);
    if (settings.llmEnabled && llmProvider.isLoaded() && r.citations.length > 0) {
      setGenerating(true);
      setLlmAnswer("");
      try {
        const msgs = buildLlmMessages(q, r.citations);
        const text = await llmProvider.generate(msgs, (tok) => {
          setLlmAnswer((prev) => (prev ?? "") + tok);
        });
        setLlmAnswer(text || "（模型没有返回内容）");
      } catch (e) {
        setLlmAnswer(null);
        setLlmError("端侧 LLM 生成失败，已回退抽取式：" + errText(e));
      } finally {
        setGenerating(false);
      }
    }
  };

  const changeScope = (s: QAScope) => {
    setScope(s);
    setResult(null);
    setExpanded(null);
    setLlmAnswer(null);
  };

  const canSearch = query.trim().length > 0;
  const showLlmAnswer = llmAnswer !== null;

  return (
    <ScrollView style={styles.scroll} contentContainerStyle={styles.container} keyboardShouldPersistTaps="handled">
      <Text style={styles.title}>问答</Text>
      <Text style={styles.subtitle}>端侧检索 · 抽取式回答（可选端侧 LLM 生成）· 只引用你库里的资料</Text>

      <View style={styles.llmBox}>
        <Text style={styles.llmTitle}>端侧 LLM 生成（实验，可选）</Text>
        {!supported ? (
          <Text style={styles.llmText}>当前为 Web 版：端侧 LLM 仅在 iOS / Android 独立 App 构建中可用；本页仍可用抽取式回答。</Text>
        ) : (
          <>
            <Text style={styles.llmText}>
              {llmStatus === "ready"
                ? "已加载模型：" + (settings.modelName || settings.modelPath || "")
                : llmStatus === "loading"
                  ? "模型加载中…"
                  : llmStatus === "error"
                    ? "模型加载失败"
                    : "未加载模型（需要 .gguf 文件，如 Qwen3-0.6B Q4_K_M）"}
            </Text>
            <View style={styles.llmRow}>
              <Pressable onPress={pickModel} style={styles.llmBtn} accessibilityRole="button">
                <Text style={styles.llmBtnText}>选择 GGUF 模型</Text>
              </Pressable>
              <Pressable
                onPress={toggleLlm}
                disabled={llmStatus !== "ready"}
                style={[styles.llmBtn, llmStatus !== "ready" && styles.llmBtnDisabled]}
                accessibilityRole="button"
              >
                <Text style={styles.llmBtnText}>{settings.llmEnabled ? "关闭端侧生成" : "启用端侧生成"}</Text>
              </Pressable>
            </View>
            <Text style={styles.llmHint}>开启后：先端侧检索片段，再由端侧 LLM 依据片段生成答案；失败自动回退抽取式。模型只在设备本地运行。</Text>
          </>
        )}
        {llmError ? <Text style={styles.llmError}>{llmError}</Text> : null}
      </View>

      <View style={styles.scopeRow}>
        {SCOPES.map((s) => {
          const active = scope === s.key;
          return (
            <Pressable
              key={s.key}
              onPress={() => changeScope(s.key)}
              style={[styles.scopePill, active && styles.scopePillActive]}
              accessibilityRole="button"
              accessibilityState={{ selected: active }}
            >
              <Text style={[styles.scopeText, active && styles.scopeTextActive]}>{s.label}</Text>
            </Pressable>
          );
        })}
      </View>
      <Text style={styles.scopeHint}>{scopeHint(scope, docs.length)}</Text>

      <View style={styles.inputRow}>
        <TextInput
          style={styles.input}
          value={query}
          onChangeText={setQuery}
          onSubmitEditing={run}
          placeholder="例如：单细胞去卷积有哪些方法？"
          placeholderTextColor="#8A97A8"
          returnKeyType="search"
          autoCapitalize="none"
          autoCorrect={false}
        />
        <Pressable style={[styles.searchBtn, !canSearch && styles.searchBtnDisabled]} onPress={run} disabled={!canSearch} accessibilityRole="button">
          <Text style={styles.searchBtnText}>检索</Text>
        </Pressable>
      </View>

      {scope === "memory" && docs.length === 0 && (
        <View style={styles.notice}>
          <Text style={styles.noticeText}>我的记忆还是空的，请先导入本地资料。</Text>
          <Pressable onPress={onGoImport} accessibilityRole="button">
            <Text style={styles.link}>去导入 →</Text>
          </Pressable>
        </View>
      )}

      {result && (
        <View>
          {result.notice ? (
            <View style={styles.notice}>
              <Text style={styles.noticeText}>{result.notice}</Text>
              {docs.length === 0 && scope !== "memory" ? (
                <Pressable onPress={onGoImport} accessibilityRole="button">
                  <Text style={styles.link}>去导入本地资料 →</Text>
                </Pressable>
              ) : null}
            </View>
          ) : null}

          <View style={styles.answerCard}>
            <Text style={styles.answerLabel}>
              {generating ? "回答（端侧 LLM 生成中…）" : showLlmAnswer ? "回答（端侧 LLM · 依据检索片段）" : "回答（抽取式）"}
            </Text>
            <Text style={styles.answerText} selectable>{showLlmAnswer ? (llmAnswer ?? "") : result.text}</Text>
            {result.citations.length === 0 ? (
              <Text style={styles.emptyHint}>没有命中任何片段。可以换更具体的关键词，或切换检索范围。</Text>
            ) : null}
          </View>

          {result.citations.length > 0 ? (
            <View>
              <Text style={styles.citeHeader}>引用（{result.citations.length}）· 点击卡片展开原文</Text>
              {result.citations.map((c) => {
                const key = c.origin + ":" + c.id + ":" + c.rank;
                const open = expanded === key;
                return (
                  <Pressable
                    key={key}
                    style={styles.citeCard}
                    onPress={() => setExpanded(open ? null : key)}
                    accessibilityRole="button"
                  >
                    <View style={styles.citeHead}>
                      <View style={styles.rankBadge}>
                        <Text style={styles.rankText}>{c.rank}</Text>
                      </View>
                      <Text style={styles.citeTitle}>{c.title}</Text>
                    </View>
                    <Text style={styles.citeSnippet} numberOfLines={open ? undefined : 3}>
                      {open && c.fullText ? c.fullText : c.snippet}
                    </Text>
                    <Text style={styles.citeMeta}>{metaLine(c)}</Text>
                    {c.url ? (
                      <Text style={styles.citeUrl} selectable numberOfLines={open ? undefined : 1}>{c.url}</Text>
                    ) : null}
                    <Text style={styles.citeToggle}>{open ? "收起 ▴" : "展开原文 ▾"}</Text>
                  </Pressable>
                );
              })}
            </View>
          ) : null}
        </View>
      )}

      <Text style={styles.footer}>回答由端侧检索片段拼接（抽取式）或由端侧 LLM 基于这些片段生成，不代表完整文献结论。</Text>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  scroll: { flex: 1, backgroundColor: colors.bg },
  container: { padding: 18, paddingBottom: 36 },
  title: { fontSize: 26, fontWeight: "800", color: colors.text, marginTop: 6 },
  subtitle: { fontSize: 12.5, color: colors.muted, marginTop: 4, marginBottom: 14 },
  llmBox: { backgroundColor: colors.card, borderRadius: radius.lg, padding: 14, borderWidth: 1, borderColor: colors.border, marginBottom: 14, shadowColor: colors.shadow, shadowOpacity: 0.04, shadowRadius: 8, shadowOffset: { width: 0, height: 2 }, elevation: 1 },
  llmTitle: { fontSize: 13, fontWeight: "800", color: colors.accent, marginBottom: 6, letterSpacing: 0.3 },
  llmText: { fontSize: 12.5, color: colors.text, lineHeight: 19 },
  llmHint: { fontSize: 11.5, color: colors.muted, marginTop: 8, lineHeight: 17 },
  llmRow: { flexDirection: "row", gap: 8, marginTop: 10 },
  llmBtn: { flex: 1, alignItems: "center", paddingVertical: 10, borderRadius: radius.sm, borderWidth: 1, borderColor: colors.accent, backgroundColor: colors.accentSoft },
  llmBtnDisabled: { opacity: 0.4 },
  llmBtnText: { fontSize: 13, color: colors.accent, fontWeight: "700" },
  llmError: { fontSize: 12, color: colors.danger, marginTop: 8, lineHeight: 17 },
  scopeRow: { flexDirection: "row", gap: 8 },
  scopePill: { paddingHorizontal: 16, paddingVertical: 8, borderRadius: 999, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.card },
  scopePillActive: { backgroundColor: colors.accent, borderColor: colors.accent },
  scopeText: { fontSize: 13, color: colors.text, fontWeight: "600" },
  scopeTextActive: { color: "#FFFFFF", fontWeight: "700" },
  scopeHint: { fontSize: 12, color: colors.muted, marginTop: 8, marginBottom: 12 },
  inputRow: { flexDirection: "row", gap: 8, marginBottom: 14 },
  input: { flex: 1, backgroundColor: colors.card, borderWidth: 1, borderColor: colors.border, borderRadius: radius.md, paddingHorizontal: 14, paddingVertical: 12, fontSize: 14, color: colors.text },
  searchBtn: { backgroundColor: colors.accent, borderRadius: radius.md, paddingHorizontal: 18, justifyContent: "center" },
  searchBtnDisabled: { opacity: 0.45 },
  searchBtnText: { color: "#FFFFFF", fontSize: 14, fontWeight: "700" },
  notice: { backgroundColor: colors.amberSoft, borderRadius: radius.md, padding: 12, borderWidth: 1, borderColor: colors.amberBorder, marginBottom: 12 },
  noticeText: { fontSize: 12.5, color: "#5C4300", lineHeight: 19 },
  link: { fontSize: 13, color: colors.accent, fontWeight: "700", marginTop: 6 },
  answerCard: { backgroundColor: colors.card, borderRadius: radius.lg, padding: 16, borderWidth: 1, borderColor: colors.border, marginBottom: 14, shadowColor: colors.shadow, shadowOpacity: 0.04, shadowRadius: 8, shadowOffset: { width: 0, height: 2 }, elevation: 1 },
  answerLabel: { fontSize: 12, fontWeight: "800", color: colors.accent, marginBottom: 8, letterSpacing: 0.3 },
  answerText: { fontSize: 14, lineHeight: 22, color: colors.text },
  emptyHint: { fontSize: 12, color: colors.muted, marginTop: 8, lineHeight: 18 },
  citeHeader: { fontSize: 12.5, fontWeight: "800", color: colors.text, marginBottom: 8 },
  citeCard: { backgroundColor: colors.card, borderRadius: radius.md, padding: 14, borderWidth: 1, borderColor: colors.border, marginBottom: 10 },
  citeHead: { flexDirection: "row", alignItems: "flex-start", gap: 8, marginBottom: 6 },
  rankBadge: { width: 22, height: 22, borderRadius: 11, backgroundColor: colors.accent, alignItems: "center", justifyContent: "center", marginTop: 1 },
  rankText: { fontSize: 12, fontWeight: "800", color: "#FFFFFF" },
  citeTitle: { flex: 1, fontSize: 14, fontWeight: "700", color: colors.text, lineHeight: 20 },
  citeSnippet: { fontSize: 12.5, color: colors.text, lineHeight: 19, marginBottom: 6 },
  citeMeta: { fontSize: 11.5, color: colors.muted, marginBottom: 4 },
  citeUrl: { fontSize: 11, color: colors.accent },
  citeToggle: { fontSize: 12, color: colors.accent, marginTop: 6, fontWeight: "700" },
  footer: { fontSize: 11, color: colors.faint, marginTop: 10, textAlign: "center", lineHeight: 17, paddingHorizontal: 8 },
});
