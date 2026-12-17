import { Ionicons } from "@expo/vector-icons";
import * as DocumentPicker from "expo-document-picker";
import { Directory, File, Paths } from "expo-file-system";
import { useEffect, useMemo, useRef, useState } from "react";
import { ActivityIndicator, Keyboard, Linking, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from "react-native";
import { CORPUS_DOC_COUNT } from "../../constants.ts";
import type { MemoryDoc } from "../../core/memory.ts";
import { getCorpusIndex } from "../../data/corpus.ts";
import { llmProvider } from "../../llm/provider";
import { friendlyLlmError, stripThinking } from "../../llm/output.ts";
import { buildLlmMessages, isGgufFile } from "../../llm/prompt.ts";
import { openableUrl, urlHost } from "../../logic/links.ts";
import { answerQuery, buildMemoryIndex, type LocalCitation, type QAResult, type QAScope } from "../../logic/qa.ts";
import { DEFAULT_SETTINGS, loadSettings, saveSettings, type AppSettings } from "../../storage/settings.ts";
import { animateLayout, Banner, FadeIn, PressableScale, ScreenHeader } from "../components.tsx";
import { colors, radius, shadow, space, type } from "../theme.ts";

const SCOPES: { key: QAScope; label: string }[] = [
  { key: "all", label: "全部" },
  { key: "memory", label: "我的记忆" },
  { key: "corpus", label: "站点语料" },
];

const EXAMPLES = ["单细胞去卷积有哪些方法？", "肠道菌群与 IBD", "CRISPR 脱靶"];

type LlmStatus = "idle" | "copying" | "loading" | "ready" | "error";

interface Props {
  docs: MemoryDoc[];
  initialScope: QAScope;
  onGoImport: () => void;
}

function metaLine(c: LocalCitation): string {
  const bits: string[] = [];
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

function citeKey(c: LocalCitation): string {
  return c.origin + ":" + c.id + ":" + c.rank;
}

export default function QAScreen({ docs, initialScope, onGoImport }: Props) {
  const [scope, setScope] = useState<QAScope>(initialScope);
  const [query, setQuery] = useState("");
  const [result, setResult] = useState<QAResult | null>(null);
  const [resultId, setResultId] = useState(0);
  const [expanded, setExpanded] = useState<string | null>(null);
  const [linkError, setLinkError] = useState<string | null>(null);
  const [settings, setSettings] = useState<AppSettings>(DEFAULT_SETTINGS);
  const [llmStatus, setLlmStatus] = useState<LlmStatus>(() => (llmProvider.isLoaded() ? "ready" : "idle"));
  const [llmError, setLlmError] = useState<string | null>(null);
  const [llmNote, setLlmNote] = useState<string | null>(null);
  const [generating, setGenerating] = useState(false);
  const [stopping, setStopping] = useState(false);
  const [stopped, setStopped] = useState(false);
  const [llmAnswer, setLlmAnswer] = useState<string | null>(null);

  const settingsRef = useRef<AppSettings>(DEFAULT_SETTINGS);
  const generatingRef = useRef(false);
  const runIdRef = useRef(0);
  const stoppedRef = useRef(false);

  const supported = llmProvider.isSupported();
  // Chunk + index the user's notes once per docs change, not on every query.
  const memoryIndex = useMemo(() => buildMemoryIndex(docs), [docs]);

  const updateSettings = async (patch: Partial<AppSettings>) => {
    const next = { ...settingsRef.current, ...patch };
    settingsRef.current = next;
    setSettings(next);
    try { await saveSettings(next); } catch { /* keep in-memory value */ }
  };

  /** Load a model; on failure the toggle is switched off so we don't retry a broken file every launch. */
  const loadModel = async (modelPath: string): Promise<boolean> => {
    setLlmStatus("loading");
    setLlmError(null);
    try {
      await llmProvider.load(modelPath);
      setLlmStatus("ready");
      return true;
    } catch (e) {
      setLlmStatus("error");
      setLlmError(friendlyLlmError(e, "load"));
      if (settingsRef.current.llmEnabled) await updateSettings({ llmEnabled: false });
      return false;
    }
  };

  useEffect(() => {
    let alive = true;
    (async () => {
      const s = await loadSettings();
      if (!alive) return;
      settingsRef.current = s;
      setSettings(s);
      if (llmProvider.isLoaded()) {
        setLlmStatus("ready");
      } else if (s.llmEnabled && s.modelPath && llmProvider.isSupported()) {
        await loadModel(s.modelPath);
      }
    })();
    return () => {
      alive = false;
      // Leaving the tab: don't keep burning CPU on an answer nobody will see.
      if (generatingRef.current) void llmProvider.stop();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const pickModel = async () => {
    setLlmError(null);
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
        setLlmStatus("copying");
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
      await updateSettings({ modelPath, modelName: asset.name });
      await loadModel(modelPath);
    } catch (e) {
      setLlmStatus(llmProvider.isLoaded() ? "ready" : "error");
      setLlmError(friendlyLlmError(e, "load"));
    }
  };

  const toggleLlm = async () => {
    const enable = !settingsRef.current.llmEnabled;
    await updateSettings({ llmEnabled: enable });
    if (enable && !llmProvider.isLoaded() && settingsRef.current.modelPath) {
      await loadModel(settingsRef.current.modelPath);
    }
  };

  const unloadModel = async () => {
    await llmProvider.unload();
    setLlmStatus("idle");
    setLlmError(null);
    await updateSettings({ llmEnabled: false });
  };

  const stopGeneration = () => {
    if (!generatingRef.current) return;
    stoppedRef.current = true;
    setStopping(true);
    void llmProvider.stop();
  };

  const run = async (raw?: string) => {
    if (generatingRef.current) return; // one generation at a time
    const q = (raw ?? query).trim();
    if (!q) return;
    if (raw !== undefined) setQuery(raw);
    Keyboard.dismiss();
    const corpusIndex = scope === "memory" ? null : getCorpusIndex();
    const r = answerQuery({ query: q, scope, memoryDocs: docs, corpusIndex, memoryIndex });
    const id = ++runIdRef.current;
    setResult(r);
    setResultId(id);
    setExpanded(null);
    setLinkError(null);
    setLlmAnswer(null);
    setLlmError(null);
    setLlmNote(null);
    setStopped(false);
    if (!(settingsRef.current.llmEnabled && llmProvider.isLoaded() && r.citations.length > 0)) return;

    generatingRef.current = true;
    stoppedRef.current = false;
    setGenerating(true);
    setLlmAnswer("");
    let streamed = "";
    try {
      const msgs = buildLlmMessages(q, r.citations);
      const text = await llmProvider.generate(msgs, (tok) => {
        if (runIdRef.current !== id) return;
        streamed += tok;
        setLlmAnswer(stripThinking(streamed));
      });
      if (runIdRef.current !== id) return;
      const clean = stripThinking(text || streamed).trim();
      if (clean) {
        setLlmAnswer(clean);
        setStopped(stoppedRef.current);
      } else {
        setLlmAnswer(null);
        setLlmNote(stoppedRef.current ? "已停止生成，模型尚未输出内容；下方为抽取式回答。" : "模型没有返回内容，已显示抽取式回答。");
      }
    } catch (e) {
      if (runIdRef.current !== id) return;
      setLlmAnswer(null);
      setLlmError("端侧 LLM 生成失败，已回退抽取式：" + friendlyLlmError(e, "generate"));
    } finally {
      generatingRef.current = false;
      stoppedRef.current = false;
      setGenerating(false);
      setStopping(false);
    }
  };

  const changeScope = (s: QAScope) => {
    if (s === scope) return;
    if (generatingRef.current) stopGeneration();
    runIdRef.current += 1; // drop tokens from any in-flight run
    setScope(s);
    setResult(null);
    setExpanded(null);
    setLlmAnswer(null);
    setLlmNote(null);
  };

  const toggleCite = (key: string) => {
    animateLayout();
    setExpanded((cur) => (cur === key ? null : key));
  };

  const openLink = (key: string, url: string) => {
    setLinkError(null);
    Linking.openURL(url).catch(() => setLinkError(key));
  };

  const canSearch = query.trim().length > 0 && !generating;
  const showLlmAnswer = llmAnswer !== null;
  const modelBusy = llmStatus === "loading" || llmStatus === "copying";
  const llmLocked = modelBusy || generating;
  const memoryEmpty = docs.length === 0;

  const statusInfo: { dot: string; text: string } =
    llmStatus === "ready"
      ? { dot: colors.success, text: "已加载模型：" + (settings.modelName || settings.modelPath || "") }
      : llmStatus === "copying"
        ? { dot: colors.amber, text: "正在复制模型到应用目录…（大文件可能需要几十秒）" }
        : llmStatus === "loading"
          ? { dot: colors.amber, text: "模型加载中…" }
          : llmStatus === "error"
            ? { dot: colors.danger, text: "模型加载失败" }
            : settings.modelPath
              ? { dot: colors.faint, text: "未加载（上次选择：" + (settings.modelName || "模型") + "）" }
              : { dot: colors.faint, text: "未加载模型（需要 .gguf 文件，如 Qwen3-0.6B Q4_K_M）" };

  const answerLabel = generating
    ? stopping ? "正在停止…" : "回答（端侧 LLM 生成中…）"
    : showLlmAnswer
      ? stopped ? "回答（端侧 LLM · 已停止，内容不完整）" : "回答（端侧 LLM · 依据检索片段）"
      : "回答（抽取式）";

  return (
    <ScrollView
      style={styles.scroll}
      contentContainerStyle={styles.container}
      keyboardShouldPersistTaps="handled"
      keyboardDismissMode="on-drag"
      showsVerticalScrollIndicator={false}
    >
      <ScreenHeader title="问答" subtitle="端侧检索 · 抽取式回答（可选端侧 LLM 生成）· 只引用你库里的资料" />

      {/* ---- on-device LLM panel ---- */}
      <View style={styles.llmBox}>
        <View style={styles.llmHead}>
          <View style={styles.llmIcon}><Ionicons name="sparkles" size={14} color={colors.accent} /></View>
          <Text style={styles.llmTitle}>端侧 LLM 生成（实验，可选）</Text>
          {supported && settings.llmEnabled && llmStatus === "ready" ? (
            <View style={styles.onPill}><Text style={styles.onPillText}>已启用</Text></View>
          ) : null}
        </View>
        {!supported ? (
          <Text style={styles.llmText}>当前为 Web 版：端侧 LLM 仅在 iOS / Android 独立 App 构建中可用；本页仍可用抽取式回答。</Text>
        ) : (
          <>
            <View style={styles.statusRow} accessible accessibilityLiveRegion="polite" accessibilityLabel={statusInfo.text}>
              {modelBusy ? <ActivityIndicator size="small" color={colors.amber} /> : <View style={[styles.statusDot, { backgroundColor: statusInfo.dot }]} />}
              <Text style={styles.llmText} numberOfLines={2}>{statusInfo.text}</Text>
            </View>
            <View style={styles.llmRow}>
              <PressableScale
                onPress={pickModel}
                disabled={llmLocked}
                style={[styles.llmBtn, llmLocked && styles.btnDisabled]}
                accessibilityRole="button"
                accessibilityLabel={settings.modelPath ? "更换 GGUF 模型" : "选择 GGUF 模型"}
              >
                <Ionicons name="folder-open-outline" size={15} color={colors.accent} />
                <Text style={styles.llmBtnText}>{settings.modelPath ? "更换模型" : "选择 GGUF 模型"}</Text>
              </PressableScale>
              <PressableScale
                onPress={toggleLlm}
                disabled={llmLocked || !settings.modelPath}
                style={[styles.llmBtn, settings.llmEnabled && styles.llmBtnOn, (llmLocked || !settings.modelPath) && styles.btnDisabled]}
                accessibilityRole="switch"
                accessibilityLabel="端侧生成"
                accessibilityState={{ checked: settings.llmEnabled, disabled: llmLocked || !settings.modelPath }}
              >
                <Ionicons name={settings.llmEnabled ? "pause-circle-outline" : "play-circle-outline"} size={15} color={settings.llmEnabled ? "#FFFFFF" : colors.accent} />
                <Text style={[styles.llmBtnText, settings.llmEnabled && { color: "#FFFFFF" }]}>{settings.llmEnabled ? "关闭端侧生成" : "启用端侧生成"}</Text>
              </PressableScale>
            </View>
            {llmStatus === "ready" ? (
              <Pressable
                onPress={unloadModel}
                disabled={generating}
                accessibilityRole="button"
                accessibilityLabel="卸载模型，释放内存"
                hitSlop={6}
                style={({ pressed }) => [styles.unloadBtn, (pressed || generating) && { opacity: 0.5 }]}
              >
                <Ionicons name="power-outline" size={13} color={colors.muted} />
                <Text style={styles.unloadText}>卸载模型（释放内存）</Text>
              </Pressable>
            ) : null}
            <Text style={styles.llmHint}>开启后：先端侧检索片段，再由端侧 LLM 依据片段生成答案；失败自动回退抽取式。模型只在设备本地运行。</Text>
          </>
        )}
        {llmError ? <Banner tone="error" text={llmError} style={{ marginTop: space.md }} /> : null}
      </View>

      {/* ---- scope + search ---- */}
      <View style={styles.segment} accessibilityRole="tablist">
        {SCOPES.map((s) => {
          const active = scope === s.key;
          return (
            <Pressable
              key={s.key}
              onPress={() => changeScope(s.key)}
              style={({ pressed }) => [styles.segItem, active && styles.segItemActive, pressed && !active && { opacity: 0.6 }]}
              accessibilityRole="tab"
              accessibilityLabel={"检索范围：" + s.label}
              accessibilityState={{ selected: active }}
            >
              <Text style={[styles.segText, active && styles.segTextActive]}>{s.label}</Text>
            </Pressable>
          );
        })}
      </View>
      <Text style={styles.scopeHint}>{scopeHint(scope, docs.length)}</Text>

      <View style={styles.inputRow}>
        <View style={styles.inputWrap}>
          <Ionicons name="search" size={17} color={colors.faint} />
          <TextInput
            style={styles.input}
            value={query}
            onChangeText={setQuery}
            onSubmitEditing={() => run()}
            placeholder="例如：单细胞去卷积有哪些方法？"
            placeholderTextColor={colors.placeholder}
            returnKeyType="search"
            autoCapitalize="none"
            autoCorrect={false}
            accessibilityLabel="输入问题"
          />
          {query.length > 0 ? (
            <Pressable onPress={() => setQuery("")} hitSlop={10} accessibilityRole="button" accessibilityLabel="清空输入">
              <Ionicons name="close-circle" size={17} color={colors.faint} />
            </Pressable>
          ) : null}
        </View>
        {generating ? (
          <PressableScale
            style={[styles.searchBtn, styles.stopBtn]}
            onPress={stopGeneration}
            disabled={stopping}
            accessibilityRole="button"
            accessibilityLabel="停止生成"
          >
            <Ionicons name="stop" size={15} color={colors.danger} />
            <Text style={[styles.searchBtnText, { color: colors.danger }]}>停止</Text>
          </PressableScale>
        ) : (
          <PressableScale
            style={[styles.searchBtn, !canSearch && styles.searchBtnDisabled]}
            onPress={() => run()}
            disabled={!canSearch}
            accessibilityRole="button"
            accessibilityLabel="检索"
          >
            <Text style={styles.searchBtnText}>检索</Text>
          </PressableScale>
        )}
      </View>

      {!result && scope === "memory" && memoryEmpty ? (
        <Banner tone="warn" text="我的记忆还是空的，请先导入本地资料。" action="去导入" onAction={onGoImport} style={styles.gap} />
      ) : null}

      {!result ? (
        <View style={styles.idle}>
          <Text style={styles.idleTitle}>试试这些问题</Text>
          <View style={styles.exampleRow}>
            {EXAMPLES.map((ex) => (
              <PressableScale
                key={ex}
                style={styles.exampleChip}
                onPress={() => run(ex)}
                accessibilityRole="button"
                accessibilityLabel={"示例问题：" + ex}
              >
                <Text style={styles.exampleText}>{ex}</Text>
              </PressableScale>
            ))}
          </View>
        </View>
      ) : (
        <FadeIn key={resultId}>
          {result.notice ? (
            <Banner
              tone="warn"
              text={result.notice}
              action={memoryEmpty ? (scope === "memory" ? "去导入" : "去导入本地资料") : undefined}
              onAction={memoryEmpty ? onGoImport : undefined}
              style={styles.gap}
            />
          ) : null}
          {llmNote ? <Banner tone="info" text={llmNote} style={styles.gap} /> : null}

          <View style={[styles.answerCard, showLlmAnswer && styles.answerCardLlm]} accessibilityLiveRegion="polite">
            <View style={styles.answerHead}>
              {generating ? (
                <ActivityIndicator size="small" color={colors.accent} />
              ) : (
                <Ionicons name={showLlmAnswer ? "sparkles" : "document-text"} size={14} color={stopped ? colors.amber : colors.accent} />
              )}
              <Text style={[styles.answerLabel, stopped && !generating && { color: colors.amber }]}>{answerLabel}</Text>
            </View>
            {showLlmAnswer && llmAnswer === "" ? (
              <Text style={styles.answerPending}>正在依据检索片段生成…</Text>
            ) : (
              <Text style={styles.answerText} selectable>{showLlmAnswer ? llmAnswer : result.text}</Text>
            )}
            {result.citations.length === 0 ? (
              <Text style={styles.emptyHint}>没有命中任何片段。可以换更具体的关键词，或切换检索范围。</Text>
            ) : null}
          </View>

          {result.citations.length > 0 ? (
            <View>
              <Text style={styles.citeHeader}>
                引用（{result.citations.length}）<Text style={styles.citeHeaderHint}> · 点击卡片展开原文</Text>
              </Text>
              {result.citations.map((c) => {
                const key = citeKey(c);
                const open = expanded === key;
                const url = openableUrl(c.url);
                const isMem = c.origin === "memory";
                const meta = metaLine(c);
                return (
                  <Pressable
                    key={key}
                    style={({ pressed }) => [styles.citeCard, open && styles.citeCardOpen, pressed && styles.citeCardPressed]}
                    onPress={() => toggleCite(key)}
                    accessibilityRole="button"
                    accessibilityLabel={"引用 " + c.rank + "：" + c.title}
                    accessibilityHint={open ? "收起原文" : "展开原文"}
                    accessibilityState={{ expanded: open }}
                  >
                    <View style={styles.citeHead}>
                      <View style={[styles.rankBadge, !isMem && { backgroundColor: colors.blue }]}>
                        <Text style={styles.rankText}>{c.rank}</Text>
                      </View>
                      <Text style={styles.citeTitle}>{c.title}</Text>
                    </View>
                    <View style={styles.citeMetaRow}>
                      <View style={[styles.originPill, !isMem && { backgroundColor: colors.blueSoft }]}>
                        <Text style={[styles.originText, !isMem && { color: colors.blue }]}>{isMem ? "我的记忆" : "站点语料"}</Text>
                      </View>
                      {meta ? <Text style={styles.citeMeta} numberOfLines={open ? undefined : 1}>{meta}</Text> : null}
                    </View>
                    <Text style={styles.citeSnippet} numberOfLines={open ? undefined : 3} selectable={open}>
                      {open && c.fullText ? c.fullText : c.snippet}
                    </Text>
                    {c.url ? (
                      <View style={styles.linkBlock}>
                        {url ? (
                          <Pressable
                            onPress={() => openLink(key, url)}
                            accessibilityRole="link"
                            accessibilityLabel={"在浏览器打开原文：" + urlHost(url)}
                            hitSlop={6}
                            style={({ pressed }) => [styles.linkBtn, pressed && { backgroundColor: colors.accentSoft }]}
                          >
                            <Ionicons name="open-outline" size={13} color={colors.accent} />
                            <Text style={styles.linkBtnText} numberOfLines={1}>打开原文 · {urlHost(url)}</Text>
                          </Pressable>
                        ) : null}
                        {open || !url || linkError === key ? <Text style={styles.citeUrl} selectable>{c.url}</Text> : null}
                        {linkError === key ? <Text style={styles.linkErr}>无法打开链接，可长按上方地址复制。</Text> : null}
                      </View>
                    ) : null}
                    <View style={styles.citeToggle}>
                      <Text style={styles.citeToggleText}>{open ? "收起" : "展开原文"}</Text>
                      <Ionicons name={open ? "chevron-up" : "chevron-down"} size={13} color={colors.accent} />
                    </View>
                  </Pressable>
                );
              })}
            </View>
          ) : null}
        </FadeIn>
      )}

      <Text style={styles.footer}>回答由端侧检索片段拼接（抽取式）或由端侧 LLM 基于这些片段生成，不代表完整文献结论。</Text>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  scroll: { flex: 1, backgroundColor: colors.bg },
  container: { padding: 18, paddingBottom: 40 },
  gap: { marginBottom: space.md },
  btnDisabled: { opacity: 0.4 },

  llmBox: { backgroundColor: colors.card, borderRadius: radius.lg, padding: 14, borderWidth: 1, borderColor: colors.border, marginBottom: 18, ...shadow(1) },
  llmHead: { flexDirection: "row", alignItems: "center", gap: 8, marginBottom: 10 },
  llmIcon: { width: 24, height: 24, borderRadius: 8, backgroundColor: colors.accentSoft, alignItems: "center", justifyContent: "center" },
  llmTitle: { flex: 1, fontSize: 13.5, fontWeight: "800", color: colors.text },
  onPill: { paddingHorizontal: 8, paddingVertical: 2, borderRadius: radius.pill, backgroundColor: colors.successSoft },
  onPillText: { fontSize: 11, fontWeight: "700", color: colors.success },
  statusRow: { flexDirection: "row", alignItems: "center", gap: 8, minHeight: 20 },
  statusDot: { width: 8, height: 8, borderRadius: 4 },
  llmText: { flex: 1, fontSize: 12.5, color: colors.text, lineHeight: 19 },
  llmHint: { ...type.caption, color: colors.muted, marginTop: 10 },
  llmRow: { flexDirection: "row", gap: 8, marginTop: 12 },
  llmBtn: { flex: 1, flexDirection: "row", gap: 6, alignItems: "center", justifyContent: "center", paddingVertical: 10, borderRadius: radius.sm, borderWidth: 1, borderColor: colors.accent, backgroundColor: colors.accentSofter },
  llmBtnOn: { backgroundColor: colors.accent },
  llmBtnText: { fontSize: 13, color: colors.accent, fontWeight: "700" },
  unloadBtn: { flexDirection: "row", alignItems: "center", gap: 4, alignSelf: "flex-start", marginTop: 10, paddingVertical: 3 },
  unloadText: { fontSize: 12, color: colors.muted, fontWeight: "600" },

  segment: { flexDirection: "row", padding: 3, borderRadius: radius.md, backgroundColor: colors.surfaceMuted, borderWidth: 1, borderColor: colors.border },
  segItem: { flex: 1, alignItems: "center", paddingVertical: 8, borderRadius: 11 },
  segItemActive: { backgroundColor: colors.card, ...shadow(1) },
  segText: { fontSize: 13, color: colors.muted, fontWeight: "600" },
  segTextActive: { color: colors.accent, fontWeight: "800" },
  scopeHint: { ...type.small, fontSize: 12, marginTop: 8, marginBottom: 12, marginLeft: 2 },

  inputRow: { flexDirection: "row", gap: 8, marginBottom: 16 },
  inputWrap: { flex: 1, flexDirection: "row", alignItems: "center", gap: 8, backgroundColor: colors.card, borderWidth: 1, borderColor: colors.borderStrong, borderRadius: radius.md, paddingHorizontal: 12 },
  input: { flex: 1, paddingVertical: 12, fontSize: 14.5, color: colors.text },
  searchBtn: { flexDirection: "row", gap: 4, alignItems: "center", justifyContent: "center", backgroundColor: colors.accent, borderRadius: radius.md, paddingHorizontal: 18, minHeight: 46 },
  searchBtnDisabled: { opacity: 0.4 },
  stopBtn: { backgroundColor: colors.dangerSoft, borderWidth: 1, borderColor: colors.dangerBorder, paddingHorizontal: 14 },
  searchBtnText: { color: "#FFFFFF", fontSize: 14.5, fontWeight: "700" },

  idle: { alignItems: "center", paddingVertical: 22, paddingHorizontal: 12, borderRadius: radius.lg, borderWidth: 1, borderStyle: "dashed", borderColor: colors.borderStrong, marginBottom: 6 },
  idleTitle: { ...type.overline, marginBottom: 12 },
  exampleRow: { flexDirection: "row", flexWrap: "wrap", justifyContent: "center", gap: 8 },
  exampleChip: { paddingHorizontal: 12, paddingVertical: 7, borderRadius: radius.pill, backgroundColor: colors.card, borderWidth: 1, borderColor: colors.border },
  exampleText: { fontSize: 12.5, color: colors.accentDark, fontWeight: "600" },

  answerCard: { backgroundColor: colors.card, borderRadius: radius.lg, padding: 16, borderWidth: 1, borderColor: colors.border, borderLeftWidth: 3, borderLeftColor: colors.accent, marginBottom: 18, ...shadow(1) },
  answerCardLlm: { backgroundColor: colors.accentSofter },
  answerHead: { flexDirection: "row", alignItems: "center", gap: 6, marginBottom: 8 },
  answerLabel: { fontSize: 12, fontWeight: "800", color: colors.accent, letterSpacing: 0.3 },
  answerText: type.body,
  answerPending: { ...type.body, color: colors.faint },
  emptyHint: { ...type.small, marginTop: 8 },

  citeHeader: { fontSize: 13, fontWeight: "800", color: colors.text, marginBottom: 10, marginLeft: 2 },
  citeHeaderHint: { fontWeight: "500", color: colors.faint, fontSize: 12 },
  citeCard: { backgroundColor: colors.card, borderRadius: radius.md, padding: 14, borderWidth: 1, borderColor: colors.border, marginBottom: 10 },
  citeCardOpen: { borderColor: colors.borderStrong, ...shadow(1) },
  citeCardPressed: { backgroundColor: colors.accentSofter },
  citeHead: { flexDirection: "row", alignItems: "flex-start", gap: 10, marginBottom: 6 },
  rankBadge: { width: 22, height: 22, borderRadius: 7, backgroundColor: colors.accent, alignItems: "center", justifyContent: "center", marginTop: 1 },
  rankText: { fontSize: 12, fontWeight: "800", color: "#FFFFFF" },
  citeTitle: { flex: 1, fontSize: 14, fontWeight: "700", color: colors.text, lineHeight: 20 },
  citeMetaRow: { flexDirection: "row", alignItems: "center", gap: 6, marginBottom: 8, marginLeft: 32 },
  originPill: { paddingHorizontal: 7, paddingVertical: 1.5, borderRadius: 6, backgroundColor: colors.accentSoft },
  originText: { fontSize: 10.5, fontWeight: "700", color: colors.accent },
  citeMeta: { flex: 1, fontSize: 11.5, color: colors.muted },
  citeSnippet: { fontSize: 12.5, color: colors.text, lineHeight: 19.5 },
  linkBlock: { marginTop: 10, gap: 6 },
  linkBtn: { flexDirection: "row", alignItems: "center", gap: 5, alignSelf: "flex-start", maxWidth: "100%", paddingHorizontal: 9, paddingVertical: 5, borderRadius: 8, borderWidth: 1, borderColor: colors.accentSoft, backgroundColor: colors.accentSofter },
  linkBtnText: { flexShrink: 1, fontSize: 12, color: colors.accent, fontWeight: "700" },
  citeUrl: { fontSize: 11, color: colors.muted },
  linkErr: { fontSize: 11.5, color: colors.danger },
  citeToggle: { flexDirection: "row", alignItems: "center", gap: 3, marginTop: 10 },
  citeToggleText: { fontSize: 12, color: colors.accent, fontWeight: "700" },

  footer: { ...type.caption, marginTop: 14, textAlign: "center", lineHeight: 17, paddingHorizontal: 8 },
});
