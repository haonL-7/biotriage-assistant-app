// "资料库" sheet: manage 我的记忆 (import / delete) and browse the bundled 站点语料.
import { Ionicons } from "@expo/vector-icons";
import { useMemo, useState } from "react";
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from "react-native";
import { CORPUS_DOC_COUNT } from "../../constants.ts";
import type { MemoryDoc } from "../../core/memory.ts";
import { corpusDomainCounts } from "../../data/corpus.ts";
import { formatImportedAt } from "../../logic/importParser.ts";
import { animateLayout, FadeIn, Notice, PressableScale, Segmented, Sheet, type IconName } from "../components.tsx";
import { domainLabel } from "../format.ts";
import Galaxy from "./Galaxy";
import type { CorpusUpdate, MemoryLibrary } from "../hooks.ts";
import { colors, radius, shadow, space, type } from "../theme.ts";

export type LibraryTab = "memory" | "corpus";

interface Props {
  visible: boolean;
  tab: LibraryTab;
  onTab: (t: LibraryTab) => void;
  onClose: () => void;
  library: MemoryLibrary;
  corpus: CorpusUpdate;
  onAskIn: (scope: "memory" | "corpus") => void;
}

function docIcon(d: MemoryDoc): IconName {
  const src = (d.source || d.title || "").toLowerCase();
  if (src.endsWith(".json")) return "code-slash";
  if (src.endsWith(".md")) return "logo-markdown";
  return "document-text";
}

export default function LibrarySheet({ visible, tab, onTab, onClose, library, corpus, onAskIn }: Props) {
  const [sheetScroll, setSheetScroll] = useState(true);
  return (
    <Sheet visible={visible} onClose={onClose} title="资料库" subtitle="全部在本机 · 离线可检索" icon="albums-outline" scrollEnabled={sheetScroll}>
      <Segmented
        items={[
          { key: "memory", label: "我的记忆", count: library.loaded ? String(library.docs.length) : undefined },
          { key: "corpus", label: "站点语料", count: String(corpus.stats.total) },
        ]}
        value={tab}
        onChange={onTab}
      />
      <FadeIn key={tab} offset={6} style={{ marginTop: space.lg }}>
        {tab === "memory" ? <MemoryPane library={library} onAsk={() => onAskIn("memory")} /> : <CorpusPane onAsk={() => onAskIn("corpus")} corpus={corpus} onInteract={(on) => setSheetScroll(!on)} />}
      </FadeIn>
    </Sheet>
  );
}

