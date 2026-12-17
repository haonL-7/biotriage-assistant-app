// The whole app on one screen: a conversation thread over your library, a docked composer,
// and two bottom sheets (资料库 / 端侧模型) for everything that isn't asking.
import { Ionicons } from "@expo/vector-icons";
import { LinearGradient } from "expo-linear-gradient";
import { StatusBar } from "expo-status-bar";
import { useCallback, useEffect, useMemo, useRef, useState, type ComponentRef } from "react";
import {
  Image,
  Keyboard,
  LayoutAnimation,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
  type NativeScrollEvent,
  type NativeSyntheticEvent,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { APP_NAME, CORPUS_DOC_COUNT } from "../constants.ts";
import { getCorpusIndex } from "../data/corpus.ts";
import { llmProvider } from "../llm/provider";
import { friendlyLlmError, stripThinking } from "../llm/output.ts";
import { buildLlmMessages } from "../llm/prompt.ts";
import { answerQuery, buildMemoryIndex, type QAScope } from "../logic/qa.ts";
import { recentExcerpts, threadTitle, augmentQuery, newThreadId, type StoredTurn, type ThreadRecord, type HistoryExcerpt } from "../logic/threads.ts";
import { loadThreads, saveThreads } from "../storage/threadStore.ts";
import HistorySheet from "./parts/HistorySheet.tsx";
import { IconButton, PressableScale, Segmented } from "./components.tsx";
import { scopeSummary, SCOPE_LABELS } from "./format.ts";
import { useCorpusUpdate, useLocalLlm, useMemoryLibrary } from "./hooks.ts";
import LibrarySheet, { type LibraryTab } from "./parts/LibrarySheet.tsx";
import ModelSheet from "./parts/ModelSheet.tsx";
import Turn, { type TurnData } from "./parts/Turn.tsx";
import Welcome from "./parts/Welcome.tsx";
import { colors, MAX_WIDTH, radius, shadow, space, type } from "./theme.ts";

const MAX_TURNS = 20;
const SCOPES: QAScope[] = ["all", "memory", "corpus"];

/** Bottom padding needed to keep the composer above the soft keyboard (0 when the window already resized). */
function useKeyboardInset(safeBottom: number) {
  const [kb, setKb] = useState(0);
  const [rootH, setRootH] = useState(0);
  const baseH = useRef(0);
  useEffect(() => {
    if (Platform.OS === "web") return;
    const showEvt = Platform.OS === "ios" ? "keyboardWillShow" : "keyboardDidShow";
    const hideEvt = Platform.OS === "ios" ? "keyboardWillHide" : "keyboardDidHide";
    const animate = () => {
      if (Platform.OS === "ios") LayoutAnimation.configureNext(LayoutAnimation.create(250, LayoutAnimation.Types.keyboard, LayoutAnimation.Properties.opacity));
    };
    const a = Keyboard.addListener(showEvt, (e) => { animate(); setKb(e.endCoordinates.height); });
    const b = Keyboard.addListener(hideEvt, () => { animate(); setKb(0); });
    return () => { a.remove(); b.remove(); };
  }, []);
  const onRootLayout = (h: number) => {
    if (kb === 0) baseH.current = h;
    setRootH(h);
  };
  // If the OS shrank our window (Android adjustResize), don't pad again.
  const resized = Platform.OS === "android" && baseH.current > 0 && rootH < baseH.current - 40;
  const inset = kb > 0 && !resized ? Math.max(0, kb - safeBottom) : 0;
  return { inset, keyboardOpen: kb > 0, onRootLayout };
}

export default function AskScreen() {
  const insets = useSafeAreaInsets();
  const library = useMemoryLibrary();
  const llm = useLocalLlm();
  const corpus = useCorpusUpdate();
  const { docs, loaded } = library;

  const [scope, setScope] = useState<QAScope>("all");
  const [query, setQuery] = useState("");
  const [turns, setTurns] = useState<TurnData[]>([]);
  const [threads, setThreads] = useState<ThreadRecord[]>([]);
  const [threadsLoaded, setThreadsLoaded] = useState(false);
  const [currentThreadId, setCurrentThreadId] = useState<string | null>(null);
  const [historyOpen, setHistoryOpen] = useState(false);
  const threadsRef = useRef<ThreadRecord[]>([]);
  const currentThreadIdRef = useRef<string | null>(null);
  const turnsRef = useRef<TurnData[]>([]);
  const threadSaveTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  turnsRef.current = turns;
  const [genId, setGenId] = useState<number | null>(null);
  const [stopping, setStopping] = useState(false);
  const [sheet, setSheet] = useState<"library" | "model" | null>(null);
  const [libTab, setLibTab] = useState<LibraryTab>("memory");
  const [scrolled, setScrolled] = useState(false);
  const [focused, setFocused] = useState(false);

  const runIdRef = useRef(0);
  const busyRef = useRef(false);
  const stoppedRef = useRef(false);
  const generatingRef = useRef(false);
  const pendingScrollRef = useRef<number | null>(null);
  const scrollRef = useRef<ComponentRef<typeof ScrollView>>(null);
  const inputRef = useRef<ComponentRef<typeof TextInput>>(null);

  // Chunk + index the user's notes once per docs change, not on every query.
  const memoryIndex = useMemo(() => buildMemoryIndex(docs), [docs]);
  const docsRef = useRef(docs);
  const memoryIndexRef = useRef(memoryIndex);
  docsRef.current = docs;
  memoryIndexRef.current = memoryIndex;

  const kb = useKeyboardInset(insets.bottom);

  useEffect(() => () => {
    // Leaving the screen: don't keep burning CPU on an answer nobody will see.
    if (generatingRef.current) void llmProvider.stop();
  }, []);

  // Restore persisted conversations (most recent opens by default).
  useEffect(() => {
    let alive = true;
    loadThreads().then((list) => {
      if (!alive) return;
      threadsRef.current = list;
      setThreads(list);
      const first = list[0];
      if (first) {
        currentThreadIdRef.current = first.id;
        setCurrentThreadId(first.id);
        const restored: TurnData[] = first.turns.map((t) => ({ id: t.id, query: t.query, scope: t.scope, result: t.result, llm: t.llm, llmNote: null, llmError: null, stopped: t.stopped }));
        runIdRef.current = Math.max(runIdRef.current, ...restored.map((t) => t.id));
        setTurns(restored);
      }
      setThreadsLoaded(true);
    });
    return () => { alive = false; };
  }, []);

  // Debounced save of the active conversation (title = first question).
  useEffect(() => {
    if (!threadsLoaded || turns.length === 0) return;
    if (threadSaveTimer.current) clearTimeout(threadSaveTimer.current);
    threadSaveTimer.current = setTimeout(() => {
      const now = Date.now();
      const id = currentThreadIdRef.current ?? newThreadId(now);
      if (currentThreadIdRef.current !== id) { currentThreadIdRef.current = id; setCurrentThreadId(id); }
      const stored: StoredTurn[] = turnsRef.current.map((t) => ({ id: t.id, query: t.query, scope: t.scope, result: t.result, llm: t.llm, stopped: t.stopped }));
      const prev = threadsRef.current.find((x) => x.id === id);
      const rec: ThreadRecord = { id, title: threadTitle(stored), createdAt: prev?.createdAt ?? now, updatedAt: now, turns: stored.slice(-20) };
      const next = [rec, ...threadsRef.current.filter((x) => x.id !== id)].slice(0, 30);
      threadsRef.current = next;
      setThreads(next);
      void saveThreads(next).catch(() => {});
    }, 500);
    return () => { if (threadSaveTimer.current) clearTimeout(threadSaveTimer.current); };
  }, [turns, threadsLoaded]);

  const patch = (id: number, p: Partial<TurnData>) => setTurns((ts) => ts.map((t) => (t.id === id ? { ...t, ...p } : t)));

  const complete = async (id: number, q: string, sc: QAScope, history: HistoryExcerpt[] = []) => {
    try {
      const retrievalQuery = augmentQuery(q, history);
      const corpusIndex = sc === "memory" ? null : getCorpusIndex();
      const r = answerQuery({ query: retrievalQuery, scope: sc, memoryDocs: docsRef.current, corpusIndex, memoryIndex: memoryIndexRef.current });
      if (runIdRef.current !== id) return; // thread was cleared meanwhile
      const useLlm = llm.isActive() && r.citations.length > 0;
      patch(id, { result: r, llm: useLlm ? "" : null });
      if (!useLlm) return;

      generatingRef.current = true;
      stoppedRef.current = false;
      setGenId(id);
      let streamed = "";
      try {
        const text = await llmProvider.generate(buildLlmMessages(q, r.citations, { history }), (tok) => {
          if (runIdRef.current !== id) return;
          streamed += tok;
          patch(id, { llm: stripThinking(streamed) });
        });
        if (runIdRef.current !== id) return;
        const clean = stripThinking(text || streamed).trim();
        if (clean) patch(id, { llm: clean, stopped: stoppedRef.current });
        else patch(id, { llm: null, llmNote: stoppedRef.current ? "已停止生成，模型尚未输出内容；以下为抽取式回答。" : "模型没有返回内容，以下为抽取式回答。" });
      } catch (e) {
        if (runIdRef.current !== id) return;
        patch(id, { llm: null, llmError: "端侧 LLM 生成失败，已回退抽取式：" + friendlyLlmError(e, "generate") });
      } finally {
        generatingRef.current = false;
        stoppedRef.current = false;
        setGenId(null);
        setStopping(false);
      }
    } finally {
      busyRef.current = false;
    }
  };

  const ask = (raw: string, scopeOverride?: QAScope) => {
    if (busyRef.current) return; // one question at a time
    const q = raw.trim();
    if (!q) return;
    const sc = scopeOverride ?? scope;
    if (scopeOverride) setScope(scopeOverride);
    busyRef.current = true;
    setQuery("");
    Keyboard.dismiss();
    const id = ++runIdRef.current;
    pendingScrollRef.current = id;
    const history = recentExcerpts(turnsRef.current.map((t) => ({ id: t.id, query: t.query, scope: t.scope, result: t.result, llm: t.llm, stopped: t.stopped })));
    setTurns((ts) => [...ts.slice(-(MAX_TURNS - 1)), { id, query: q, scope: sc, result: null, llm: null, llmNote: null, llmError: null, stopped: false }]);
    // Let the question + skeleton paint before the (first-time) corpus index build.
    setTimeout(() => { void complete(id, q, sc, history); }, 30);
  };

  const stop = () => {
    if (!generatingRef.current) return;
    stoppedRef.current = true;
    setStopping(true);
    void llmProvider.stop();
  };

  const clearThread = () => {
    if (generatingRef.current) stop();
    runIdRef.current += 1; // drop tokens from any in-flight run
    setTurns([]);
    setScrolled(false);
    currentThreadIdRef.current = null;
    setCurrentThreadId(null);
  };

  const openThread = (id: string) => {
    const rec = threadsRef.current.find((x) => x.id === id);
    if (!rec) return;
    if (generatingRef.current) stop();
    runIdRef.current += 1;
    currentThreadIdRef.current = id;
    setCurrentThreadId(id);
    const restored: TurnData[] = rec.turns.map((t) => ({ id: t.id, query: t.query, scope: t.scope, result: t.result, llm: t.llm, llmNote: null, llmError: null, stopped: t.stopped }));
    runIdRef.current = Math.max(runIdRef.current, ...restored.map((t) => t.id));
    setTurns(restored);
    setHistoryOpen(false);
    setScrolled(false);
  };

  const deleteThread = (id: string) => {
    const next = threadsRef.current.filter((x) => x.id !== id);
    threadsRef.current = next;
    setThreads(next);
    void saveThreads(next).catch(() => {});
    if (currentThreadIdRef.current === id) {
      currentThreadIdRef.current = null;
      setCurrentThreadId(null);
      setTurns([]);
    }
  };

  const openLibrary = useCallback((tab: LibraryTab) => {
    Keyboard.dismiss();
    setLibTab(tab);
    setSheet("library");
  }, []);
  const closeSheet = useCallback(() => setSheet(null), []);

  const askIn = (sc: "memory" | "corpus") => {
    setScope(sc);
    setSheet(null);
    setTimeout(() => inputRef.current?.focus(), 260);
  };

  const onScroll = (e: NativeSyntheticEvent<NativeScrollEvent>) => {
    const s = e.nativeEvent.contentOffset.y > 4;
    if (s !== scrolled) setScrolled(s);
  };

  const generating = genId !== null;
  const searching = turns.some((t) => !t.result);
  const canSend = query.trim().length > 0 && !generating && !searching;
  const memoryEmpty = loaded && docs.length === 0;
  const llmOn = llm.supported && llm.settings.llmEnabled && llm.status === "ready";
  const modelDot = !llm.supported ? null : llm.busy ? colors.amber : llm.status === "error" ? colors.danger : llmOn ? colors.success : null;

  return (
    <View style={styles.root} onLayout={(e) => kb.onRootLayout(e.nativeEvent.layout.height)}>
      <StatusBar style="dark" />
      <View style={[styles.column, { paddingLeft: insets.left, paddingRight: insets.right }]}>
        {/* ---------- top bar ---------- */}
        <View style={[styles.top, { paddingTop: insets.top + 6 }, scrolled && styles.topScrolled]}>
          <Image source={require("../../assets/logo-mark.png")} style={styles.logo} resizeMode="contain" accessibilityIgnoresInvertColors />
          <View style={{ flex: 1 }}>
            <Text style={styles.brand} accessibilityRole="header">bio<Text style={{ color: colors.moss }}>Triage</Text></Text>
            <Text style={styles.brandSub} numberOfLines={1}>文献记忆 · 端侧离线</Text>
          </View>
          <IconButton icon="time-outline" label="历史对话" onPress={() => setHistoryOpen(true)} badge={threads.length > 0 ? String(threads.length) : null} />
          {turns.length > 0 ? <IconButton icon="create-outline" label="新对话" onPress={clearThread} /> : null}
          <IconButton
            icon="albums-outline"
            label={"资料库：我的记忆 " + docs.length + " 条，站点语料 " + CORPUS_DOC_COUNT + " 篇"}
            onPress={() => openLibrary(memoryEmpty ? "memory" : libTab)}
            badge={docs.length > 0 ? (docs.length > 99 ? "99+" : String(docs.length)) : null}
          />
          <IconButton icon="sparkles-outline" label={"端侧模型" + (llmOn ? "，生成已开启" : "")} onPress={() => { Keyboard.dismiss(); setSheet("model"); }} dot={modelDot} />
        </View>

        {/* ---------- thread ---------- */}
        <ScrollView
          ref={scrollRef}
          style={{ flex: 1 }}
          contentContainerStyle={styles.thread}
          keyboardShouldPersistTaps="handled"
          keyboardDismissMode="on-drag"
          showsVerticalScrollIndicator={false}
          onScroll={onScroll}
          scrollEventThrottle={32}
        >
          {turns.length === 0 ? (
            <Welcome memoryCount={docs.length} memoryLoaded={loaded} onAsk={(q) => ask(q)} onOpenLibrary={openLibrary} />
          ) : (
            turns.map((t) => (
              <View
                key={t.id}
                onLayout={(e) => {
                  if (pendingScrollRef.current !== t.id) return;
                  pendingScrollRef.current = null;
                  const y = e.nativeEvent.layout.y;
                  requestAnimationFrame(() => scrollRef.current?.scrollTo({ y: Math.max(0, y - 12), animated: true }));
                }}
              >
                <Turn
                  turn={t}
                  generating={genId === t.id}
                  stopping={stopping}
                  memoryEmpty={memoryEmpty}
                  onStop={stop}
                  onImport={() => openLibrary("memory")}
                  onRetryAll={(q) => ask(q, "all")}
                />
              </View>
            ))
          )}
          {turns.length > 0 ? (
            <Text style={styles.disclaimer}>回答由本机检索片段拼接（抽取式），或由端侧模型依据这些片段生成；不代表完整文献结论。</Text>
          ) : null}
        </ScrollView>

        {/* ---------- composer ---------- */}
        <View style={[styles.dockWrap, { paddingBottom: Math.max(insets.bottom, space.md) + kb.inset }]}>
          <LinearGradient pointerEvents="none" colors={[colors.bg + "00", colors.bg]} style={styles.dockFade} />
          {scope === "memory" && memoryEmpty ? (
            <Pressable onPress={() => openLibrary("memory")} accessibilityRole="button" accessibilityLabel="我的记忆为空，去导入资料" style={({ pressed }) => [styles.emptyHint, pressed && { opacity: 0.7 }]}>
              <Ionicons name="alert-circle" size={15} color={colors.amber} />
              <Text style={styles.emptyHintText}>我的记忆还是空的，先导入资料</Text>
              <Text style={styles.emptyHintAction}>导入</Text>
              <Ionicons name="arrow-forward" size={13} color={colors.amber} />
            </Pressable>
          ) : null}
          <View style={[styles.dock, focused && styles.dockFocused]}>
            <Segmented
              size="sm"
              labelPrefix="检索范围："
              items={SCOPES.map((k) => ({ key: k, label: SCOPE_LABELS[k] }))}
              value={scope}
              onChange={setScope}
            />
            <View style={styles.inputRow}>
              <TextInput
                ref={inputRef}
                style={styles.input}
                value={query}
                onChangeText={setQuery}
                onSubmitEditing={() => ask(query)}
                onFocus={() => setFocused(true)}
                onBlur={() => setFocused(false)}
                placeholder={"在" + SCOPE_LABELS[scope] + "中提问…"}
                placeholderTextColor={colors.placeholder}
                returnKeyType="send"
                autoCapitalize="none"
                autoCorrect={false}
                accessibilityLabel="输入问题"
              />
              {generating ? (
                <PressableScale onPress={stop} disabled={stopping} scaleTo={0.9} style={[styles.send, styles.stopBtn]} accessibilityRole="button" accessibilityLabel="停止生成">
                  <View style={styles.stopSquare} />
                </PressableScale>
              ) : (
                <PressableScale onPress={() => ask(query)} disabled={!canSend} scaleTo={0.9} style={[styles.send, !canSend && styles.sendOff]} accessibilityRole="button" accessibilityLabel="提问">
                  <Ionicons name="arrow-up" size={20} color={canSend ? colors.white : colors.ink3} />
                </PressableScale>
              )}
            </View>
            <View style={styles.dockFoot}>
              <Pressable
                onPress={() => { Keyboard.dismiss(); setSheet("model"); }}
                hitSlop={6}
                accessibilityRole="button"
                accessibilityLabel={llmOn ? "回答方式：端侧模型生成，点击设置" : "回答方式：抽取式，点击设置端侧模型"}
                style={({ pressed }) => [styles.mode, llmOn && styles.modeOn, pressed && { opacity: 0.7 }]}
              >
                <Ionicons name={llmOn ? "sparkles" : "reader-outline"} size={12} color={llmOn ? colors.moss : colors.ink2} />
                <Text style={[styles.modeText, llmOn && { color: colors.moss }]}>{llmOn ? "端侧生成" : llm.busy ? "模型加载中…" : "抽取式"}</Text>
                <Ionicons name="chevron-down" size={11} color={llmOn ? colors.moss : colors.ink3} />
              </Pressable>
              <Text style={styles.summary} numberOfLines={1}>{loaded ? scopeSummary(scope, docs.length, CORPUS_DOC_COUNT) : "正在读取本地资料…"}</Text>
            </View>
          </View>
        </View>
      </View>

      <HistorySheet visible={historyOpen} onClose={() => setHistoryOpen(false)} threads={threads} currentId={currentThreadId} onOpen={openThread} onDelete={deleteThread} onNew={() => { clearThread(); setHistoryOpen(false); }} />
      <LibrarySheet visible={sheet === "library"} tab={libTab} onTab={setLibTab} onClose={closeSheet} library={library} corpus={corpus} onAskIn={askIn} />
      <ModelSheet visible={sheet === "model"} onClose={closeSheet} llm={llm} generating={generating} />
    </View>
  );
}

const webNoOutline = Platform.OS === "web" ? ({ outlineWidth: 0 } as object) : null;

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.bg },
  column: { flex: 1, width: "100%", maxWidth: MAX_WIDTH, alignSelf: "center" },

  top: { flexDirection: "row", alignItems: "center", gap: 4, paddingHorizontal: space.lg, paddingBottom: 10, backgroundColor: colors.bg, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: "transparent", zIndex: 2 },
  topScrolled: { borderBottomColor: colors.lineStrong },
  logo: { width: 30, height: 30, borderRadius: 8, marginRight: 8 },
  brand: { fontSize: 18, lineHeight: 22, fontWeight: "600", color: colors.ink, letterSpacing: 0, fontFamily: type.serif.fontFamily },
  brandSub: { fontSize: 11.5, color: colors.ink3, marginTop: 1 },

  thread: { paddingHorizontal: space.xl, paddingTop: space.sm, paddingBottom: space.xxl },
  disclaimer: { fontSize: 11.5, lineHeight: 17, color: colors.ink3, textAlign: "center", paddingHorizontal: space.lg, marginTop: -space.sm },

  dockWrap: { paddingHorizontal: space.md, paddingTop: 6, backgroundColor: colors.bg },
  dockFade: { position: "absolute", left: 0, right: 0, top: -24, height: 24 },
  emptyHint: { flexDirection: "row", alignItems: "center", gap: 6, alignSelf: "center", marginBottom: 8, paddingHorizontal: 12, paddingVertical: 7, borderRadius: radius.pill, backgroundColor: colors.amberSoft, borderWidth: 1, borderColor: colors.amberLine },
  emptyHintText: { fontSize: 12.5, color: colors.amberInk },
  emptyHintAction: { fontSize: 12.5, fontWeight: "800", color: colors.amber, marginLeft: 4 },
  dock: { backgroundColor: colors.paper, borderRadius: radius.xl, padding: 8, borderWidth: 1, borderColor: colors.line, ...shadow(2) },
  dockFocused: { borderColor: colors.lineStrong },
  inputRow: { flexDirection: "row", alignItems: "center", gap: 8, paddingLeft: 10, paddingTop: 4 },
  input: { flex: 1, fontSize: 16, color: colors.ink, paddingVertical: 10, ...webNoOutline },
  send: { width: 40, height: 40, borderRadius: 20, backgroundColor: colors.ink, alignItems: "center", justifyContent: "center" },
  sendOff: { backgroundColor: colors.sunken },
  stopBtn: { backgroundColor: colors.danger },
  stopSquare: { width: 12, height: 12, borderRadius: 3, backgroundColor: colors.white },
  dockFoot: { flexDirection: "row", alignItems: "center", gap: 8, paddingHorizontal: 6, paddingTop: 2, paddingBottom: 2 },
  mode: { flexDirection: "row", alignItems: "center", gap: 4, paddingHorizontal: 9, paddingVertical: 4, borderRadius: radius.pill, backgroundColor: colors.sunken },
  modeOn: { backgroundColor: colors.mossSoft },
  modeText: { fontSize: 12, fontWeight: "700", color: colors.ink2 },
  summary: { flex: 1, textAlign: "right", fontSize: 11.5, color: colors.ink3 },
});
