// 拜文 — app shell: bottom tabs (问答 · 星图 · 文库 · 我的), chat thread + floating composer, history/model sheets.
import {
  Ionicons } from "@expo/vector-icons";
import { LinearGradient } from "expo-linear-gradient";
import { StatusBar } from "expo-status-bar";
import { useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ComponentRef,
  type ReactNode } from "react";
import {
  Animated,
  BackHandler,
  Easing,
  Keyboard,
  LayoutAnimation,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  View,
  type NativeScrollEvent,
  type NativeSyntheticEvent,
} from "react-native";
import { Text, TextInput, useLang } from "./i18n";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { getCorpusIndexAsync } from "../data/corpus";
import { corpusDomainCounts } from "../data/corpus";
import { llmProvider } from "../llm/provider";
import { friendlyLlmError, stripThinking } from "../llm/output.ts";
import { buildLlmMessages } from "../llm/prompt.ts";
import { answerQuery, buildMemoryIndex, type QAScope } from "../logic/qa.ts";
import { semanticHitsFor } from "../logic/e5";
import { translateZhToEn } from "../logic/mt";
import { recentExcerpts, threadTitle, augmentQuery, newThreadId, type StoredTurn, type ThreadRecord, type HistoryExcerpt } from "../logic/threads.ts";
import { loadThreads, saveThreads } from "../storage/threadStore.ts";
import HistorySheet from "./parts/HistorySheet.tsx";
import TabBar, { type AppTab } from "./parts/TabBar.tsx";
import ProfileTab from "./parts/ProfileTab.tsx";
import GalaxyTab from "./parts/GalaxyTab.tsx";
import CellTab from "./parts/CellTab.tsx";
import { paperQuestion } from "./galaxy.ts";
import { IconButton, NATIVE_DRIVER, PressableScale } from "./components.tsx";
import { SCOPE_LABELS } from "./format.ts";
import { useCorpusUpdate, useLocalLlm, useMemoryLibrary } from "./hooks.ts";
import { LibraryPane, type LibraryTab } from "./parts/LibrarySheet.tsx";
import ModelSheet from "./parts/ModelSheet.tsx";
import Turn, { type TurnData } from "./parts/Turn.tsx";
import Welcome from "./parts/Welcome.tsx";
import { colors, MAX_WIDTH, radius, shadow, space, type, fonts } from "./theme.ts";

const MAX_TURNS = 20;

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
  const resized = Platform.OS === "android" && baseH.current > 0 && rootH < baseH.current - 40;
  const inset = kb > 0 && !resized ? Math.max(0, kb - safeBottom) : 0;
  return { inset, keyboardOpen: kb > 0, onRootLayout };
}

/** biotriage page-transition: new page fades in with a .992→1 scale over 340ms cubic-bezier(.22,.7,.18,1), old fades out in 260ms. */
function TabPanel({ active, scale = true, style, children }: { active: boolean; scale?: boolean; style?: object; children: ReactNode }) {
  const v = useRef(new Animated.Value(active ? 1 : 0)).current;
  const first = useRef(true);
  useEffect(() => {
    if (first.current) { first.current = false; v.setValue(active ? 1 : 0); return; }
    v.stopAnimation();
    if (active) {
      v.setValue(0);
      Animated.timing(v, { toValue: 1, duration: 340, easing: Easing.bezier(0.22, 0.7, 0.18, 1), useNativeDriver: NATIVE_DRIVER }).start();
    } else {
      Animated.timing(v, { toValue: 0, duration: 260, easing: Easing.out(Easing.quad), useNativeDriver: NATIVE_DRIVER }).start();
    }
  }, [active, v]);
  const animStyle = scale ? { opacity: v, transform: [{ scale: v.interpolate({ inputRange: [0, 1], outputRange: [0.992, 1] }) }] } : { opacity: v };
  return (
    <Animated.View
      pointerEvents={active ? "auto" : "none"}
      accessibilityElementsHidden={!active}
      importantForAccessibility={active ? "auto" : "no-hide-descendants"}
      style={[StyleSheet.absoluteFill, styles.panel, style, animStyle, { zIndex: active ? 2 : 1 }]}
    >
      {children}
    </Animated.View>
  );
}