function MemoryPane({ library, onAsk }: { library: MemoryLibrary; onAsk: () => void }) {
  const { docs, loaded, busy, message, importFiles, removeDoc } = library;
  const [confirmId, setConfirmId] = useState<string | null>(null);
  const ask = (id: string | null) => { animateLayout(); setConfirmId(id); };

  return (
    <View>
      <PressableScale
        onPress={importFiles}
        disabled={busy}
        scaleTo={0.98}
        style={styles.drop}
        pressedStyle={{ backgroundColor: colors.mossTint }}
        accessibilityRole="button"
        accessibilityLabel={busy ? "正在读取文件" : "选择文件并导入，支持 txt、md、json"}
        accessibilityState={{ busy }}
      >
        <View style={styles.dropIcon}>
          {busy ? <ActivityIndicator color={colors.white} /> : <Ionicons name="arrow-up" size={22} color={colors.white} />}
        </View>
        <View style={{ flex: 1 }}>
          <Text style={styles.dropTitle}>{busy ? "正在读取与切分…" : "导入资料"}</Text>
          <View style={styles.fmtRow}>
            {[".txt", ".md", ".json"].map((f) => <Text key={f} style={styles.fmt}>{f}</Text>)}
          </View>
        </View>
      </PressableScale>
      <Text style={styles.dropHint}>.txt / .md 以文件名为标题；.json 为 {"{title, content}"} 或其数组。导入后按约 800 字切分，建立本地检索索引。</Text>

      {message ? (
        <FadeIn key={message.text}>
          <Notice tone={message.tone} text={message.text} style={{ marginTop: space.md }} />
        </FadeIn>
      ) : null}

      <View style={styles.listHead}>
        <Text style={type.overline}>已导入 · {docs.length}</Text>
        {docs.length > 0 ? (
          <Pressable onPress={onAsk} hitSlop={8} accessibilityRole="button" accessibilityLabel="在我的记忆中提问" style={({ pressed }) => [styles.askLink, pressed && { opacity: 0.6 }]}>
            <Text style={styles.askLinkText}>在我的记忆中提问</Text>
            <Ionicons name="arrow-forward" size={13} color={colors.moss} />
          </Pressable>
        ) : null}
      </View>

      {!loaded ? (
        <View style={styles.empty}>
          <ActivityIndicator color={colors.moss} />
          <Text style={type.small}>正在读取本地资料…</Text>
        </View>
      ) : docs.length === 0 ? (
        <View style={styles.empty}>
          <View style={styles.emptyArt}>
            <Ionicons name="leaf-outline" size={26} color={colors.moss} />
          </View>
          <Text style={type.heading}>记忆还是空的</Text>
          <Text style={[type.small, { textAlign: "center" }]}>导入读书笔记、实验记录或文献摘录，{"\n"}之后提问会优先引用它们。</Text>
        </View>
      ) : (
        <View style={styles.list}>
          {docs.map((d, i) => {
            const confirming = confirmId === d.id;
            return (
              <View key={d.id} style={[styles.doc, i > 0 && styles.divider, confirming && { backgroundColor: colors.dangerSoft }]}>
                <View style={styles.docRow}>
                  <View style={styles.docIcon}><Ionicons name={docIcon(d)} size={16} color={colors.moss} /></View>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.docTitle} numberOfLines={2}>{d.title}</Text>
                    <Text style={styles.docMeta} numberOfLines={1}>
                      {[d.source && d.source !== d.title ? d.source : null, formatImportedAt(d.importedAt), d.content.length + " 字"].filter(Boolean).join(" · ")}
                    </Text>
                    <Text style={styles.docPreview} numberOfLines={2}>{d.content.replace(/\s+/g, " ").trim()}</Text>
                  </View>
                  {!confirming ? (
                    <Pressable
                      onPress={() => ask(d.id)}
                      hitSlop={8}
                      accessibilityRole="button"
                      accessibilityLabel={"删除 " + d.title}
                      style={({ pressed }) => [styles.trash, pressed && { backgroundColor: colors.dangerSoft }]}
                    >
                      <Ionicons name="trash-outline" size={17} color={colors.ink3} />
                    </Pressable>
                  ) : null}
                </View>
                {confirming ? (
                  <View style={styles.confirm}>
                    <Text style={styles.confirmText}>从本机删除这条资料？</Text>
                    <Pressable onPress={() => ask(null)} hitSlop={6} accessibilityRole="button" accessibilityLabel="取消删除" style={({ pressed }) => [styles.cancel, pressed && { opacity: 0.6 }]}>
                      <Text style={styles.cancelText}>取消</Text>
                    </Pressable>
                    <Pressable
                      onPress={() => { setConfirmId(null); void removeDoc(d.id); }}
                      hitSlop={6}
                      accessibilityRole="button"
                      accessibilityLabel={"确认删除 " + d.title}
                      style={({ pressed }) => [styles.del, pressed && { opacity: 0.8 }]}
                    >
                      <Text style={styles.delText}>删除</Text>
                    </Pressable>
                  </View>
                ) : null}
              </View>
            );
          })}
        </View>
      )}

      <View style={styles.lock}>
        <Ionicons name="lock-closed" size={11} color={colors.ink3} />
        <Text style={type.caption}>资料只保存在本机应用目录，不会上传</Text>
      </View>
    </View>
  );
}

function CorpusPane({ onAsk, corpus, onInteract }: { onAsk: () => void; corpus: CorpusUpdate; onInteract: (on: boolean) => void }) {
  const domains = useMemo(() => corpusDomainCounts(), [corpus.stats]);
  const max = Math.max(1, ...domains.map((d) => d.count));
  const [view, setView] = useState<"star" | "list">("star");
  return (
    <View>
      <View style={styles.corpusHero}>
        <Text style={styles.corpusNum}>{corpus.stats.total}</Text>
        <View style={{ flex: 1 }}>
          <Text style={type.heading}>bioTriage 论文摘要</Text>
          <Text style={type.caption}>随 App 内置 · {domains.length} 个领域 · 离线检索</Text>
        </View>
      </View>

      <View style={{ marginTop: space.md }}>
        <Segmented size="sm" items={[{ key: "star", label: "星图" }, { key: "list", label: "列表" }]} value={view} onChange={setView} />
      </View>
      {view === "star" ? (
        <View style={{ marginTop: space.sm }}>
          <Galaxy version={corpus.stats.total + ":" + (corpus.stats.updatedAt ?? 0)} onInteractionChange={onInteract} />
        </View>
      ) : (
        <View style={[styles.list, { paddingVertical: space.sm, marginTop: space.sm }]} accessible accessibilityLabel={"领域分布：" + domains.map((d) => domainLabel(d.domain) + " " + d.count + " 篇").join("，")}>
          {domains.map((d) => (
            <View key={d.domain} style={styles.barRow}>
              <Text style={styles.barLabel} numberOfLines={1}>{domainLabel(d.domain)}</Text>
              <View style={styles.barTrack}>
                <View style={[styles.barFill, { width: `${(d.count / max) * 100}%` }]} />
              </View>
              <Text style={styles.barNum}>{d.count}</Text>
            </View>
          ))}
        </View>
      )}

      <View style={styles.updateBox}>
        <View style={styles.updateIcon}>
          <Ionicons name={corpus.stats.updated ? "cloud-done-outline" : "archive-outline"} size={17} color={colors.indigo} />
        </View>
        <View style={{ flex: 1 }}>
          <Text style={styles.updateTitle}>{corpus.stats.updated && corpus.stats.updatedAt ? "已联网更新至 " + formatImportedAt(corpus.stats.updatedAt) : "内置语料快照（" + corpus.stats.bundled + " 篇）"}</Text>
          <Text style={[styles.updateMsg, corpus.status === "error" && { color: colors.danger }, corpus.status === "done" && { color: colors.success }]}>{corpus.message || "联网从 bioTriage-data 数据仓拉取最新语料（jsDelivr / GitHub 镜像）"}</Text>
        </View>
        <PressableScale onPress={() => void corpus.update()} disabled={corpus.status === "updating"} scaleTo={0.94} style={[styles.updateBtn, corpus.status === "updating" && { opacity: 0.7 }]} pressedStyle={{ backgroundColor: colors.mossTint }} accessibilityRole="button" accessibilityLabel="检查并更新语料" accessibilityState={{ busy: corpus.status === "updating" }}>
          {corpus.status === "updating" ? <ActivityIndicator size="small" color={colors.moss} style={{ transform: [{ scale: 0.75 }] }} /> : <Ionicons name="refresh" size={14} color={colors.moss} />}
          <Text style={styles.updateBtnText}>{corpus.status === "updating" ? "更新中" : "更新"}</Text>
        </PressableScale>
      </View>

      <View style={[styles.updateBox, { marginTop: space.sm }]}>
        <View style={[styles.updateIcon, { backgroundColor: colors.indigoSoft }]}>
          <Ionicons name="planet-outline" size={17} color={colors.indigo} />
        </View>
        <View style={{ flex: 1 }}>
          <Text style={styles.updateTitle}>{corpus.aella ? "Aella 扩展语料（已安装 " + corpus.aella.total + " 篇）" : "Aella 扩展语料（约 3 万篇 · 33 MB）"}</Text>
          <Text style={styles.updateMsg}>LAION / Inference.net 开放科学数据 · 核心生物医学 + 营养学子集 · 按需下载</Text>
        </View>
        <PressableScale onPress={() => void corpus.installAella()} disabled={corpus.aellaBusy} scaleTo={0.94} style={[styles.updateBtn, corpus.aellaBusy && { opacity: 0.7 }]} pressedStyle={{ backgroundColor: colors.indigoTint }} accessibilityRole="button" accessibilityLabel="下载 Aella 扩展语料" accessibilityState={{ busy: corpus.aellaBusy }}>
          {corpus.aellaBusy ? <ActivityIndicator size="small" color={colors.indigo} style={{ transform: [{ scale: 0.75 }] }} /> : <Ionicons name="cloud-download-outline" size={14} color={colors.indigo} />}
          <Text style={[styles.updateBtnText, { color: colors.indigo }]}>{corpus.aellaBusy ? "下载中" : corpus.aella ? "更新" : "下载"}</Text>
        </PressableScale>
      </View>

      <PressableScale onPress={onAsk} style={styles.cta} accessibilityRole="button" accessibilityLabel="在站点语料中提问">
        <Ionicons name="search" size={16} color={colors.white} />
        <Text style={styles.ctaText}>在站点语料中提问</Text>
      </PressableScale>

    </View>
  );
}