export default function AskScreen() {
  useLang();
  const insets = useSafeAreaInsets();
  const library = useMemoryLibrary();
  const llm = useLocalLlm();
  const corpus = useCorpusUpdate();
  const { docs, loaded } = library;

  const [tab, setTab] = useState<AppTab>("chat");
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
  const [modelOpen, setModelOpen] = useState(false);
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

  const memoryIndex = useMemo(() => buildMemoryIndex(docs), [docs]);
  const docsRef = useRef(docs);
  const memoryIndexRef = useRef(memoryIndex);
  docsRef.current = docs;
  memoryIndexRef.current = memoryIndex;
  const domainCount = useMemo(() => corpusDomainCounts().length, [corpus.stats]);

  const kb = useKeyboardInset(insets.bottom);

  useEffect(() => () => {
    if (generatingRef.current) void llmProvider.stop();
  }, []);

  // Warm the chunked corpus index in the background right after start (never a 10 s blocking build on the first question).
  useEffect(() => { void getCorpusIndexAsync(); }, [corpus.stats.total]);

  // Android back: return to the 问答 tab first.
  useEffect(() => {
    if (Platform.OS !== "android") return;
    const sub = BackHandler.addEventListener("hardwareBackPress", () => {
      if (tab !== "chat") { setTab("chat"); return true; }
      return false;
    });
    return () => sub.remove();
  }, [tab]);

  // Restored threads are loaded asynchronously. If the user has already started typing/asking
  // (or opened/cleared a thread) before the read resolves, do NOT replace the visible turns with
  // the previously saved thread - otherwise the fresh question is overwritten by the old Q&A
  // (that was the "new question still shows the previous round's answer" bug).
  const interactedRef = useRef(false);

  useEffect(() => {
    let alive = true;
    loadThreads().then((list) => {
      if (!alive) return;
      threadsRef.current = list;
      setThreads(list);
      if (!interactedRef.current) {
        const first = list[0];
        if (first) {
          currentThreadIdRef.current = first.id;
          setCurrentThreadId(first.id);
          const restored: TurnData[] = first.turns.map((t) => ({ id: t.id, query: t.query, scope: t.scope, result: t.result, llm: t.llm, llmNote: null, llmError: null, stopped: t.stopped }));
          runIdRef.current = Math.max(runIdRef.current, ...restored.map((t) => t.id));
          setTurns(restored);
        }
      }
      setThreadsLoaded(true);
    });
    return () => { alive = false; };
  }, []);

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
      const corpusIndex = sc === "memory" ? null : await getCorpusIndexAsync();
      let translation: string | null = null;
      if (sc !== "memory") { try { translation = await translateZhToEn(retrievalQuery); } catch { translation = null; } }
      let semanticHits = null;
      if (sc !== "memory") { try { semanticHits = await semanticHitsFor(translation ? retrievalQuery + " " + translation : retrievalQuery); } catch { semanticHits = null; } }
      const r = answerQuery({ query: retrievalQuery, scope: sc, memoryDocs: docsRef.current, corpusIndex, memoryIndex: memoryIndexRef.current, semanticHits, retrievalText: translation ?? undefined });
      if (runIdRef.current !== id) return;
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
    if (busyRef.current) return;
    const q = raw.trim();
    if (!q) return;
    interactedRef.current = true;
    const sc = scopeOverride ?? scope;
    if (scopeOverride) setScope(scopeOverride);
    busyRef.current = true;
    setQuery("");
    Keyboard.dismiss();
    setTab("chat");
    const id = ++runIdRef.current;
    pendingScrollRef.current = id;
    const history = recentExcerpts(turnsRef.current.map((t) => ({ id: t.id, query: t.query, scope: t.scope, result: t.result, llm: t.llm, stopped: t.stopped })));
    setTurns((ts) => [...ts.slice(-(MAX_TURNS - 1)), { id, query: q, scope: sc, result: null, llm: null, llmNote: null, llmError: null, stopped: false }]);
    setTimeout(() => { void complete(id, q, sc, history); }, 30);
  };

  const stop = () => {
    if (!generatingRef.current) return;
    stoppedRef.current = true;
    setStopping(true);
    void llmProvider.stop();
  };

  const clearThread = () => {
    interactedRef.current = true;
    if (generatingRef.current) stop();
    runIdRef.current += 1;
    setTurns([]);
    setScrolled(false);
    currentThreadIdRef.current = null;
    setCurrentThreadId(null);
    setTab("chat");
  };

  const openThread = (id: string) => {
    const rec = threadsRef.current.find((x) => x.id === id);
    if (!rec) return;
    interactedRef.current = true;
    if (generatingRef.current) stop();
    runIdRef.current += 1;
    currentThreadIdRef.current = id;
    setCurrentThreadId(id);
    const restored: TurnData[] = rec.turns.map((t) => ({ id: t.id, query: t.query, scope: t.scope, result: t.result, llm: t.llm, llmNote: null, llmError: null, stopped: t.stopped }));
    runIdRef.current = Math.max(runIdRef.current, ...restored.map((t) => t.id));
    setTurns(restored);
    setHistoryOpen(false);
    setScrolled(false);
    setTab("chat");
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

  const openLibrary = useCallback((which: LibraryTab) => {
    Keyboard.dismiss();
    setLibTab(which);
    setTab("library");
  }, []);

  const askIn = (sc: "memory" | "corpus") => {
    setScope(sc);
    setTab("chat");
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
  const modeLabel = llmOn ? "端侧生成 · " + (llm.settings.modelName || "模型").replace(/\.gguf$/i, "").slice(0, 18) : llm.busy ? "模型加载中…" : "抽取式 · 离线";
  const modelDot = !llm.supported ? null : llm.busy ? colors.amber : llm.status === "error" ? colors.danger : llmOn ? colors.success : null;
  const modelSub = !llm.supported ? "仅原生 App 可用" : llmOn ? (llm.settings.modelName || "模型") : "未启用";

  return (
    <View style={styles.root} onLayout={(e) => kb.onRootLayout(e.nativeEvent.layout.height)}>
      <StatusBar style={tab === "galaxy" ? "light" : "dark"} />
      <View style={[styles.column, { paddingLeft: insets.left, paddingRight: insets.right }]}>
        <View style={styles.stack}>
        {/* ---------- 问答 ---------- */}
        <TabPanel active={tab === "chat"}>
          <View style={[styles.top, { paddingTop: insets.top + 6 }]}>
            <IconButton icon="time-outline" label="历史对话" onPress={() => setHistoryOpen(true)} />
            <Pressable style={styles.titleBtn} onPress={() => { Keyboard.dismiss(); setModelOpen(true); }} accessibilityRole="button" accessibilityLabel={"当前模式：" + modeLabel + "，点击切换端侧模型"}>
              <View style={styles.brandRow}>
                <Text style={styles.brand}>拜文</Text>
                <Ionicons name="chevron-down" size={13} color={colors.ink3} />
                {modelDot ? <View style={[styles.dot, { backgroundColor: modelDot }]} /> : null}
              </View>
              <Text style={styles.brandSub} numberOfLines={1}>{modeLabel}</Text>
            </Pressable>
            {turns.length > 0 ? <IconButton icon="create-outline" label="新对话" onPress={clearThread} /> : <View style={styles.topSpacer} />}
          </View>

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
              <Welcome
                memoryCount={docs.length}
                memoryLoaded={loaded}
                corpusCount={corpus.stats.total}
                modelLabel={modeLabel}
                recent={threads.map((t) => ({ id: t.id, title: t.title, updatedAt: t.updatedAt }))}
                onOpenThread={openThread}
                onAllHistory={() => setHistoryOpen(true)}
                onOpenGalaxy={() => setTab("galaxy")}
                onOpenLibrary={openLibrary}
                onOpenModel={() => setModelOpen(true)}
                onAsk={(q) => ask(q)}
              />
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
                  <Turn turn={t} generating={genId === t.id} stopping={stopping} memoryEmpty={memoryEmpty} onStop={stop} onImport={() => openLibrary("memory")} onRetryAll={(q) => ask(q, "all")} />
                </View>
              ))
            )}
            {turns.length > 0 ? (
              <Text style={styles.disclaimer}>回答由本机检索片段拼接（抽取式），或由端侧模型依据这些片段生成；不代表完整文献结论。</Text>
            ) : null}
          </ScrollView>

          <View style={[styles.dockWrap, { paddingBottom: 8 + kb.inset }]}>
            <LinearGradient pointerEvents="none" colors={[colors.bg + "00", colors.bg]} style={styles.dockFade} />
            {scope === "memory" && memoryEmpty ? (
              <Pressable onPress={() => openLibrary("memory")} accessibilityRole="button" accessibilityLabel="用户记忆为空，去导入资料" style={({ pressed }) => [styles.emptyHint, pressed && { opacity: 0.7 }]}>
                <Ionicons name="alert-circle" size={15} color={colors.amber} />
                <Text style={styles.emptyHintText}>用户记忆还是空的，先导入资料</Text>
                <Text style={styles.emptyHintAction}>导入</Text>
              </Pressable>
            ) : null}
            <View style={styles.dock}>
              <View style={styles.inputRow}>
                <PressableScale onPress={() => openLibrary("memory")} scaleTo={0.9} style={styles.plusBtn} accessibilityRole="button" accessibilityLabel="导入笔记">
                  <Ionicons name="add" size={22} color={colors.ink2} />
                </PressableScale>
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
                  multiline
                  accessibilityLabel="输入问题"
                />
                {generating ? (
                  <PressableScale onPress={stop} disabled={stopping} scaleTo={0.9} style={[styles.send, styles.stopBtn]} accessibilityRole="button" accessibilityLabel="停止生成">
                    <View style={styles.stopSquare} />
                  </PressableScale>
                ) : (
                  <PressableScale onPress={() => ask(query)} disabled={!canSend} scaleTo={0.9} style={[styles.send, !canSend && styles.sendOff]} accessibilityRole="button" accessibilityLabel="提问">
                    <Ionicons name="arrow-up" size={19} color={colors.white} />
                  </PressableScale>
                )}
              </View>
              <View style={styles.dockFoot}>
                <Pressable onPress={() => setScope(scope === "all" ? "memory" : scope === "memory" ? "corpus" : "all")} hitSlop={6} accessibilityRole="button" accessibilityLabel={"检索范围：" + SCOPE_LABELS[scope] + "，点击切换"} style={({ pressed }) => [styles.chip, focused && { display: "none" }, pressed && { opacity: 0.7 }]}>
                  <Ionicons name="layers-outline" size={12} color={colors.ink2} />
                  <Text style={styles.chipText}>{SCOPE_LABELS[scope]}</Text>
                  <Ionicons name="chevron-down" size={11} color={colors.ink3} />
                </Pressable>
                <Text style={styles.dockHint} numberOfLines={1}>{loaded ? "用户记忆 " + docs.length + " 条 · 论文 " + corpus.stats.total.toLocaleString("en-US") + " 篇" : "正在读取本地资料…"}</Text>
              </View>
            </View>
          </View>
        </TabPanel>

        {/* ---------- 星图 ---------- */}
        <TabPanel active={tab === "galaxy"} scale={false} style={styles.galaxyPanel}>
          <View style={{ height: insets.top, backgroundColor: "#0B1026" }} />
          <GalaxyTab
            active={tab === "galaxy"}
            version={corpus.stats.total + ":" + (corpus.stats.updatedAt ?? 0)}
            onAskPaper={(title) => { setTab("chat"); ask(paperQuestion(title), scope === "memory" ? "corpus" : undefined); }}
          />
        </TabPanel>

        {/* ---------- 细胞 ---------- */}
        <TabPanel active={tab === "cell"}>
          <CellTab />
        </TabPanel>

        {/* ---------- 文库 ---------- */}
        <TabPanel active={tab === "library"}>
          <View style={[styles.bigHead, { paddingTop: insets.top + 10 }]}><Text style={type.display}>文库</Text></View>
          <ScrollView contentContainerStyle={styles.pageBody} showsVerticalScrollIndicator={false}>
            <LibraryPane tab={libTab} onTab={setLibTab} library={library} corpus={corpus} onAskIn={askIn} />
          </ScrollView>
        </TabPanel>

        {/* ---------- 我的 ---------- */}
        <TabPanel active={tab === "profile"}>
          <View style={[styles.bigHead, { paddingTop: insets.top + 10 }]}><Text style={type.display}>我的</Text></View>
          <ScrollView contentContainerStyle={styles.pageBody} showsVerticalScrollIndicator={false}>
            <ProfileTab
              memoryCount={docs.length}
              corpusCount={corpus.stats.total}
              domains={domainCount}
              modelLabel={llmOn ? "端侧生成" : "抽取式"}
              modelSub={modelSub}
              threadCount={threads.length}
              onOpenModel={() => setModelOpen(true)}
              onOpenHistory={() => setHistoryOpen(true)}
              onOpenLibrary={() => openLibrary("corpus")}
            />
          </ScrollView>
        </TabPanel>
        </View>
      </View>

      {kb.keyboardOpen ? null : <TabBar tab={tab} onChange={(t) => { Keyboard.dismiss(); setTab(t); }} />}

      <HistorySheet visible={historyOpen} onClose={() => setHistoryOpen(false)} threads={threads} currentId={currentThreadId} onOpen={openThread} onDelete={deleteThread} onNew={() => { clearThread(); setHistoryOpen(false); }} />
      <ModelSheet visible={modelOpen} onClose={() => setModelOpen(false)} llm={llm} generating={generating} />
    </View>
  );
}

const webNoOutline = Platform.OS === "web" ? ({ outlineWidth: 0 } as object) : null;

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.bg },
  column: { flex: 1, width: "100%", maxWidth: MAX_WIDTH, alignSelf: "center", backgroundColor: colors.bg },
  panel: { flex: 1, backgroundColor: colors.bg },
  stack: { flex: 1, overflow: "hidden" },
  galaxyPanel: { backgroundColor: "#0B1026" },

  top: { flexDirection: "row", alignItems: "center", paddingHorizontal: 6, paddingBottom: 6, backgroundColor: colors.bg },
  titleBtn: { flex: 1, alignItems: "center", paddingVertical: 2 },
  brandRow: { flexDirection: "row", alignItems: "center", gap: 3 },
  brand: { fontSize: 17, lineHeight: 22, fontWeight: "700", fontFamily: fonts.bold, color: colors.ink },
  brandSub: { fontSize: 12, lineHeight: 16, fontWeight: "500", fontFamily: fonts.medium, color: colors.ink3, marginTop: 1 },
  dot: { width: 7, height: 7, borderRadius: 4, marginLeft: 3, marginTop: 2 },
  topSpacer: { width: 40 },

  thread: { paddingHorizontal: 16, paddingTop: 8, paddingBottom: 24 },
  disclaimer: { fontSize: 12, lineHeight: 18, color: colors.ink3, textAlign: "center", paddingHorizontal: 12, marginTop: 4 },

  dockWrap: { paddingHorizontal: 12, paddingTop: 6, backgroundColor: colors.bg },
  dockFade: { position: "absolute", left: 0, right: 0, top: -24, height: 24 },
  emptyHint: { flexDirection: "row", alignItems: "center", gap: 6, alignSelf: "center", marginBottom: 8, paddingHorizontal: 12, paddingVertical: 7, borderRadius: radius.pill, backgroundColor: colors.amberSoft },
  emptyHintText: { fontSize: 13, color: colors.amberInk },
  emptyHintAction: { fontSize: 13, fontWeight: "700", fontFamily: fonts.bold, color: colors.amber, marginLeft: 2 },
  dock: { backgroundColor: colors.paper, borderRadius: 26, paddingHorizontal: 6, paddingTop: 6, paddingBottom: 4, ...shadow(2) },
  inputRow: { flexDirection: "row", alignItems: "flex-end", gap: 6 },
  plusBtn: { width: 36, height: 36, borderRadius: 18, backgroundColor: colors.fill, alignItems: "center", justifyContent: "center" },
  input: { flex: 1, fontSize: 16, lineHeight: 22, color: colors.ink, paddingVertical: 7, paddingHorizontal: 4, minHeight: 36, maxHeight: 120, ...webNoOutline },
  send: { width: 36, height: 36, borderRadius: 18, backgroundColor: colors.moss, alignItems: "center", justifyContent: "center" },
  sendOff: { backgroundColor: "#D5D9E2" },
  stopBtn: { backgroundColor: colors.ink },
  stopSquare: { width: 12, height: 12, borderRadius: 3, backgroundColor: colors.white },
  dockFoot: { flexDirection: "row", alignItems: "center", gap: 8, paddingHorizontal: 8, paddingTop: 2, paddingBottom: 2 },
  chip: { flexDirection: "row", alignItems: "center", gap: 4, paddingHorizontal: 10, paddingVertical: 5, borderRadius: radius.pill, backgroundColor: colors.fill },
  chipText: { fontSize: 13, fontWeight: "700", fontFamily: fonts.bold, color: colors.ink2 },
  dockHint: { flex: 1, textAlign: "right", fontSize: 12, color: colors.ink3 },

  bigHead: { paddingHorizontal: 16, paddingBottom: 8 },
  pageBody: { paddingHorizontal: 16, paddingBottom: 24 },
});