const styles = StyleSheet.create({
  drop: { flexDirection: "row", alignItems: "center", gap: 14, padding: space.lg, borderRadius: radius.lg, borderWidth: 1.5, borderStyle: "dashed", borderColor: colors.moss, backgroundColor: colors.paper },
  dropIcon: { width: 46, height: 46, borderRadius: 23, backgroundColor: colors.moss, alignItems: "center", justifyContent: "center" },
  dropTitle: { fontSize: 16, fontWeight: "800", color: colors.ink },
  fmtRow: { flexDirection: "row", gap: 6, marginTop: 6 },
  fmt: { ...type.mono, fontSize: 11.5, paddingHorizontal: 7, paddingVertical: 2, borderRadius: 6, backgroundColor: colors.mossTint, color: colors.moss, overflow: "hidden" },
  dropHint: { ...type.caption, marginTop: space.sm, marginHorizontal: 2 },

  listHead: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", marginTop: space.xl, marginBottom: space.sm, paddingHorizontal: 2 },
  askLink: { flexDirection: "row", alignItems: "center", gap: 3 },
  askLinkText: { fontSize: 13, fontWeight: "700", color: colors.moss },

  empty: { alignItems: "center", gap: 6, paddingVertical: space.xxl, paddingHorizontal: space.lg, borderRadius: radius.lg, backgroundColor: colors.paper, borderWidth: 1, borderColor: colors.line },
  emptyArt: { width: 60, height: 60, borderRadius: 30, backgroundColor: colors.mossTint, alignItems: "center", justifyContent: "center", marginBottom: 6 },

  list: { backgroundColor: colors.paper, borderRadius: radius.lg, borderWidth: 1, borderColor: colors.line, overflow: "hidden" },
  divider: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.lineStrong },
  doc: { paddingHorizontal: 14, paddingVertical: 13 },
  docRow: { flexDirection: "row", alignItems: "flex-start", gap: 12 },
  docIcon: { width: 32, height: 32, borderRadius: 10, backgroundColor: colors.mossTint, alignItems: "center", justifyContent: "center" },
  docTitle: { fontSize: 14.5, lineHeight: 20, fontWeight: "700", color: colors.ink },
  docMeta: { fontSize: 11.5, color: colors.ink3, marginTop: 2 },
  docPreview: { fontSize: 12.5, lineHeight: 18, color: colors.ink2, marginTop: 6 },
  trash: { width: 34, height: 34, borderRadius: 17, alignItems: "center", justifyContent: "center", marginRight: -6, marginTop: -4 },
  confirm: { flexDirection: "row", alignItems: "center", gap: 8, marginTop: 12, marginLeft: 44 },
  confirmText: { flex: 1, fontSize: 13, color: colors.danger, fontWeight: "600" },
  cancel: { paddingHorizontal: 14, paddingVertical: 7, borderRadius: radius.pill, backgroundColor: colors.paper, borderWidth: 1, borderColor: colors.line },
  cancelText: { fontSize: 13, fontWeight: "600", color: colors.ink2 },
  del: { paddingHorizontal: 14, paddingVertical: 7, borderRadius: radius.pill, backgroundColor: colors.danger },
  delText: { fontSize: 13, fontWeight: "700", color: colors.white },
  lock: { flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 5, marginTop: space.lg },

  corpusHero: { flexDirection: "row", alignItems: "center", gap: space.lg, marginBottom: space.lg, paddingHorizontal: 2 },
  corpusNum: { fontSize: 44, lineHeight: 48, fontWeight: "600", letterSpacing: -1, color: colors.indigo, fontFamily: type.serif.fontFamily },
  barRow: { flexDirection: "row", alignItems: "center", gap: 10, paddingHorizontal: 14, paddingVertical: 7 },
  barLabel: { width: 112, fontSize: 12.5, color: colors.ink2 },
  barTrack: { flex: 1, height: 8, borderRadius: 4, backgroundColor: colors.indigoTint, overflow: "hidden" },
  barFill: { height: 8, borderRadius: 4, backgroundColor: colors.indigo },
  updateBox: { flexDirection: "row", alignItems: "center", gap: 12, marginTop: space.md, paddingVertical: 13, paddingHorizontal: 14, borderRadius: radius.lg, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.paper },
  updateIcon: { width: 32, height: 32, borderRadius: 10, backgroundColor: colors.indigoSoft, alignItems: "center", justifyContent: "center" },
  updateTitle: { fontSize: 14, lineHeight: 19, fontWeight: "700", color: colors.ink },
  updateMsg: { fontSize: 11.5, lineHeight: 16, color: colors.ink3, marginTop: 2 },
  updateBtn: { flexDirection: "row", alignItems: "center", gap: 3, height: 30, paddingHorizontal: 12, borderRadius: radius.pill, borderWidth: 1, borderColor: colors.mossSoft, backgroundColor: colors.paper },
  updateBtnText: { fontSize: 12.5, fontWeight: "700", color: colors.moss },
  barNum: { width: 26, textAlign: "right", fontSize: 12, fontWeight: "700", color: colors.ink },
  cta: { flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 8, marginTop: space.lg, paddingVertical: 14, borderRadius: radius.pill, backgroundColor: colors.ink, ...shadow(2) },
  ctaText: { fontSize: 15, fontWeight: "700", color: colors.white },
});
